const express = require('express');
const router = express.Router();

let directNotificationRouter;
try {
  directNotificationRouter = require('../services/notification-service/routes/notification.routes');
} catch (e) {
  try {
    directNotificationRouter = require('../../../services/notification-service/src/routes/notification.routes');
  } catch (err) {
    console.warn('[Notification Routes] Could not load direct notification router:', err.message);
  }
}

const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL;
const isExternalProxy = NOTIFICATION_SERVICE_URL && 
  !NOTIFICATION_SERVICE_URL.includes('127.0.0.1') && 
  !NOTIFICATION_SERVICE_URL.includes('localhost') && 
  !NOTIFICATION_SERVICE_URL.includes('microservices-mu.vercel.app');

if (isExternalProxy) {
  const { createProxyMiddleware } = require('http-proxy-middleware');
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
        if (directNotificationRouter) {
          return directNotificationRouter(req, res);
        }
        res.status(503).json({
          success: false,
          message: 'Notification Service is currently unavailable.'
        });
      }
    }
  });
  router.use(notificationProxy);
} else if (directNotificationRouter) {
  router.use(directNotificationRouter);
}

module.exports = router;