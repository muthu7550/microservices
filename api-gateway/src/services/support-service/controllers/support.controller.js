const mongoose = require('mongoose');
const SupportTicket = require('../models/SupportTicket');

const isDbConnected = () => mongoose.connection.readyState === 1;

// Smart AI auto-responder for customer complaints on delivered products
function generateAIResponse(topic, userText = '', productName = 'product') {
  const text = (userText || '').toLowerCase();

  if (text.includes('human') || text.includes('agent') || text.includes('customer care') || text.includes('executive') || text.includes('talk to someone')) {
    return {
      reply: `I understand you would like to speak directly with our Customer Support Team. I am notifying an available support agent right away to join this chat. Please hold on!`,
      shouldEscalate: true
    };
  }

  if (topic === 'defective') {
    return {
      reply: `I am very sorry to hear that your ${productName} is defective. To assist you quickly: 
1. Please check if all packaging protective films and safety locks are removed.
2. Try power-cycling or testing on an alternate socket/cable.
3. If still unresponsive, our support agent can immediately approve a free replacement or instant refund! Would you like to connect with a support agent?`,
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
    const { orderId, productId, productName, topic, description } = req.body;
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    const userName = req.user?.name || req.body.userName || 'Customer';
    const userEmail = req.user?.email || req.body.userEmail || '';

    if (!orderId) {
      return res.status(400).json({ success: false, message: 'orderId is required' });
    }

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
      orderId,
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

    if (isDbConnected()) {
      const ticket = await SupportTicket.create(ticketData);
      return res.status(201).json({ success: true, message: 'Support ticket initiated', data: ticket });
    } else {
      const ticket = await SupportTicket.mockStore.create(ticketData);
      return res.status(201).json({ success: true, message: 'Support ticket initiated', data: ticket });
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getMyTickets = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    if (isDbConnected()) {
      const tickets = await SupportTicket.find({ userId }).sort({ createdAt: -1 });
      return res.status(200).json({ success: true, count: tickets.length, data: tickets });
    } else {
      const tickets = await SupportTicket.mockStore.find({ userId });
      return res.status(200).json({ success: true, count: tickets.length, data: tickets });
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getAllTickets = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = {};
    if (status) filter.status = status;

    if (isDbConnected()) {
      const tickets = await SupportTicket.find(filter).sort({ createdAt: -1 });
      return res.status(200).json({ success: true, count: tickets.length, data: tickets });
    } else {
      const tickets = await SupportTicket.mockStore.find(filter);
      return res.status(200).json({ success: true, count: tickets.length, data: tickets });
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getTicketById = async (req, res) => {
  try {
    const { id } = req.params;
    if (isDbConnected()) {
      const ticket = await SupportTicket.findById(id);
      if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found' });
      return res.status(200).json({ success: true, data: ticket });
    } else {
      const ticket = await SupportTicket.mockStore.findById(id);
      if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found' });
      return res.status(200).json({ success: true, data: ticket });
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.addMessage = async (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;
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

    let ticket;
    if (isDbConnected()) {
      ticket = await SupportTicket.findById(id);
    } else {
      ticket = await SupportTicket.mockStore.findById(id);
    }

    if (!ticket) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }

    // Check if customer is asking for human agent
    const aiAnalysis = generateAIResponse(ticket.topic, text, ticket.productName);
    const shouldEscalate = senderType === 'customer' && (aiAnalysis.shouldEscalate || ticket.status === 'ESCALATED');

    let updatedStatus = ticket.status;
    if (senderType === 'agent' && (ticket.status === 'ESCALATED' || ticket.status === 'AI_HANDLING')) {
      updatedStatus = 'ESCALATED'; // Agent is actively chatting
    } else if (shouldEscalate) {
      updatedStatus = 'ESCALATED';
    }

    const messagesToAdd = [newMsg];

    // If ticket is still in AI mode and message was from customer without requesting agent
    if (senderType === 'customer' && ticket.status === 'AI_HANDLING' && !aiAnalysis.shouldEscalate) {
      messagesToAdd.push({
        sender: 'ai',
        senderName: 'ShopZone AI Support',
        text: aiAnalysis.reply,
        timestamp: new Date(Date.now() + 600)
      });
    } else if (senderType === 'customer' && aiAnalysis.shouldEscalate && ticket.status !== 'ESCALATED') {
      messagesToAdd.push({
        sender: 'ai',
        senderName: 'ShopZone AI Support',
        text: `Transferring your session to our live Customer Care Support Team... An agent will reply shortly!`,
        timestamp: new Date(Date.now() + 600)
      });
    }

    let updatedTicket;
    if (isDbConnected()) {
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
        await SupportTicket.mockStore.addMessage(id, m);
      }
      const agentUpdate = senderType === 'agent' ? {
        assignedAgent: {
          id: req.user?.id || req.user?._id || 'mock_agent',
          name: senderName,
          email: req.user?.email || ''
        }
      } : {};
      updatedTicket = await SupportTicket.mockStore.update(id, {
        status: updatedStatus,
        ...agentUpdate
      });
    }

    return res.status(200).json({ success: true, data: updatedTicket });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.escalateToAgent = async (req, res) => {
  try {
    const { id } = req.params;
    const escalationMsg = {
      sender: 'ai',
      senderName: 'ShopZone AI Support',
      text: '🔔 The customer requested to connect with a Live Customer Care Agent. Connected to agent queue.',
      timestamp: new Date()
    };

    let updated;
    if (isDbConnected()) {
      const ticket = await SupportTicket.findById(id);
      if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found' });
      ticket.status = 'ESCALATED';
      ticket.messages.push(escalationMsg);
      await ticket.save();
      updated = ticket;
    } else {
      await SupportTicket.mockStore.addMessage(id, escalationMsg);
      updated = await SupportTicket.mockStore.update(id, { status: 'ESCALATED' });
    }

    return res.status(200).json({ success: true, message: 'Transferred to Live Agent', data: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.takeAgentAction = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, note } = req.body; // e.g. 'REFUND_APPROVED', 'REPLACEMENT_DISPATCHED', 'GOODWILL_CREDIT', 'RESOLVED'
    const agentName = req.user?.name || 'Support Agent';

    let actionText = '';
    if (action === 'REFUND_APPROVED') {
      actionText = `🎉 Support Agent ${agentName} approved a FULL REFUND for this order. It will reflect in your account within 2-3 business days.`;
    } else if (action === 'REPLACEMENT_DISPATCHED') {
      actionText = `📦 Support Agent ${agentName} has dispatched a FREE REPLACEMENT for this product. Tracking details will be sent to your email.`;
    } else if (action === 'GOODWILL_CREDIT') {
      actionText = `🏷️ Support Agent ${agentName} issued a ₹200 store credit voucher code [SUPPORT200] to your account.`;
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
      resolvedAt: new Date()
    };

    let updated;
    if (isDbConnected()) {
      const ticket = await SupportTicket.findById(id);
      if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found' });
      ticket.status = 'RESOLVED';
      ticket.resolution = resolutionData;
      ticket.messages.push(resolutionMsg);
      await ticket.save();
      updated = ticket;
    } else {
      await SupportTicket.mockStore.addMessage(id, resolutionMsg);
      updated = await SupportTicket.mockStore.update(id, {
        status: 'RESOLVED',
        resolution: resolutionData
      });
    }

    return res.status(200).json({ success: true, message: 'Action processed successfully', data: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
