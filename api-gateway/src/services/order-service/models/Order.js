const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  productId: { type: String, required: true },
  name: { type: String, required: true, default: 'Product' },
  price: { type: Number, required: true, default: 0 },
  quantity: { type: Number, required: true, min: 1, default: 1 },
  imageUrl: { type: String, default: '' },
  sellerId: { type: String, default: '' }
});

const orderSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    userEmail: { type: String, default: '' },
    items: [orderItemSchema],
    shippingAddress: {
      street: { type: String, required: true },
      city: { type: String, required: true },
      state: { type: String, default: '' },
      postalCode: { type: String, required: true },
      country: { type: String, required: true }
    },
    itemsPrice: { type: Number, required: true, default: 0.0 },
    taxPrice: { type: Number, required: true, default: 0.0 },
    shippingPrice: { type: Number, required: true, default: 0.0 },
    totalAmount: { type: Number, required: true, default: 0.0 },
    status: {
      type: String,
      enum: ['PENDING', 'CONFIRMED', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
      default: 'PENDING'
    },
    paymentMethod: { type: String, default: 'stripe' },
    paymentId: { type: String, default: null },
    paymentStatus: {
      type: String,
      enum: ['UNPAID', 'PAID', 'FAILED', 'REFUNDED'],
      default: 'UNPAID'
    },
    replacementStatus: { type: String, default: null },
    replacementTrackingId: { type: String, default: null }
  },
  {
    timestamps: true
  }
);

// Fallback in-memory store
const inMemoryOrders = [];
let mockOrderCounter = 1;

const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);

Order.mockStore = {
  async create(data) {
    const order = {
      _id: `mock_order_${mockOrderCounter++}`,
      userId: data.userId,
      userEmail: data.userEmail || '',
      items: data.items,
      shippingAddress: data.shippingAddress,
      itemsPrice: data.itemsPrice,
      taxPrice: data.taxPrice,
      shippingPrice: data.shippingPrice,
      totalAmount: data.totalAmount,
      paymentMethod: data.paymentMethod || 'stripe',
      status: data.status || 'PENDING',
      paymentId: data.paymentId || null,
      paymentStatus: data.paymentStatus || 'UNPAID',
      createdAt: new Date(),
      updatedAt: new Date()
    };
    inMemoryOrders.push(order);
    return order;
  },
  async find(filter = {}) {
    let result = [...inMemoryOrders];
    if (filter.userId) {
      result = result.filter((o) => o.userId === filter.userId);
    }
    return result;
  },
  async findById(id) {
    return inMemoryOrders.find((o) => o._id === id) || null;
  },
  async updateStatus(id, status, paymentDetails = {}) {
    const order = inMemoryOrders.find((o) => o._id === id);
    if (!order) return null;
    if (status) order.status = status;
    if (paymentDetails.paymentId) order.paymentId = paymentDetails.paymentId;
    if (paymentDetails.paymentStatus) order.paymentStatus = paymentDetails.paymentStatus;
    if (paymentDetails.replacementStatus) order.replacementStatus = paymentDetails.replacementStatus;
    if (paymentDetails.replacementTrackingId) order.replacementTrackingId = paymentDetails.replacementTrackingId;
    order.updatedAt = new Date();
    return order;
  }
};

module.exports = Order;