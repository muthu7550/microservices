const mongoose = require('mongoose');
const SupportTicket = require('../models/SupportTicket');

let dbConnectionPromise = null;
const isDbConnected = () => mongoose.connection.readyState === 1;

async function ensureDbConnected() {
  if (mongoose.connection.readyState === 1) return true;
  if (!dbConnectionPromise) {
    try {
      const userDb = require('../../user-service/config/db');
      dbConnectionPromise = userDb().catch(e => {
        console.warn('[Support] ensureDbConnected warning:', e.message);
        return false;
      });
    } catch (e) {
      dbConnectionPromise = Promise.resolve(false);
    }
  }
  await dbConnectionPromise;
  dbConnectionPromise = null;
  return mongoose.connection.readyState === 1;
}

// Broadcast helper for Socket.io
function broadcastTicketUpdate(req, ticket) {
  try {
    const io = req.app?.get('io');
    if (!io || !ticket) return;
    if (ticket._id) io.to(ticket._id).emit('ticket_updated', ticket);
    if (ticket.orderId) io.to(ticket.orderId).emit('ticket_updated', ticket);
    io.to('agent_room').emit('ticket_updated', ticket);
    io.emit('ticket_updated', ticket);
  } catch (e) {
    console.warn('[Support] Socket broadcast warning:', e.message);
  }
}

// Resilient ticket finder supporting both _id and orderId across DB and memory
async function findTicket(id) {
  if (!id) return null;
  await ensureDbConnected();

  let ticket = null;
  if (isDbConnected()) {
    try {
      ticket = await SupportTicket.findOne({
        $or: [{ _id: id }, { orderId: id }]
      });
    } catch (e) {
      console.warn('[Support] findTicket DB notice:', e.message);
    }
  }

  if (!ticket) {
    ticket = await SupportTicket.mockStore.findById(id);
  }
  return ticket;
}

// Smart AI auto-responder for customer complaints on delivered products
function generateAIResponse(topic, userText = '', productName = 'product') {
  const text = (userText || '').toLowerCase();

  if (text.includes('human') || text.includes('agent') || text.includes('customer care') || text.includes('executive') || text.includes('talk to someone') || text.includes('call')) {
    return {
      reply: `I understand you would like to speak directly with our Customer Support Team. I am routing your request to an available live support agent right now. Please hold on!`,
      shouldEscalate: true
    };
  }

  if (text.includes('refund') || text.includes('money back') || text.includes('wallet')) {
    return {
      reply: `I have noted your refund request for ${productName}. Our live agent can immediately approve a full refund credited directly to your ShopZone Wallet or provide an instant refund voucher. I am routing your request to a live agent right now to approve this for you!`,
      shouldEscalate: true
    };
  }

  if (text.includes('voucher') || text.includes('coupon') || text.includes('compensation') || text.includes('credit')) {
    return {
      reply: `You can use Goodwill Voucher code [SUPPORT200] for flat ₹200 off on checkout! If you would like an agent to credit your wallet directly with a full order compensation, click 'Connect with Live Agent' below.`,
      shouldEscalate: false
    };
  }

  if (topic === 'defective') {
    return {
      reply: `I am very sorry to hear that your ${productName} is defective. To assist you quickly:\n1. Please check if all packaging protective films and safety locks are removed.\n2. Try power-cycling or testing on an alternate socket/cable.\n3. If still unresponsive, our support agent can immediately approve a free replacement or instant refund! Would you like to connect with a support agent?`,
      shouldEscalate: false
    };
  }

  if (topic === 'wrong_item') {
    return {
      reply: `We sincerely apologize for delivering the incorrect item! We have flagged this mismatch. We can dispatch the correct ${productName} right away with zero extra charge, or issue a full refund. Let me connect you with an agent to authorize this.`,
      shouldEscalate: true
    };
  }

  if (topic === 'missing_parts') {
    return {
      reply: `We apologize for any missing accessories in your ${productName} shipment. Please inspect the internal flaps of the box. If still missing, we will happily dispatch the missing items or issue partial credit.`,
      shouldEscalate: false
    };
  }

  if (topic === 'transit_damage') {
    return {
      reply: `We deeply regret the transit damage to your order. Your purchase is 100% protected under our Safe Delivery Guarantee. I am routing your request to a priority agent to review photos and process an immediate exchange or refund.`,
      shouldEscalate: true
    };
  }

  if (topic === 'return_exchange') {
    return {
      reply: `Your delivered order is currently eligible for our 7-Day Hassle-Free Return & Exchange window. Would you like a replacement unit sent, or a direct refund to your original payment method? Let me know or click 'Connect with Live Agent' below.`,
      shouldEscalate: false
    };
  }

  return {
    reply: `Thank you for reaching out regarding your ${productName}. I have recorded your inquiry. You can ask me any troubleshooting questions, or click 'Talk to Live Agent' at any time to chat with our customer support team!`,
    shouldEscalate: false
  };
}

