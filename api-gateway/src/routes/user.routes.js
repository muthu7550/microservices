const express = require('express');
const { createProxyMiddleware, fixRequestBody } = require('http-proxy-middleware');
const { authenticate, authorize } = require('../middleware/auth.middleware');

const router = express.Router();
const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://127.0.0.1:5001';

const userProxy = createProxyMiddleware({
  target: USER_SERVICE_URL,
  changeOrigin: true,
  on: {
    proxyReq: (proxyReq, req, res) => {
      // Forward injected gateway user headers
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
      console.error('[Gateway -> User Service Proxy Error]:', err.message);
      res.status(503).json({
        success: false,
        message: 'User Service is currently unavailable. Please verify the service is running.'
      });
    }
  }
});

// Public auth endpoints
router.post('/register', userProxy);
router.post('/login', userProxy);
router.post('/forgot-password', userProxy);
router.post('/reset-password', userProxy);
router.get('/health', userProxy);

// Protected user profile endpoints
router.get('/profile', authenticate, userProxy);
router.put('/profile', authenticate, userProxy);

// Admin-only user management
router.get('/', authenticate, authorize('admin'), userProxy);
router.put('/:id/verify', authenticate, authorize('admin'), userProxy);
router.put('/:id/block', authenticate, authorize('admin'), userProxy);
router.put('/:id/unblock', authenticate, authorize('admin'), userProxy);

// Auth-required routes
router.get('/:id', authenticate, userProxy);

// Fallback proxy for any other user service subroutes
router.use('/', userProxy);

module.exports = router;
