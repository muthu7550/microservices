const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGO_URI || process.env.MONGO_URI_USER || 'mongodb://localhost:27017/ecommerce_users';
  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 1500
    });
    console.log(`[User Service] MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
    return true;
  } catch (error) {
    console.warn(`[User Service] MongoDB not detected, running with in-memory resilient store.`);
    return false;
  }
};

module.exports = connectDB;