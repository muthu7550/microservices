const mongoose = require('mongoose');
const Review = require('../models/Review');

let dbConnectionPromise = null;
const isDbConnected = () => mongoose.connection.readyState === 1;

async function ensureDbConnected() {
  if (mongoose.connection.readyState === 1) return true;
  if (!dbConnectionPromise) {
    try {
      const userDb = require('../../user-service/config/db');
      dbConnectionPromise = userDb().catch(e => false);
    } catch (e) {
      dbConnectionPromise = Promise.resolve(false);
    }
  }
  await dbConnectionPromise;
  dbConnectionPromise = null;
  return mongoose.connection.readyState === 1;
}

exports.createOrUpdateReview = async (req, res) => {
  try {
    await ensureDbConnected();
    const { orderId, productId, productName, rating, comment } = req.body;
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'] || 'user_guest';
    const userName = req.user?.name || req.body.userName || 'Customer';
    const resolvedOrderId = orderId || `ORD-${Date.now().toString().slice(-6)}`;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5 stars' });
    }

    const reviewData = {
      orderId: resolvedOrderId,
      productId: productId || '',
      productName: productName || 'Product',
      userId,
      userName,
      rating: Number(rating),
      comment: comment || ''
    };

    if (isDbConnected()) {
      const existing = await Review.findOne({ orderId, userId });
      let saved;
      if (existing) {
        existing.rating = Number(rating);
        existing.comment = comment || '';
        await existing.save();
        saved = existing;
      } else {
        saved = await Review.create(reviewData);
      }
      return res.status(200).json({ success: true, message: 'Review saved', data: saved });
    } else {
      const saved = await Review.mockStore.create(reviewData);
      return res.status(200).json({ success: true, message: 'Review saved', data: saved });
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getReviewByOrder = async (req, res) => {
  try {
    await ensureDbConnected();
    const { orderId } = req.params;
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];

    if (isDbConnected()) {
      const review = await Review.findOne({ orderId, userId });
      return res.status(200).json({ success: true, data: review });
    } else {
      const review = await Review.mockStore.findOne({ orderId, userId });
      return res.status(200).json({ success: true, data: review });
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getProductReviews = async (req, res) => {
  try {
    const { productId } = req.params;
    if (isDbConnected()) {
      const reviews = await Review.find({ productId }).sort({ createdAt: -1 });
      return res.status(200).json({ success: true, count: reviews.length, data: reviews });
    } else {
      const reviews = await Review.mockStore.find({ productId });
      return res.status(200).json({ success: true, count: reviews.length, data: reviews });
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
