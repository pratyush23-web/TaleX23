const { Connection, buildPairKey } = require('../models/Connection');
const Conversation = require('../models/Conversation');

const STATUS_PRIORITY = {
  accepted: 3,
  pending: 2,
  rejected: 1,
};

function compareConnectionsForKeep(a, b, linkedConnectionIds) {
  const priorityDiff = (STATUS_PRIORITY[b.status] || 0) - (STATUS_PRIORITY[a.status] || 0);
  if (priorityDiff !== 0) return priorityDiff;

  const aLinked = linkedConnectionIds.has(String(a._id)) ? 1 : 0;
  const bLinked = linkedConnectionIds.has(String(b._id)) ? 1 : 0;
  if (bLinked !== aLinked) return bLinked - aLinked;

  // Keep the earliest record when statuses match
  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
}

/**
 * Deduplicate duplicate active Connection records per user pair, repair any
 * corrupted pairKey/participantKey strings, and sync the Connection unique partial index.
 */
async function deduplicateAndRepairConnections({ syncIndexes = true } = {}) {
  let removedDuplicateConnections = 0;
  let repairedConnections = 0;
  let repairedConversations = 0;

  const conversations = await Conversation.find({})
    .select('_id participants participantKey connection')
    .lean();

  const linkedConnectionIds = new Set(
    conversations.filter((c) => c.connection).map((c) => String(c.connection))
  );

  // Repair Conversation.participantKey first
  for (const conv of conversations) {
    if (!Array.isArray(conv.participants) || conv.participants.length !== 2) continue;
    const expected = buildPairKey(conv.participants[0], conv.participants[1]);
    if (conv.participantKey !== expected) {
      try {
        await Conversation.updateOne(
          { _id: conv._id },
          { $set: { participantKey: expected } }
        );
        repairedConversations += 1;
      } catch {
        // Ignore duplicate key collisions if a legacy duplicate conversation exists
      }
    }
  }

  // Group all connections by canonical sorted user pair
  const allConnections = await Connection.find({})
    .select('_id sender receiver pairKey status createdAt')
    .lean();

  const byPair = new Map();
  for (const conn of allConnections) {
    if (!conn.sender || !conn.receiver) continue;
    const expectedKey = buildPairKey(conn.sender, conn.receiver);
    if (!byPair.has(expectedKey)) {
      byPair.set(expectedKey, []);
    }
    byPair.get(expectedKey).push(conn);
  }

  const idsToDelete = [];
  const keyUpdates = [];
  const conversationRebinds = [];

  for (const [expectedKey, group] of byPair.entries()) {
    const active = group.filter((c) => c.status === 'accepted' || c.status === 'pending');

    if (active.length > 1) {
      const sorted = [...active].sort((a, b) =>
        compareConnectionsForKeep(a, b, linkedConnectionIds)
      );
      const survivor = sorted[0];
      const duplicates = sorted.slice(1);

      for (const dup of duplicates) {
        idsToDelete.push(dup._id);
        if (linkedConnectionIds.has(String(dup._id))) {
          conversationRebinds.push({
            fromConnectionId: dup._id,
            toConnectionId: survivor._id,
          });
        }
      }

      if (survivor.pairKey !== expectedKey) {
        keyUpdates.push({ id: survivor._id, pairKey: expectedKey });
      }
    } else if (active.length === 1 && active[0].pairKey !== expectedKey) {
      keyUpdates.push({ id: active[0]._id, pairKey: expectedKey });
    }

    // Repair pairKey on any remaining rejected docs as well (outside unique partial index)
    for (const conn of group) {
      if (conn.status === 'rejected' && conn.pairKey !== expectedKey) {
        keyUpdates.push({ id: conn._id, pairKey: expectedKey });
      }
    }
  }

  for (const rebind of conversationRebinds) {
    await Conversation.updateMany(
      { connection: rebind.fromConnectionId },
      { $set: { connection: rebind.toConnectionId } }
    );
  }

  if (idsToDelete.length > 0) {
    const delResult = await Connection.deleteMany({ _id: { $in: idsToDelete } });
    removedDuplicateConnections = delResult.deletedCount || idsToDelete.length;
  }

  for (const update of keyUpdates) {
    try {
      await Connection.updateOne({ _id: update.id }, { $set: { pairKey: update.pairKey } });
      repairedConnections += 1;
    } catch {
      // Safe fallback
    }
  }

  if (syncIndexes) {
    await Connection.syncIndexes();
  }

  if (
    removedDuplicateConnections > 0 ||
    repairedConnections > 0 ||
    repairedConversations > 0
  ) {
    console.log(
      `[TaleX] Connection cleanup: removed ${removedDuplicateConnections} duplicate(s), repaired ${repairedConnections} connection key(s), ${repairedConversations} conversation key(s)`
    );
  }

  return {
    removedDuplicateConnections,
    repairedConnections,
    repairedConversations,
  };
}

module.exports = {
  deduplicateAndRepairConnections,
  repairPairKeys: deduplicateAndRepairConnections,
};
