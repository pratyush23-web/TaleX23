/**
 * One-time safe migration script to deduplicate duplicate Connection documents,
 * normalize pairKey values, and ensure the MongoDB partial unique index exists.
 *
 * Usage (from TaleX/server):
 *   node scripts/deduplicateConnections.js
 */
require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { deduplicateAndRepairConnections } = require('../utils/repairKeys');

async function main() {
  await connectDB();
  const result = await deduplicateAndRepairConnections({ syncIndexes: true });
  console.log('[TaleX] Migration complete:', result);
  await disconnectDB();
}

main().catch(async (err) => {
  console.error('[TaleX] Deduplication migration failed:', err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
