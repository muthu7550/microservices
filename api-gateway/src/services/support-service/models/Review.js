const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  _id: { type: String, default: () => new mongoose.Types.ObjectId().toString() },
  orderId: { type: String, required: true },
  productId: { type: String, default: '' },
  productName: { type: String, default: 'Product' },
  userId: { type: String, required: true },
  userName: { type: String, default: 'Customer' },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, default: '' }
}, { timestamps: true });

const inMemoryReviews = [];
let reviewCounter = 1;

const Review = mongoose.models.Review || mongoose.model('Review', reviewSchema);

Review.mockStore = {
  async create(data) {
    // Check if user already reviewed this order/product
    const existingIdx = inMemoryReviews.findIndex(r => r.orderId === data.orderId && r.userId === data.userId);
    if (existingIdx !== -1) {
      inMemoryReviews[existingIdx].rating = data.rating;
      inMemoryReviews[existingIdx].comment = data.comment;
      inMemoryReviews[existingIdx].updatedAt = new Date();
      return { ...inMemoryReviews[existingIdx] };
    }
    const rev = {
      _id: `rev_${Date.now()}_${reviewCounter++}`,
      orderId: data.orderId,
      productId: data.productId || '',
      productName: data.productName || 'Product',
      userId: data.userId,
      userName: data.userName || 'Customer',
      rating: Number(data.rating) || 5,
      comment: data.comment || '',
      createdAt: new Date(),
      updatedAt: new Date()
    };
    inMemoryReviews.push(rev);
    return { ...rev };
  },
  async find(filter = {}) {
    return inMemoryReviews.filter(r => {
      if (filter.orderId && r.orderId !== filter.orderId) return false;
      if (filter.productId && r.productId !== filter.productId) return false;
      if (filter.userId && r.userId !== filter.userId) return false;
      return true;
    }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },
  async findOne(filter = {}) {
    const list = await this.find(filter);
    return list[0] || null;
  }
};

module.exports = Review;
