const express = require('express');
const { createProxyMiddleware, fixRequestBody } = require('http-proxy-middleware');
const { authenticate, authorize, optionalAuth } = require('../middleware/auth.middleware');

const router = express.Router();
const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'http://127.0.0.1:5002';

const productProxy = createProxyMiddleware({
  target: PRODUCT_SERVICE_URL,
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
      console.error('[Gateway -> Product Service Proxy Error]:', err.message);
      res.status(503).json({
        success: false,
        message: 'Product Service is currently unavailable.'
      });
    }
  }
});

// Public catalog routes
router.get('/health', productProxy);
router.get('/categories', productProxy);
router.get('/', optionalAuth, productProxy);

// Seller's own products (must be before /:id to avoid route conflict)
router.get('/seller/my', authenticate, authorize('admin', 'seller'), productProxy);

// Public product detail
router.get('/:id', optionalAuth, productProxy);

// Admin & Seller product mutation routes
router.post('/', authenticate, authorize('admin', 'seller'), productProxy);
router.put('/:id', authenticate, authorize('admin', 'seller'), productProxy);
router.delete('/:id', authenticate, authorize('admin', 'seller'), productProxy);

// Catch-all
router.use('/', productProxy);

module.exports = router;
