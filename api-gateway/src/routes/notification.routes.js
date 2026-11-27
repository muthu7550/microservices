const express = require('express');
const { createProxyMiddleware, fixRequestBody } = require('http-proxy-middleware');
const { authenticate } = require('../middleware/auth.middleware');

const router = express.Router();
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'http://127.0.0.1:5005';

const notificationProxy = createProxyMiddleware({
  target: NOTIFICATION_SERVICE_URL,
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
      console.error('[Gateway -> Notification Service Proxy Error]:', err.message);
      res.status(503).json({
        success: false,
        message: 'Notification Service is currently unavailable.'
      });
    }
  }
});

router.get('/health', notificationProxy);
router.get('/my', authenticate, notificationProxy);
router.put('/:id/read', authenticate, notificationProxy);
router.post('/', notificationProxy); // Allows inter-service notification triggers

router.use('/', notificationProxy);

module.exports = router;