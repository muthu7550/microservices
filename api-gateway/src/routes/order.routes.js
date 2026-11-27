const express = require('express');
const { createProxyMiddleware, fixRequestBody } = require('http-proxy-middleware');
const { authenticate, authorize } = require('../middleware/auth.middleware');

const router = express.Router();
const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL || 'http://127.0.0.1:5003';

const orderProxy = createProxyMiddleware({
  target: ORDER_SERVICE_URL,
  changeOrigin: true,
  on: {
    proxyReq: (proxyReq, req, res) => {
      if (req.user) {
        proxyReq.setHeader('x-user-id', req.user.id || req.user._id || '');
        proxyReq.setHeader('x-user-role', req.user.role || 'customer');
        proxyReq.setHeader('x-user-email', req.user.email || '');
      }
      if (req.body && Object.keys(req.body).length > 0) {
        const bodyData = JSON.stringify(req.body);
        proxyReq.setHeader('Content-Type', 'application/json');
        proxyReq.setHeader('Content-Length', Buffer.byteLength(bodyData));
        proxyReq.removeHeader('Transfer-Encoding');
        proxyReq.write(bodyData);
      }
    },
    error: (err, req, res) => {
      console.error('[Gateway -> Order Service Proxy Error]:', err.message);
      res.status(503).json({
        success: false,
        message: 'Order Service is currently unavailable.'
      });
    }
  }
});

// Health check
router.get('/health', orderProxy);

// Cart routes (Authenticated customer)
router.get('/cart', authenticate, orderProxy);
router.post('/cart', authenticate, orderProxy);
router.delete('/cart/:productId', authenticate, orderProxy);
router.delete('/cart', authenticate, orderProxy);

// Order creation & user orders
router.post('/', authenticate, orderProxy);
router.get('/my-orders', authenticate, orderProxy);
router.get('/seller/orders', authenticate, authorize('admin', 'seller'), orderProxy);
router.get('/:id', authenticate, orderProxy);

// Admin & Seller order status updates
router.get('/', authenticate, authorize('admin'), orderProxy);
router.put('/:id/status', authenticate, authorize('admin', 'seller'), orderProxy);

// Catch-all
router.use('/', orderProxy);

module.exports = router;