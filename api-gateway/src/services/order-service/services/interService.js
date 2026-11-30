const axios = require('axios');

const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'https://microservices-mu.vercel.app';
const PAYMENT_SERVICE_URL = process.env.PAYMENT_SERVICE_URL || 'https://microservices-mu.vercel.app';
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'https://microservices-mu.vercel.app';

// Inter-service helper to fetch product info
exports.fetchProduct = async (productId) => {
  try {
    const res = await axios.get(`${PRODUCT_SERVICE_URL}/api/products/${productId}`, { timeout: 3000 });
    return res.data?.data;
  } catch (error) {
    console.warn(`[Order Service -> Product Service] Could not fetch product ${productId}:`, error.message);
    return null;
  }
};

// Inter-service helper to reserve stock
exports.reserveProductStock = async (productId, quantity) => {
  try {
    const res = await axios.post(`${PRODUCT_SERVICE_URL}/api/products/${productId}/reduce-stock`, { quantity }, { timeout: 3000 });
    return res.data?.success;
  } catch (error) {
    console.warn(`[Order Service -> Product Service] Failed to reserve stock for ${productId}:`, error.message);
    return false;
  }
};

// Inter-service helper to restore stock on cancellation
exports.restoreProductStock = async (productId, quantity) => {
  try {
    await axios.post(`${PRODUCT_SERVICE_URL}/api/products/${productId}/restore-stock`, { quantity }, { timeout: 3000 });
  } catch (error) {
    console.warn(`[Order Service -> Product Service] Failed to restore stock for ${productId}:`, error.message);
  }
};

// Inter-service notification trigger
exports.sendOrderNotification = async (notificationData) => {
  try {
    await axios.post(`${NOTIFICATION_SERVICE_URL}/api/notifications`, notificationData, { timeout: 3000 });
    console.log('[Order Service -> Notification Service] Order notification dispatched successfully');
  } catch (error) {
    console.warn('[Order Service -> Notification Service] Notification failed:', error.message);
  }
};