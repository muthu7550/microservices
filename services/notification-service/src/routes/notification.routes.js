const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notification.controller');
const { authMiddleware } = require('../middleware/auth');

router.get('/health', notificationController.health);
// Internal & protected dispatch endpoint
router.post('/', notificationController.createNotification);
router.get('/my', authMiddleware, notificationController.getUserNotifications);
router.put('/:id/read', authMiddleware, notificationController.markAsRead);

module.exports = router;