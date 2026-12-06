const http = require('http');
const config = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { seedStandardSkills } = require('./utils/seedSkills');
const { deduplicateAndRepairConnections } = require('./utils/repairKeys');
const { initSocketServer } = require('./sockets/socketHandler');
const app = require('./app');

const server = http.createServer(app);
const io = initSocketServer(server);

async function startServer() {
  try {
    await connectDB();
    await seedStandardSkills();
    await deduplicateAndRepairConnections();

    server.listen(config.port, () => {
      console.log(
        `[TaleX] Server running in ${config.nodeEnv} mode on http://localhost:${config.port}`
      );
    });
  } catch (error) {
    console.error('[TaleX] Failed to start server:', error);
    process.exit(1);
  }
}

process.on('SIGINT', async () => {
  await disconnectDB();
  server.close(() => process.exit(0));
});

process.on('SIGTERM', async () => {
  await disconnectDB();
  server.close(() => process.exit(0));
});

if (require.main === module) {
  startServer();
}

module.exports = { app, server, io, startServer };
