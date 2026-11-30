const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGO_URI || process.env.MONGO_URI_NOTIFICATION || 'mongodb+srv://mecmarimuthuit:<db_password>@cluster0.sfbeg.mongodb.net/ecommerce_notifications?retryWrites=true&w=majority';
  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000
    });
    console.log(`[Notification Service] MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
    return true;
  } catch (error) {
    console.warn(`[Notification Service] MongoDB connection note (${error.message}), running with resilient fallback store.`);
    return false;
  }
};

module.exports = connectDB;