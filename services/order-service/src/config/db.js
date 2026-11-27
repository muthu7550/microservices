const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGO_URI || process.env.MONGO_URI_ORDER || 'mongodb://localhost:27017/ecommerce_orders';
  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 1500
    });
    console.log(`[Order Service] MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
    return true;
  } catch (error) {
    console.warn(`[Order Service] MongoDB not detected, running with in-memory resilient store.`);
    return false;
  }
};

module.exports = connectDB;