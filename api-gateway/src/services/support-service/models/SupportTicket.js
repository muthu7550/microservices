const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  sender: { type: String, enum: ['customer', 'ai', 'agent'], required: true },
  senderName: { type: String, default: 'User' },
  text: { type: String, required: true },
  timestamp: { type: Date, default: Date.now }
});

const supportTicketSchema = new mongoose.Schema({
  _id: { type: String, default: () => new mongoose.Types.ObjectId().toString() },
  orderId: { type: String, required: true },
  productId: { type: String, default: '' },
  productName: { type: String, default: 'Delivered Product' },
  userId: { type: String, required: true },
  userEmail: { type: String, default: '' },
  userName: { type: String, default: 'Customer' },
  topic: { type: String, default: 'defective' },
  description: { type: String, default: '' },
  status: {
    type: String,
    enum: ['OPEN', 'AI_HANDLING', 'ESCALATED', 'RESOLVED', 'CLOSED'],
    default: 'AI_HANDLING'
  },
  resolution: {
    action: { type: String, default: '' },
    note: { type: String, default: '' },
    resolvedBy: { type: String, default: '' },
    resolvedAt: { type: Date }
  },
  assignedAgent: {
    id: { type: String, default: '' },
    name: { type: String, default: '' },
    email: { type: String, default: '' }
  },
  messages: [messageSchema]
}, { timestamps: true });

const inMemoryTickets = [];
let ticketCounter = 1;

const SupportTicket = mongoose.models.SupportTicket || mongoose.model('SupportTicket', supportTicketSchema);

SupportTicket.mockStore = {
  async create(data) {
    const ticket = {
      _id: `ticket_${Date.now()}_${ticketCounter++}`,
      orderId: data.orderId,
      productId: data.productId || '',
      productName: data.productName || 'Delivered Product',
      userId: data.userId,
      userEmail: data.userEmail || '',
      userName: data.userName || 'Customer',
      topic: data.topic || 'defective',
      description: data.description || '',
      status: data.status || 'AI_HANDLING',
      resolution: data.resolution || {},
      assignedAgent: data.assignedAgent || {},
      messages: data.messages || [],
      createdAt: new Date(),
      updatedAt: new Date()
    };
    inMemoryTickets.push(ticket);
    return { ...ticket };
  },
  async find(filter = {}) {
    return inMemoryTickets.filter(t => {
      if (filter.userId && t.userId !== filter.userId) return false;
      if (filter.orderId && t.orderId !== filter.orderId) return false;
      if (filter.status && t.status !== filter.status) return false;
      return true;
    }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },
  async findById(id) {
    if (!id) return null;
    const t = inMemoryTickets.find(item => item._id === id || item.orderId === id);
    return t ? { ...t } : null;
  },
  async update(id, updates) {
    const idx = inMemoryTickets.findIndex(item => item._id === id || item.orderId === id);
    if (idx === -1) return null;
    inMemoryTickets[idx] = { ...inMemoryTickets[idx], ...updates, updatedAt: new Date() };
    return { ...inMemoryTickets[idx] };
  },
  async addMessage(id, msg) {
    const idx = inMemoryTickets.findIndex(item => item._id === id || item.orderId === id);
    if (idx === -1) return null;
    const message = {
      _id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      ...msg,
      timestamp: new Date()
    };
    inMemoryTickets[idx].messages = inMemoryTickets[idx].messages || [];
    inMemoryTickets[idx].messages.push(message);
    inMemoryTickets[idx].updatedAt = new Date();
    return inMemoryTickets[idx];
  }
};

module.exports = SupportTicket;
