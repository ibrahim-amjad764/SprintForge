// One-off cleanup: remove 2 orphan duplicate tasks + 1 orphan activity.
// Exports full documents to a timestamped JSON backup BEFORE deleting.
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const env = fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8');
const uri = env.match(/^MONGODB_URI="?([^"\n]+)"?/m)[1];

const DELETE_TASKS = [
  '6aff1b775f87a5e091a62d18', // "DataBase  (Supabase)" orphan
  '6b0c48f201303f1f018cfcce', // "UI Refinement" orphan
];
const DELETE_ACTIVITIES = ['6b0c48f201303f1f018cfccf'];
const KEEP_TASKS = ['6aff1b775f87a5e091a62d19', '6b0c48f201303f1f018cfcd0'];

async function main() {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const allIds = [...DELETE_TASKS, ...DELETE_ACTIVITIES, ...KEEP_TASKS]
    .map((id) => new mongoose.Types.ObjectId(id));

  // 1. Export full docs for backup
  const backup = {
    exportedAt: new Date().toISOString(),
    reason: 'KanbanBoard double-POST orphan cleanup',
    tasks: await db.collection('tasks').find({ _id: { $in: allIds } }).toArray(),
    activities: await db.collection('activities').find({ _id: { $in: allIds } }).toArray(),
  };

  const ts = backup.exportedAt.replace(/[:.]/g, '-');
  const backupPath = path.join(__dirname, `dup-cleanup-backup-${ts}.json`);
  fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2));

  // 2. Verify backup integrity
  const check = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  const backedTaskIds = check.tasks.map((t) => String(t._id)).sort();
  const backedActIds = check.activities.map((a) => String(a._id)).sort();
  const expectedTasks = [...DELETE_TASKS, ...KEEP_TASKS].sort();
  const expectedActs = DELETE_ACTIVITIES;
  if (JSON.stringify(backedTaskIds) !== JSON.stringify(expectedTasks)) {
    throw new Error(`Backup task IDs mismatch: ${backedTaskIds}`);
  }
  if (JSON.stringify(backedActIds) !== JSON.stringify(expectedActs)) {
    throw new Error(`Backup activity IDs mismatch: ${backedActIds}`);
  }
  console.log(`Backup verified: ${backupPath}`);
  console.log(`  tasks backed up: ${backedTaskIds.length}, activities: ${backedActIds.length}`);

  // 3. Delete exactly the approved IDs
  const taskRes = await db.collection('tasks').deleteMany({
    _id: { $in: DELETE_TASKS.map((id) => new mongoose.Types.ObjectId(id)) },
  });
  const actRes = await db.collection('activities').deleteMany({
    _id: { $in: DELETE_ACTIVITIES.map((id) => new mongoose.Types.ObjectId(id)) },
  });
  console.log(`Deleted tasks: ${taskRes.deletedCount}, activities: ${actRes.deletedCount}`);
  if (taskRes.deletedCount !== 2 || actRes.deletedCount !== 1) {
    throw new Error('Unexpected delete counts — investigate before proceeding');
  }

  // 4. Post-cleanup verification
  const remainingTasks = await db.collection('tasks').countDocuments({});
  const remainingActs = await db.collection('activities').countDocuments({});
  const keptTasks = await db.collection('tasks').find({ _id: { $in: KEEP_TASKS.map((id) => new mongoose.Types.ObjectId(id)) } }).toArray();
  const keptActs = await db.collection('activities').find({ task: { $in: KEEP_TASKS.map((id) => new mongoose.Types.ObjectId(id)) } }).sort({ createdAt: 1 }).toArray();
  const orphansLeft = await db.collection('tasks').countDocuments({ _id: { $in: DELETE_TASKS.map((id) => new mongoose.Types.ObjectId(id)) } });

  console.log(`\nPost-cleanup:`);
  console.log(`  tasks remaining: ${remainingTasks} (was 15 → expect 13)`);
  console.log(`  activities remaining: ${remainingActs} (was 3 → expect 2)`);
  console.log(`  orphan docs still present: ${orphansLeft} (expect 0)`);
  console.log(`  kept tasks found: ${keptTasks.length}/2`);
  for (const t of keptTasks) console.log(`    ${t._id} "${t.title}" status=${t.status}`);
  console.log(`  kept-task activities: ${keptActs.length}`);
  for (const a of keptActs) console.log(`    ${a._id} task=${a.task} action=${a.action} "${a.message}"`);

  await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
