const mongoose = require('mongoose');
const environment = require('./environment');

async function connectDatabase() {
  try {
    await mongoose.connect(environment.MONGODB_URI);
    console.log('MongoDB connected');
    return mongoose.connection;
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    throw new Error('Unable to connect to MongoDB');
  }
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDatabase, disconnectDatabase };
