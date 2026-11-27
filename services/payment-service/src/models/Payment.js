const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    userEmail: { type: String, default: '' },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    paymentMethod: {
      type: String,
      default: 'stripe'
    },
    transactionId: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['PENDING', 'COMPLETED', 'FAILED', 'REFUNDED'],
      default: 'PENDING'
    },
    paymentDetails: {
      cardLast4: { type: String, default: '4242' },
      provider: { type: String, default: 'MockGateway' }
    }
  },
  {
    timestamps: true
  }
);

// Fallback in-memory store
const inMemoryPayments = [];
let mockPaymentCounter = 1;

const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);

Payment.mockStore = {
  async create(data) {
    const payment = {
      _id: `mock_pay_${mockPaymentCounter++}`,
      orderId: data.orderId,
      userId: data.userId,
      userEmail: data.userEmail || '',
      amount: data.amount,
      currency: data.currency || 'INR',
      paymentMethod: data.paymentMethod || 'credit_card',
      transactionId: data.transactionId,
      status: data.status || 'COMPLETED',
      paymentDetails: data.paymentDetails || { cardLast4: '4242', provider: 'MockGateway' },
      createdAt: new Date(),
      updatedAt: new Date()
    };
    inMemoryPayments.push(payment);
    return payment;
  },
  async findByOrderId(orderId) {
    return inMemoryPayments.find((p) => p.orderId === orderId) || null;
  },
  async findById(id) {
    return inMemoryPayments.find((p) => p._id === id || p.transactionId === id) || null;
  },
  async updateStatus(id, status) {
    const payment = inMemoryPayments.find((p) => p._id === id || p.transactionId === id);
    if (!payment) return null;
    payment.status = status;
    payment.updatedAt = new Date();
    return payment;
  }
};

module.exports = Payment;