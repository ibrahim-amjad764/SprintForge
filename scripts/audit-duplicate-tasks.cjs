// Read-only audit: duplicate tasks (same title+project within 2s) and
// their activity records. NO writes.
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const env = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8');
const uri = env.match(/^MONGODB_URI="?([^"\n]+)"?/m)[1];

async function main() {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  const tasks = db.collection('tasks');
  const activities = db.collection('activities');

  // All tasks sorted by project+title+createdAt
  const all = await tasks
    .find({}, { projection: { title: 1, project: 1, status: 1, assignee: 1, createdAt: 1, description: 1 } })
    .sort({ project: 1, title: 1, createdAt: 1 })
    .toArray();

  // Group by project+title, find pairs within 2000ms
  const groups = new Map();
  for (const t of all) {
    const key = `${t.project}|${t.title}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }

  const dupPairs = [];
  for (const [key, list] of groups) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const dt = Math.abs(list[j].createdAt - list[i].createdAt);
        if (dt <= 2000) {
          dupPairs.push({ key, a: list[i], b: list[j], deltaMs: dt });
        }
      }
    }
  }

  console.log(`Total tasks: ${all.length}`);
  console.log(`Duplicate pairs (same title+project, <=2s apart): ${dupPairs.length}\n`);

  const allTaskIds = new Set();
  for (const p of dupPairs) {
    allTaskIds.add(String(p.a._id));
    allTaskIds.add(String(p.b._id));
    console.log(`PAIR "${p.key.split('|')[1]}" project=${p.key.split('|')[0]}`);
    for (const t of [p.a, p.b]) {
      console.log(`  task ${t._id}  createdAt=${t.createdAt.toISOString()}  status=${t.status}  assignee=${t.assignee ?? '-'}  desc="${(t.description || '').slice(0, 40)}"`);
    }
    console.log(`  delta=${p.deltaMs}ms`);
  }

  // Activities referencing any dup task
  const acts = await activities
    .find({ task: { $in: [...allTaskIds].map((id) => new mongoose.Types.ObjectId(id)) } })
    .sort({ createdAt: 1 })
    .toArray();

  console.log(`\nActivity records referencing duplicate tasks: ${acts.length}`);
  for (const a of acts) {
    console.log(`  activity ${a._id}  task=${a.task}  user=${a.user}  category=${a.category ?? '-'}  action=${a.action}  msg="${a.message}"  at=${a.createdAt?.toISOString()}`);
  }

  // Also: activities whose message references dup titles (catch-all)
  const titles = [...new Set(dupPairs.map((p) => p.key.split('|')[1]))];
  if (titles.length) {
    const rx = new RegExp(titles.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));
    const extra = await activities
      .find({ message: rx, task: { $nin: [...allTaskIds].map((id) => new mongoose.Types.ObjectId(id)) } })
      .sort({ createdAt: 1 })
      .toArray();
    console.log(`\nOther activities mentioning dup titles (different task ids): ${extra.length}`);
    for (const a of extra) {
      console.log(`  activity ${a._id}  task=${a.task}  action=${a.action}  msg="${a.message}"  at=${a.createdAt?.toISOString()}`);
    }
  }

  // Sanity: total activity count
  const totalActs = await activities.countDocuments({});
  console.log(`\nTotal activities in collection: ${totalActs}`);

  await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
