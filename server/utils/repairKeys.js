const { Connection, buildPairKey } = require('../models/Connection');
const Conversation = require('../models/Conversation');

/**
 * Repair any Connection.pairKey or Conversation.participantKey entries that were
 * accidentally serialized from populated Mongoose User documents on prior saves.
 */
async function repairPairKeys() {
  let repairedConnections = 0;
  let repairedConversations = 0;

  const connections = await Connection.find({}).select('_id sender receiver pairKey status').lean();
  for (const conn of connections) {
    if (!conn.sender || !conn.receiver) continue;
    const expected = buildPairKey(conn.sender, conn.receiver);
    if (conn.pairKey !== expected) {
      try {
        await Connection.updateOne({ _id: conn._id }, { $set: { pairKey: expected } });
        repairedConnections += 1;
      } catch (err) {
        // If an accepted connection collides with a stale pending doc created while
        // pairKey was corrupted, clean up the stale pending doc and repair again.
        if (err?.code === 11000 && conn.status === 'accepted') {
          await Connection.deleteMany({
            _id: { $ne: conn._id },
            status: 'pending',
            $or: [
              { pairKey: expected },
              { sender: conn.sender, receiver: conn.receiver },
              { sender: conn.receiver, receiver: conn.sender },
            ],
          });
          await Connection.updateOne({ _id: conn._id }, { $set: { pairKey: expected } }).catch(
            () => {}
          );
          repairedConnections += 1;
        }
      }
    }
  }

  const conversations = await Conversation.find({})
    .select('_id participants participantKey')
    .lean();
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
        // Ignore duplicate key collisions if any legacy duplicate existed
      }
    }
  }

  if (repairedConnections > 0 || repairedConversations > 0) {
    console.log(
      `[TaleX] Repaired keys: ${repairedConnections} connection(s), ${repairedConversations} conversation(s)`
    );
  }

  return { repairedConnections, repairedConversations };
}

module.exports = { repairPairKeys };
