// Read-only: check references to the 4 duplicate task IDs across collections.
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const env = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8');
const uri = env.match(/^MONGODB_URI="?([^"\n]+)"?/m)[1];

const IDS = [
  '6aff1b775f87a5e091a62d18',
  '6aff1b775f87a5e091a62d19',
  '6b0c48f201303f1f018cfcce',
  '6b0c48f201303f1f018cfcd0',
].map((id) => new mongoose.Types.ObjectId(id));

async function main() {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  const cols = await db.listCollections().toArray();
  for (const c of cols) {
    const name = c.name;
    // find docs whose any ObjectId field equals one of the task ids
    const or = [];
    for (const id of IDS) or.push({ task: id }, { taskId: id }, { entityId: id });
    try {
      const n = await db.collection(name).countDocuments({ $or: or });
      if (n > 0) console.log(`${name}: ${n} docs reference dup task ids`);
    } catch {}
  }
  // Also dump the 4 tasks fully for the report
  const tasks = await db.collection('tasks').find({ _id: { $in: IDS } }).toArray();
  console.log('\nFull task docs:');
  for (const t of tasks) console.log(JSON.stringify(t));
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
