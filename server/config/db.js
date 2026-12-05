const mongoose = require('mongoose');
const config = require('./env');

let isConnected = false;

/**
 * Connect to MongoDB using Mongoose.
 * Reuses an existing active connection when already connected.
 */
async function connectDB(uri = config.mongodbUri) {
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);

  const conn = await mongoose.connect(uri, {
    autoIndex: !config.isProduction,
  });

  isConnected = true;

  if (config.nodeEnv !== 'test') {
    console.log(
      `[TaleX] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`
    );
  }

  return conn.connection;
}

/**
 * Gracefully close the MongoDB connection.
 */
async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
  }
}

module.exports = {
  connectDB,
  disconnectDB,
};
