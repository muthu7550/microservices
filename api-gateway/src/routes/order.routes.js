const express = require('express');
const router = express.Router();

let directOrderRouter;
try {
  directOrderRouter = require('../services/order-service/routes/order.routes');
} catch (e) {
  try {
    directOrderRouter = require('../../../services/order-service/src/routes/order.routes');
  } catch (err) {
    console.warn('[Order Routes] Could not load direct order router:', err.message);
  }
}

const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL;
const isExternalProxy = ORDER_SERVICE_URL && 
  !ORDER_SERVICE_URL.includes('127.0.0.1') && 
  !ORDER_SERVICE_URL.includes('localhost') && 
  !ORDER_SERVICE_URL.includes('microservices-mu.vercel.app');

if (isExternalProxy) {
  const { createProxyMiddleware } = require('http-proxy-middleware');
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
        if (directOrderRouter) {
          return directOrderRouter(req, res);
        }
        res.status(503).json({
          success: false,
          message: 'Order Service is currently unavailable.'
        });
      }
    }
  });
  router.use(orderProxy);
} else if (directOrderRouter) {
  router.use(directOrderRouter);
}

module.exports = router;