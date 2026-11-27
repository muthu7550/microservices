const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    userEmail: { type: String, default: '' },
    type: {
      type: String,
      enum: ['ORDER_CREATED', 'PAYMENT_SUCCESS', 'ORDER_STATUS_UPDATED', 'GENERAL'],
      default: 'GENERAL'
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  {
    timestamps: true
  }
);

// Fallback in-memory store
const inMemoryNotifications = [];
let mockNotifCounter = 1;

const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);

Notification.mockStore = {
  async create(data) {
    const notif = {
      _id: `mock_notif_${mockNotifCounter++}`,
      userId: data.userId,
      userEmail: data.userEmail || '',
      type: data.type || 'GENERAL',
      title: data.title,
      message: data.message,
      isRead: false,
      metadata: data.metadata || {},
      createdAt: new Date(),
      updatedAt: new Date()
    };
    inMemoryNotifications.push(notif);
    return notif;
  },
  async findByUserId(userId) {
    return inMemoryNotifications.filter((n) => n.userId === userId).reverse();
  },
  async markRead(id) {
    const notif = inMemoryNotifications.find((n) => n._id === id);
    if (notif) notif.isRead = true;
    return notif;
  }
};

module.exports = Notification;