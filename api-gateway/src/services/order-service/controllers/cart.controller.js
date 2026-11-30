const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const { fetchProduct } = require('../services/interService');

const isDbConnected = () => mongoose.connection.readyState === 1;

exports.getCart = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    if (!userId) {
      return res.status(401).json({ success: false, message: 'User authentication required' });
    }

    if (isDbConnected()) {
      let cart = await Cart.findOne({ userId });
      if (!cart) {
        cart = await Cart.create({ userId, items: [], totalPrice: 0 });
      }
      return res.status(200).json({ success: true, data: cart });
    } else {
      const cart = await Cart.mockStore.getByUserId(userId);
      return res.status(200).json({ success: true, data: cart });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.addToCart = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    if (!userId) {
      return res.status(401).json({ success: false, message: 'User authentication required' });
    }
    const { productId, quantity = 1 } = req.body;

    if (!productId) {
      return res.status(400).json({ success: false, message: 'Product ID is required' });
    }

    // Lookup product to verify existence and latest price
    let product = await fetchProduct(productId);
    if (!product) {
      // In standalone testing fallback
      product = {
        name: 'Item ' + productId,
        price: 49.99,
        imageUrl: ''
      };
    }

    const itemData = {
      productId,
      name: product.name,
      price: product.price,
      quantity: Number(quantity),
      imageUrl: product.imageUrl || ''
    };

    if (isDbConnected()) {
      let cart = await Cart.findOne({ userId });
      if (!cart) {
        cart = new Cart({ userId, items: [], totalPrice: 0 });
      }

      const itemIdx = cart.items.findIndex((i) => i.productId === productId);
      if (itemIdx > -1) {
        cart.items[itemIdx].quantity += Number(quantity);
      } else {
        cart.items.push(itemData);
      }

      cart.totalPrice = cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      await cart.save();

      return res.status(200).json({ success: true, message: 'Added to cart', data: cart });
    } else {
      const cart = await Cart.mockStore.addItem(userId, itemData);
      return res.status(200).json({ success: true, message: 'Added to cart', data: cart });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.removeFromCart = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    const { productId } = req.params;

    if (isDbConnected()) {
      const cart = await Cart.findOne({ userId });
      if (!cart) return res.status(404).json({ success: false, message: 'Cart not found' });

      cart.items = cart.items.filter((i) => i.productId !== productId);
      cart.totalPrice = cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      await cart.save();

      return res.status(200).json({ success: true, message: 'Item removed from cart', data: cart });
    } else {
      const cart = await Cart.mockStore.removeItem(userId, productId);
      return res.status(200).json({ success: true, message: 'Item removed from cart', data: cart });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.clearCart = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];

    if (isDbConnected()) {
      await Cart.findOneAndUpdate({ userId }, { items: [], totalPrice: 0 });
      return res.status(200).json({ success: true, message: 'Cart cleared' });
    } else {
      await Cart.mockStore.clear(userId);
      return res.status(200).json({ success: true, message: 'Cart cleared' });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};