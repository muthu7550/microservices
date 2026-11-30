const express = require('express');
const router = express.Router();

let directPaymentRouter;
try {
  directPaymentRouter = require('../services/payment-service/routes/payment.routes');
} catch (e) {
  try {
    directPaymentRouter = require('../../../services/payment-service/src/routes/payment.routes');
  } catch (err) {
    console.warn('[Payment Routes] Could not load direct payment router:', err.message);
  }
}

const PAYMENT_SERVICE_URL = process.env.PAYMENT_SERVICE_URL;
const isExternalProxy = PAYMENT_SERVICE_URL && 
  !PAYMENT_SERVICE_URL.includes('127.0.0.1') && 
  !PAYMENT_SERVICE_URL.includes('localhost') && 
  !PAYMENT_SERVICE_URL.includes('microservices-mu.vercel.app');

if (isExternalProxy) {
  const { createProxyMiddleware } = require('http-proxy-middleware');
  const paymentProxy = createProxyMiddleware({
    target: PAYMENT_SERVICE_URL,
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
        if (directPaymentRouter) {
          return directPaymentRouter(req, res);
        }
        res.status(503).json({
          success: false,
          message: 'Payment Service is currently unavailable.'
        });
      }
    }
  });
  router.use(paymentProxy);
} else if (directPaymentRouter) {
  router.use(directPaymentRouter);
}

module.exports = router;