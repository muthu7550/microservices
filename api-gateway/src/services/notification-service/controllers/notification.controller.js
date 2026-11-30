const mongoose = require('mongoose');
const Notification = require('../models/Notification');

const isDbConnected = () => mongoose.connection.readyState === 1;

exports.createNotification = async (req, res) => {
  try {
    const { userId, userEmail, type, title, message, metadata } = req.body;

    if (!userId || !title || !message) {
      return res.status(400).json({ success: false, message: 'userId, title, and message are required' });
    }

    let notification;
    if (isDbConnected()) {
      notification = await Notification.create({
        userId,
        userEmail: userEmail || '',
        type: type || 'GENERAL',
        title,
        message,
        metadata: metadata || {}
      });
    } else {
      notification = await Notification.mockStore.create({
        userId,
        userEmail,
        type,
        title,
        message,
        metadata
      });
    }

    console.log(`[Notification Service] Dispatched "${title}" to User ${userId} (${userEmail})`);

    return res.status(201).json({
      success: true,
      message: 'Notification sent',
      data: notification
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getUserNotifications = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;

    if (isDbConnected()) {
      const notifications = await Notification.find({ userId }).sort({ createdAt: -1 });
      return res.status(200).json({ success: true, count: notifications.length, data: notifications });
    } else {
      const notifications = await Notification.mockStore.findByUserId(userId);
      return res.status(200).json({ success: true, count: notifications.length, data: notifications });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;

    if (isDbConnected()) {
      const notification = await Notification.findByIdAndUpdate(id, { isRead: true }, { new: true });
      if (!notification) return res.status(404).json({ success: false, message: 'Notification not found' });
      return res.status(200).json({ success: true, message: 'Marked as read', data: notification });
    } else {
      const notification = await Notification.mockStore.markRead(id);
      if (!notification) return res.status(404).json({ success: false, message: 'Notification not found' });
      return res.status(200).json({ success: true, message: 'Marked as read', data: notification });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.health = (req, res) => {
  res.status(200).json({
    service: 'notification-service',
    status: 'UP',
    database: isDbConnected() ? 'connected' : 'fallback-mode',
    timestamp: new Date().toISOString()
  });
};