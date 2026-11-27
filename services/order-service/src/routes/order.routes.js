const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order.controller');
const cartController = require('../controllers/cart.controller');
const { authMiddleware, requireRole } = require('../middleware/auth');

// Cart routes
router.get('/cart', authMiddleware, cartController.getCart);
router.post('/cart', authMiddleware, cartController.addToCart);
router.delete('/cart/:productId', authMiddleware, cartController.removeFromCart);
router.delete('/cart', authMiddleware, cartController.clearCart);

// Order routes
router.get('/health', orderController.health);
router.post('/', authMiddleware, orderController.createOrder);
router.get('/my-orders', authMiddleware, orderController.getUserOrders);
router.get('/seller/orders', authMiddleware, requireRole('admin', 'seller'), orderController.getSellerOrders);
router.get('/:id', authMiddleware, orderController.getOrderById);

// Admin and Seller protected order endpoints
router.get('/', authMiddleware, requireRole('admin'), orderController.getAllOrders);
router.put('/:id/status', authMiddleware, requireRole('admin', 'seller'), orderController.updateOrderStatus);

// Internal endpoint (e.g. called by Payment Service to confirm payment on order)
router.patch('/:id/payment', orderController.updateOrderStatus);

module.exports = router;