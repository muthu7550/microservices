const express = require('express');
const router = express.Router();
const supportController = require('../controllers/support.controller');
const { authMiddleware, requireRole } = require('../../user-service/middleware/auth');

// Customer routes
router.post('/tickets', authMiddleware, supportController.createTicket);
router.get('/tickets/my', authMiddleware, supportController.getMyTickets);
router.get('/tickets/:id', authMiddleware, supportController.getTicketById);
router.post('/tickets/:id/message', authMiddleware, supportController.addMessage);
router.put('/tickets/:id/escalate', authMiddleware, supportController.escalateToAgent);
router.put('/tickets/:id/close', authMiddleware, supportController.closeTicket);

// Agent & Admin routes
router.get('/tickets', authMiddleware, requireRole('agent', 'admin'), supportController.getAllTickets);
router.put('/tickets/:id/action', authMiddleware, requireRole('agent', 'admin'), supportController.takeAgentAction);

module.exports = router;
