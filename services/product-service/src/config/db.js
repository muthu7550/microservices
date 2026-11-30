const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGO_URI || process.env.MONGO_URI_PRODUCT || 'mongodb+srv://mecmarimuthuit:<db_password>@cluster0.sfbeg.mongodb.net/ecommerce_products?retryWrites=true&w=majority';
  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000
    });
    console.log(`[Product Service] MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
    return true;
  } catch (error) {
    console.warn(`[Product Service] MongoDB connection note (${error.message}), running with resilient fallback store.`);
    return false;
  }
};

module.exports = connectDB;