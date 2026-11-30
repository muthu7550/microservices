const express = require('express');
const router = express.Router();

let directUserRouter;
try {
  directUserRouter = require('../services/user-service/routes/user.routes');
} catch (e) {
  try {
    directUserRouter = require('../../../services/user-service/src/routes/user.routes');
  } catch (err) {
    console.warn('[User Routes] Could not load direct user router:', err.message);
  }
}

const USER_SERVICE_URL = process.env.USER_SERVICE_URL;
const isExternalProxy = USER_SERVICE_URL && 
  !USER_SERVICE_URL.includes('127.0.0.1') && 
  !USER_SERVICE_URL.includes('localhost') && 
  !USER_SERVICE_URL.includes('microservices-mu.vercel.app');

if (isExternalProxy) {
  const { createProxyMiddleware } = require('http-proxy-middleware');
  const userProxy = createProxyMiddleware({
    target: USER_SERVICE_URL,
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
        if (directUserRouter) {
          return directUserRouter(req, res);
        }
        res.status(503).json({
          success: false,
          message: 'User Service is currently unavailable.'
        });
      }
    }
  });
  router.use(userProxy);
} else if (directUserRouter) {
  router.use(directUserRouter);
}

module.exports = router;
