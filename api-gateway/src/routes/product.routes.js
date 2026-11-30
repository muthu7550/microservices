const express = require('express');
const router = express.Router();

let directProductRouter;
try {
  directProductRouter = require('../services/product-service/routes/product.routes');
} catch (e) {
  try {
    directProductRouter = require('../../../services/product-service/src/routes/product.routes');
  } catch (err) {
    console.warn('[Product Routes] Could not load direct product router:', err.message);
  }
}

const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL;
const isExternalProxy = PRODUCT_SERVICE_URL && 
  !PRODUCT_SERVICE_URL.includes('127.0.0.1') && 
  !PRODUCT_SERVICE_URL.includes('localhost') && 
  !PRODUCT_SERVICE_URL.includes('microservices-mu.vercel.app');

if (isExternalProxy) {
  const { createProxyMiddleware } = require('http-proxy-middleware');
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
        if (directProductRouter) {
          return directProductRouter(req, res);
        }
        res.status(503).json({
          success: false,
          message: 'Product Service is currently unavailable.'
        });
      }
    }
  });
  router.use(productProxy);
} else if (directProductRouter) {
  router.use(directProductRouter);
}

module.exports = router;
