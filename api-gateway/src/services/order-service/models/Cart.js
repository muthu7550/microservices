const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema({
  productId: { type: String, required: true },
  name: { type: String, required: true },
  price: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1, default: 1 },
  imageUrl: { type: String, default: '' }
});

const cartSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    items: [cartItemSchema],
    totalPrice: { type: Number, default: 0.0 }
  },
  {
    timestamps: true
  }
);

// Fallback in-memory store
const inMemoryCarts = new Map();

const Cart = mongoose.models.Cart || mongoose.model('Cart', cartSchema);

Cart.mockStore = {
  async getByUserId(userId) {
    if (!inMemoryCarts.has(userId)) {
      inMemoryCarts.set(userId, { userId, items: [], totalPrice: 0 });
    }
    return inMemoryCarts.get(userId);
  },
  async addItem(userId, item) {
    const cart = await this.getByUserId(userId);
    const existingIndex = cart.items.findIndex((i) => i.productId === item.productId);
    if (existingIndex > -1) {
      cart.items[existingIndex].quantity += Number(item.quantity || 1);
    } else {
      cart.items.push(item);
    }
    cart.totalPrice = cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    return cart;
  },
  async removeItem(userId, productId) {
    const cart = await this.getByUserId(userId);
    cart.items = cart.items.filter((i) => i.productId !== productId);
    cart.totalPrice = cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    return cart;
  },
  async clear(userId) {
    const cart = { userId, items: [], totalPrice: 0 };
    inMemoryCarts.set(userId, cart);
    return cart;
  }
};

module.exports = Cart;