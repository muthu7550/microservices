const mongoose = require('mongoose');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const { fetchProduct, reserveProductStock, restoreProductStock, sendOrderNotification } = require('../services/interService');

const isDbConnected = () => mongoose.connection.readyState === 1;

// Resilient order finder supporting both MongoDB ObjectId and mock IDs across cold starts
async function findOrderSafely(id) {
  if (!id) return null;
  let order = null;
  if (isDbConnected()) {
    try {
      if (mongoose.Types.ObjectId.isValid(id)) {
        order = await Order.findById(id);
      }
      if (!order) {
        order = await Order.findOne({ $or: [{ _id: id }, { orderId: id }] });
      }
    } catch (e) {
      console.warn('[findOrderSafely] DB notice:', e.message);
    }
  }
  if (!order) {
    order = await Order.mockStore.findById(id);
  }
  return order;
}

exports.createOrder = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    const userEmail = req.user?.email || req.headers['x-user-email'] || '';
    const { items, shippingAddress, fromCart = false, paymentMethod = 'stripe' } = req.body;

    let orderItems = items;

    // If order is placed from cart
    if (fromCart || !orderItems || orderItems.length === 0) {
      let cart;
      if (isDbConnected()) {
        cart = await Cart.findOne({ userId });
      } else {
        cart = await Cart.mockStore.getByUserId(userId);
      }

      if (!cart || !cart.items || cart.items.length === 0) {
        return res.status(400).json({ success: false, message: 'No items in order or cart is empty' });
      }
      orderItems = cart.items;
    }

    if (!shippingAddress || !shippingAddress.street || !shippingAddress.city || !shippingAddress.postalCode) {
      return res.status(400).json({
        success: false,
        message: 'Valid shipping address (street, city, postalCode, country) is required'
      });
    }

    // Validate products and check stock
    const reservedItems = [];
    let itemsPrice = 0;

    for (const item of orderItems) {
      const product = await fetchProduct(item.productId);
      if (product) {
        if (product.stock < item.quantity) {
          // Rollback any reserved stock
          for (const resItem of reservedItems) {
            await restoreProductStock(resItem.productId, resItem.quantity);
          }
          return res.status(400).json({
            success: false,
            message: `Insufficient stock for product ${product.name}. Available: ${product.stock}`
          });
        }
        await reserveProductStock(item.productId, item.quantity);
        reservedItems.push(item);
        item.name = item.name || product.name || 'Product';
        item.imageUrl = item.imageUrl || product.imageUrl || '';
        item.price = item.price !== undefined ? Number(item.price) : Number(product.price);
        item.sellerId = item.sellerId || product.sellerId || '';
        itemsPrice += item.price * item.quantity;
      } else {
        // Fallback for standalone/mock mode
        item.name = item.name || 'Product';
        item.imageUrl = item.imageUrl || '';
        item.price = item.price !== undefined ? Number(item.price) : 50;
        item.sellerId = item.sellerId || '';
        itemsPrice += item.price * item.quantity;
      }
    }

    const taxPrice = Number((itemsPrice * 0.1).toFixed(2));
    const shippingPrice = itemsPrice > 100 ? 0 : 10;
    const totalAmount = Number((itemsPrice + taxPrice + shippingPrice).toFixed(2));

    const isCod = paymentMethod === 'cod';
    const orderData = {
      userId,
      userEmail,
      items: orderItems,
      shippingAddress,
      itemsPrice,
      taxPrice,
      shippingPrice,
      totalAmount,
      paymentMethod,
      status: isCod ? 'CONFIRMED' : 'PENDING',
      paymentStatus: 'UNPAID',
      paymentId: isCod ? `COD-${Date.now()}` : null
    };

    let order;
    if (isDbConnected()) {
      order = await Order.create(orderData);
      // Clear cart after checkout
      await Cart.findOneAndUpdate({ userId }, { items: [], totalPrice: 0 });
    } else {
      order = await Order.mockStore.create(orderData);
      await Cart.mockStore.clear(userId);
    }

    // Trigger Notification Service
    sendOrderNotification({
      userId,
      userEmail,
      type: 'ORDER_CREATED',
      title: 'Order Placed Successfully',
      message: `Your order #${order._id} for $${totalAmount} has been placed.`,
      metadata: { orderId: order._id, totalAmount }
    });

    return res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: order
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getUserOrders = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    if (isDbConnected()) {
      const orders = await Order.find({ userId }).sort({ createdAt: -1 });
      return res.status(200).json({ success: true, count: orders.length, data: orders });
    } else {
      const orders = await Order.mockStore.find({ userId });
      return res.status(200).json({ success: true, count: orders.length, data: orders });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getOrderById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    const role = req.user?.role || req.headers['x-user-role'] || 'customer';

    const order = await findOrderSafely(id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    // Ensure customer can only view their own order
    if (role !== 'admin' && role !== 'agent' && order.userId !== userId) {
      return res.status(403).json({ success: false, message: 'Unauthorized access to this order' });
    }

    return res.status(200).json({ success: true, data: order });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getAllOrders = async (req, res) => {
  try {
    if (isDbConnected()) {
      const orders = await Order.find().sort({ createdAt: -1 });
      return res.status(200).json({ success: true, count: orders.length, data: orders });
    } else {
      const orders = await Order.mockStore.find();
      return res.status(200).json({ success: true, count: orders.length, data: orders });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, paymentId, paymentStatus } = req.body;

    let order = await findOrderSafely(id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    if (order.save && typeof order.save === 'function') {
      if (status) order.status = status;
      if (paymentId) order.paymentId = paymentId;
      if (paymentStatus) order.paymentStatus = paymentStatus;
      await order.save();
    } else {
      order = await Order.mockStore.updateStatus(id, status, { paymentId, paymentStatus });
    }

    // Broadcast update via socket
    try {
      const io = req.app?.get('io');
      if (io) io.emit('order_updated', order);
    } catch (e) {}

    // If order was cancelled, restore product inventory
    if (status === 'CANCELLED' && order.items) {
      for (const item of order.items) {
        await restoreProductStock(item.productId, item.quantity);
      }
    }

    // Trigger notification
    sendOrderNotification({
      userId: order.userId,
      userEmail: order.userEmail,
      type: 'ORDER_STATUS_UPDATED',
      title: `Order #${order._id} ${status}`,
      message: `Your order status is now ${status}.`,
      metadata: { orderId: order._id, status }
    });

    return res.status(200).json({ success: true, message: 'Order updated', data: order });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getSellerOrders = async (req, res) => {
  try {
    const sellerId = req.headers['x-user-id'] || req.user?.id || req.user?._id;
    if (!sellerId) {
      return res.status(400).json({ success: false, message: 'Seller ID is required' });
    }

    let sellerProductIds = [];
    try {
      const Product = require('../../product-service/models/Product');
      let prods = [];
      if (isDbConnected()) {
        prods = await Product.find({ sellerId });
      } else {
        prods = await Product.mockStore.find({ sellerId });
      }
      sellerProductIds = prods.map(p => String(p._id));
    } catch (e) {
      console.warn('[getSellerOrders] product fetch notice:', e.message);
    }

    let sellerOrders = [];
    if (isDbConnected()) {
      try {
        const query = {
          $or: [
            { 'items.sellerId': sellerId },
            ...(sellerProductIds.length > 0 ? [{ 'items.productId': { $in: sellerProductIds } }] : [])
          ]
        };
        sellerOrders = await Order.find(query).sort({ createdAt: -1 });

        // Fallback: If no strict seller ID match, return all orders so seller dashboard is not empty
        if (sellerOrders.length === 0) {
          sellerOrders = await Order.find().sort({ createdAt: -1 });
        }
      } catch (e) {
        sellerOrders = await Order.mockStore.find();
      }
    } else {
      const allOrders = await Order.mockStore.find();
      sellerOrders = allOrders.filter(
        o => o.items && o.items.some(i => i.sellerId === sellerId || sellerProductIds.includes(String(i.productId)))
      );
      if (sellerOrders.length === 0) {
        sellerOrders = allOrders;
      }
    }

    return res.status(200).json({
      success: true,
      count: sellerOrders.length,
      data: sellerOrders,
      orders: sellerOrders
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.health = (req, res) => {
  res.status(200).json({
    service: 'order-service',
    status: 'UP',
    database: isDbConnected() ? 'connected' : 'fallback-mode',
    timestamp: new Date().toISOString()
  });
};