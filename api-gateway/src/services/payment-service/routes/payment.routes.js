const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/payment.controller');
const { authMiddleware } = require('../middleware/auth');

router.get('/health', paymentController.health);
router.post('/process', authMiddleware, paymentController.processPayment);
router.get('/order/:orderId', authMiddleware, paymentController.getPaymentByOrderId);
router.post('/refund/:id', authMiddleware, paymentController.refundPayment);

module.exports = router;