exports.createTicket = async (req, res) => {
  try {
    await ensureDbConnected();
    const { orderId, productId, productName, topic, description } = req.body;
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'] || 'user_guest';
    const userName = req.user?.name || req.body.userName || 'Customer';
    const userEmail = req.user?.email || req.body.userEmail || '';
    const resolvedOrderId = orderId || `ORD-${Date.now().toString().slice(-6)}`;

    const initialAIMsg = generateAIResponse(topic, description, productName);

    const messages = [
      {
        sender: 'customer',
        senderName: userName,
        text: description || `I need help with my delivered order: ${topic || 'General Complaint'}`,
        timestamp: new Date()
      },
      {
        sender: 'ai',
        senderName: 'ShopZone AI Support',
        text: initialAIMsg.reply,
        timestamp: new Date(Date.now() + 500)
      }
    ];

    const ticketData = {
      orderId: resolvedOrderId,
      productId: productId || '',
      productName: productName || 'Delivered Product',
      userId,
      userEmail,
      userName,
      topic: topic || 'defective',
      description: description || '',
      status: initialAIMsg.shouldEscalate ? 'ESCALATED' : 'AI_HANDLING',
      messages
    };

    let ticket;
    if (isDbConnected()) {
      try {
        ticket = await SupportTicket.create(ticketData);
      } catch (e) {
        ticket = await SupportTicket.mockStore.create(ticketData);
      }
    } else {
      ticket = await SupportTicket.mockStore.create(ticketData);
    }

    broadcastTicketUpdate(req, ticket);
    return res.status(201).json({ success: true, message: 'Support ticket initiated', data: ticket });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getMyTickets = async (req, res) => {
  try {
    await ensureDbConnected();
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    let tickets = [];
    if (isDbConnected()) {
      try {
        tickets = await SupportTicket.find(userId ? { userId } : {}).sort({ createdAt: -1 });
      } catch (e) {
        tickets = await SupportTicket.mockStore.find(userId ? { userId } : {});
      }
    } else {
      tickets = await SupportTicket.mockStore.find(userId ? { userId } : {});
    }
    return res.status(200).json({ success: true, count: tickets.length, data: tickets });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getAllTickets = async (req, res) => {
  try {
    await ensureDbConnected();
    const { status } = req.query;
    const filter = {};
    if (status) filter.status = status;

    let tickets = [];
    if (isDbConnected()) {
      try {
        tickets = await SupportTicket.find(filter).sort({ createdAt: -1 });
      } catch (e) {
        tickets = await SupportTicket.mockStore.find(filter);
      }
    } else {
      tickets = await SupportTicket.mockStore.find(filter);
    }
    return res.status(200).json({ success: true, count: tickets.length, data: tickets });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getTicketById = async (req, res) => {
  try {
    const { id } = req.params;
    const ticket = await findTicket(id);
    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found' });
    return res.status(200).json({ success: true, data: ticket });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.addMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { text, orderId, topic, productName } = req.body;
    const senderRole = req.user?.role || req.headers['x-user-role'] || 'customer';
    const senderName = req.user?.name || req.body.senderName || (senderRole === 'agent' ? 'Support Agent' : 'Customer');
    const senderType = senderRole === 'agent' || senderRole === 'admin' ? 'agent' : 'customer';

    if (!text) {
      return res.status(400).json({ success: false, message: 'Message text is required' });
    }

    const newMsg = {
      sender: senderType,
      senderName,
      text,
      timestamp: new Date()
    };

    let ticket = await findTicket(id);

    // Resilient serverless fallback: if container cold-started, recreate ticket so chat never breaks with 404
    if (!ticket) {
      const resolvedOrderId = orderId || (id.startsWith('ticket_') ? `ORD-${Date.now().toString().slice(-6)}` : id);
      const fallbackData = {
        _id: id,
        orderId: resolvedOrderId,
        productName: productName || 'Delivered Product',
        userId: req.user?.id || req.user?._id || req.headers['x-user-id'] || 'user_guest',
        userEmail: req.user?.email || req.body.userEmail || '',
        userName: senderName,
        topic: topic || 'defective',
        description: `Customer support session for ${productName || 'Order'}`,
        status: 'AI_HANDLING',
        messages: []
      };

      if (isDbConnected()) {
        try {
          ticket = await SupportTicket.create(fallbackData);
        } catch (e) {
          ticket = await SupportTicket.mockStore.create(fallbackData);
        }
      } else {
        ticket = await SupportTicket.mockStore.create(fallbackData);
      }
    }

    // AI auto-response check
    const ticketTopic = ticket.topic || topic || 'defective';
    const ticketProd = ticket.productName || productName || 'product';
    const aiAnalysis = generateAIResponse(ticketTopic, text, ticketProd);
    const shouldEscalate = senderType === 'customer' && (aiAnalysis.shouldEscalate || ticket.status === 'ESCALATED');

    let updatedStatus = ticket.status;
    if (senderType === 'agent' && (ticket.status === 'ESCALATED' || ticket.status === 'AI_HANDLING')) {
      updatedStatus = 'ESCALATED'; // Agent actively chatting
    } else if (shouldEscalate) {
      updatedStatus = 'ESCALATED';
    }

    const messagesToAdd = [newMsg];

    // If ticket is in AI mode and message was from customer
    if (senderType === 'customer' && ticket.status !== 'ESCALATED' && ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED') {
      if (aiAnalysis.shouldEscalate) {
        messagesToAdd.push({
          sender: 'ai',
          senderName: 'ShopZone AI Support',
          text: `Transferring your session to our live Customer Care Support Team... A support agent will join and reply shortly!`,
          timestamp: new Date(Date.now() + 200)
        });
      } else {
        messagesToAdd.push({
          sender: 'ai',
          senderName: 'ShopZone AI Support',
          text: aiAnalysis.reply,
          timestamp: new Date(Date.now() + 200)
        });
      }
    }

    let updatedTicket;
    if (ticket.save && typeof ticket.save === 'function') {
      ticket.messages.push(...messagesToAdd);
      ticket.status = updatedStatus;
      if (senderType === 'agent' && !ticket.assignedAgent?.id) {
        ticket.assignedAgent = {
          id: req.user?.id || req.user?._id || '',
          name: senderName,
          email: req.user?.email || ''
        };
      }
      await ticket.save();
      updatedTicket = ticket;
    } else {
      for (const m of messagesToAdd) {
        await SupportTicket.mockStore.addMessage(ticket._id || id, m);
      }
      const agentUpdate = senderType === 'agent' ? {
        assignedAgent: {
          id: req.user?.id || req.user?._id || 'mock_agent',
          name: senderName,
          email: req.user?.email || ''
        }
      } : {};
      updatedTicket = await SupportTicket.mockStore.update(ticket._id || id, {
        status: updatedStatus,
        ...agentUpdate
      });
    }

    broadcastTicketUpdate(req, updatedTicket);
    return res.status(200).json({ success: true, data: updatedTicket });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.escalateToAgent = async (req, res) => {
  try {
    const { id } = req.params;
    let ticket = await findTicket(id);
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }

    const escalationMsg = {
      sender: 'ai',
      senderName: 'ShopZone AI Support',
      text: '🔔 The customer requested to connect with a Live Customer Care Agent. Connected to agent queue.',
      timestamp: new Date()
    };

    let updated;
    if (ticket.save && typeof ticket.save === 'function') {
      ticket.status = 'ESCALATED';
      ticket.messages.push(escalationMsg);
      await ticket.save();
      updated = ticket;
    } else {
      await SupportTicket.mockStore.addMessage(ticket._id || id, escalationMsg);
      updated = await SupportTicket.mockStore.update(ticket._id || id, { status: 'ESCALATED' });
    }

    broadcastTicketUpdate(req, updated);
    return res.status(200).json({ success: true, message: 'Transferred to Live Agent', data: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

async function creditUser(req, userId, userEmail, amount, voucherCode, reason) {
  try {
    const User = require('../../user-service/models/User');
    const mongoose = require('mongoose');
    let updatedBal = 0;
    let vouchersList = [];

    let user = null;
    if (isDbConnected()) {
      try {
        if (userId && mongoose.Types.ObjectId.isValid(userId)) {
          user = await User.findById(userId);
        }
        if (!user && (userId || userEmail)) {
          user = await User.findOne({
            $or: [
              ...(userId ? [{ _id: userId }, { email: userId }] : []),
              ...(userEmail ? [{ email: userEmail }] : [])
            ]
          });
        }
      } catch (e) {
        console.warn('[Support] db find user error:', e.message);
      }
    }

    if (user && user.save) {
      user.walletBalance = (user.walletBalance || 0) + amount;
      if (voucherCode) {
        user.vouchers = user.vouchers || [];
        user.vouchers.push({
          code: voucherCode,
          discount: amount,
          title: reason,
          description: reason
        });
      }
      user.walletTransactions = user.walletTransactions || [];
      user.walletTransactions.unshift({
        type: 'credit',
        amount: amount,
        reason: reason || 'Support Resolution Credit',
        date: new Date()
      });
      await user.save();
      updatedBal = user.walletBalance;
      vouchersList = user.vouchers;
    } else if (User.mockStore) {
      const mockUser = await User.mockStore.findById(userId) || (userEmail ? await User.mockStore.findByEmail(userEmail) : null);
      if (mockUser) {
        const newBal = (mockUser.walletBalance || 0) + amount;
        const newVouchers = [...(mockUser.vouchers || [])];
        if (voucherCode) {
          newVouchers.push({
            code: voucherCode,
            discount: amount,
            title: reason
          });
        }
        const txs = [...(mockUser.walletTransactions || [])];
        txs.unshift({
          type: 'credit',
          amount: amount,
          reason: reason || 'Support Resolution Credit',
          date: new Date()
        });
        await User.mockStore.update(mockUser.id || mockUser._id || userId, {
          walletBalance: newBal,
          vouchers: newVouchers,
          walletTransactions: txs
        });
        updatedBal = newBal;
        vouchersList = newVouchers;
      }
    }

    // Broadcast instant wallet and user updates via Socket.io
    try {
      const io = req.app?.get('io');
      if (io) {
        io.emit('wallet_updated', { userId, userEmail, walletBalance: updatedBal, vouchers: vouchersList });
        io.emit('user_updated', { userId, userEmail, walletBalance: updatedBal });
      }
    } catch (e) {
      console.warn('[Support] socket emit warning:', e.message);
    }
  } catch (err) {
    console.warn('[Support] creditUser warning:', err.message);
  }
}

exports.closeTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const closerRole = req.user?.role || req.headers['x-user-role'] || 'customer';
    const closerName = req.user?.name || req.body.closerName || (closerRole === 'agent' ? 'Support Agent' : 'Customer');
    const senderType = closerRole === 'agent' || closerRole === 'admin' ? 'agent' : 'customer';

    let ticket = await findTicket(id);
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }

    const closeMsg = {
      sender: senderType,
      senderName: closerName,
      text: `🔒 Conversation was closed by ${closerName}. Thank you for contacting ShopZone Customer Support. You can start a new inquiry anytime.`,
      timestamp: new Date()
    };

    let updated;
    if (ticket.save && typeof ticket.save === 'function') {
      ticket.status = 'CLOSED';
      ticket.messages.push(closeMsg);
      await ticket.save();
      updated = ticket;
    } else {
      await SupportTicket.mockStore.addMessage(ticket._id || id, closeMsg);
      updated = await SupportTicket.mockStore.update(ticket._id || id, { status: 'CLOSED' });
    }

    broadcastTicketUpdate(req, updated);
    return res.status(200).json({ success: true, message: 'Conversation closed successfully', data: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.takeAgentAction = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, note } = req.body;
    const agentName = req.user?.name || 'Support Agent';

    let ticket = await findTicket(id);
    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }

    let actionText = '';
    let walletCredit = 0;
    let voucherCode = '';

    if (action === 'REFUND_APPROVED') {
      walletCredit = 500;
      voucherCode = `REFUND-${ticket.orderId}`;
      await creditUser(req, ticket.userId, ticket.userEmail, walletCredit, voucherCode, `Full Refund for Order #${ticket.orderId}`);
      actionText = `🎉 Support Agent ${agentName} approved a FULL REFUND of ₹${walletCredit}. The amount has been credited directly to your ShopZone Wallet, and Voucher code [${voucherCode}] is active on your account!`;
    } else if (action === 'REPLACEMENT_DISPATCHED') {
      const trackingRef = `EXCH-${Date.now().toString().slice(-6)}`;
      try {
        const Order = require('../../order-service/models/Order');
        if (isDbConnected()) {
          await Order.findByIdAndUpdate(ticket.orderId, {
            replacementStatus: 'Replacement Dispatched - Free Exchange Dispatched',
            replacementTrackingId: trackingRef
          });
        } else {
          await Order.mockStore.updateStatus(ticket.orderId, 'PROCESSING', {
            replacementStatus: 'Replacement Dispatched - Free Exchange Dispatched',
            replacementTrackingId: trackingRef
          });
        }
      } catch (e) {
        console.warn('[Support] replacement order update notice:', e.message);
      }
      actionText = `📦 Support Agent ${agentName} has dispatched a FREE REPLACEMENT for this product. Replacement Tracking ID: [${trackingRef}]. Status updated in your Order History!`;
    } else if (action === 'GOODWILL_CREDIT') {
      walletCredit = 200;
      voucherCode = 'SUPPORT200';
      await creditUser(req, ticket.userId, ticket.userEmail, walletCredit, voucherCode, 'Customer Goodwill Credit');
      actionText = `🏷️ Support Agent ${agentName} credited ₹${walletCredit} to your ShopZone Wallet! Voucher [${voucherCode}] has been added to your profile for your next checkout.`;
    } else {
      actionText = `✅ Support Agent ${agentName} marked this complaint as RESOLVED. Note: ${note || 'Issue addressed with customer.'}`;
    }

    const resolutionMsg = {
      sender: 'agent',
      senderName: agentName,
      text: actionText,
      timestamp: new Date()
    };

    const resolutionData = {
      action: action || 'RESOLVED',
      note: note || actionText,
      resolvedBy: agentName,
      walletCredited: walletCredit,
      voucherCode: voucherCode,
      resolvedAt: new Date()
    };

    let updated;
    if (ticket.save && typeof ticket.save === 'function') {
      ticket.status = 'RESOLVED';
      ticket.resolution = resolutionData;
      ticket.messages.push(resolutionMsg);
      await ticket.save();
      updated = ticket;
    } else {
      await SupportTicket.mockStore.addMessage(ticket._id || id, resolutionMsg);
      updated = await SupportTicket.mockStore.update(ticket._id || id, {
        status: 'RESOLVED',
        resolution: resolutionData
      });
    }

    broadcastTicketUpdate(req, updated);
    return res.status(200).json({ success: true, message: 'Action processed successfully', data: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
