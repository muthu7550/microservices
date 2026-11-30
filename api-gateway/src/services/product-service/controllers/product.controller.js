const mongoose = require('mongoose');
const Product = require('../models/Product');

const isDbConnected = () => mongoose.connection.readyState === 1;

exports.getProducts = async (req, res) => {
  try {
    const { category, search, minPrice, maxPrice, sort, page = 1, limit = 10 } = req.query;

    if (isDbConnected()) {
      const query = { isActive: true };

      if (category) {
        query.category = { $regex: new RegExp(`^${category}$`, 'i') };
      }
      if (search) {
        query.$or = [
          { name: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } }
        ];
      }
      if (minPrice || maxPrice) {
        query.price = {};
        if (minPrice) query.price.$gte = Number(minPrice);
        if (maxPrice) query.price.$lte = Number(maxPrice);
      }

      let sortOption = { createdAt: -1 };
      if (sort === 'price_asc') sortOption = { price: 1 };
      if (sort === 'price_desc') sortOption = { price: -1 };

      const skip = (Number(page) - 1) * Number(limit);
      const total = await Product.countDocuments(query);
      const products = await Product.find(query)
        .sort(sortOption)
        .skip(skip)
        .limit(Number(limit));

      return res.status(200).json({
        success: true,
        count: products.length,
        total,
        page: Number(page),
        pages: Math.ceil(total / Number(limit)),
        data: products
      });
    } else {
      const all = await Product.mockStore.find({ category, search });
      return res.status(200).json({
        success: true,
        count: all.length,
        total: all.length,
        page: 1,
        pages: 1,
        data: all
      });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    if (isDbConnected()) {
      const product = await Product.findById(id);
      if (!product || !product.isActive) {
        return res.status(404).json({ success: false, message: 'Product not found' });
      }
      return res.status(200).json({ success: true, data: product });
    } else {
      const product = await Product.mockStore.findById(id);
      if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
      return res.status(200).json({ success: true, data: product });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.createProduct = async (req, res) => {
  try {
    const { name, description, price, category, stock, imageUrl, sku, images } = req.body;
    const sellerId = req.user?.id || req.user?._id || req.headers['x-user-id'] || req.body.sellerId || '';

    if (!name || !description || price === undefined || !category) {
      return res.status(400).json({
        success: false,
        message: 'Name, description, price, and category are required'
      });
    }

    const generatedSku = sku || `SKU-${Date.now().toString().slice(-6)}`;

    if (isDbConnected()) {
      const product = await Product.create({
        name,
        description,
        price,
        category,
        stock: stock !== undefined ? Number(stock) : 0,
        imageUrl: imageUrl || 'https://placehold.co/400x400/png?text=Product',
        images: images || [],
        sku: generatedSku,
        sellerId
      });
      return res.status(201).json({ success: true, message: 'Product created', data: product });
    } else {
      const product = await Product.mockStore.create({
        name,
        description,
        price,
        category,
        stock,
        imageUrl,
        images,
        sku: generatedSku,
        sellerId
      });
      return res.status(201).json({ success: true, message: 'Product created', data: product });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const userRole = req.user?.role || req.headers['x-user-role'] || '';
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'] || '';

    if (isDbConnected()) {
      const product = await Product.findById(id);
      if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

      // Ownership check for sellers
      if (userRole === 'seller' && product.sellerId !== userId) {
        return res.status(403).json({ success: false, message: 'You can only update your own products' });
      }

      const updated = await Product.findByIdAndUpdate(id, req.body, { new: true, runValidators: true });
      return res.status(200).json({ success: true, message: 'Product updated', data: updated });
    } else {
      const product = await Product.mockStore.findById(id);
      if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

      // Ownership check for sellers
      if (userRole === 'seller' && product.sellerId !== userId) {
        return res.status(403).json({ success: false, message: 'You can only update your own products' });
      }

      const updated = await Product.mockStore.update(id, req.body);
      return res.status(200).json({ success: true, message: 'Product updated', data: updated });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const userRole = req.user?.role || req.headers['x-user-role'] || '';
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'] || '';

    if (isDbConnected()) {
      const product = await Product.findById(id);
      if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

      // Ownership check for sellers
      if (userRole === 'seller' && product.sellerId !== userId) {
        return res.status(403).json({ success: false, message: 'You can only delete your own products' });
      }

      await Product.findByIdAndUpdate(id, { isActive: false }, { new: true });
      return res.status(200).json({ success: true, message: 'Product deactivated successfully' });
    } else {
      const product = await Product.mockStore.findById(id);
      if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

      // Ownership check for sellers
      if (userRole === 'seller' && product.sellerId !== userId) {
        return res.status(403).json({ success: false, message: 'You can only delete your own products' });
      }

      await Product.mockStore.delete(id);
      return res.status(200).json({ success: true, message: 'Product deactivated successfully' });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getSellerProducts = async (req, res) => {
  try {
    const sellerId = req.user?.id || req.user?._id || req.headers['x-user-id'] || '';

    if (!sellerId) {
      return res.status(400).json({ success: false, message: 'Seller ID is required' });
    }

    if (isDbConnected()) {
      const products = await Product.find({ sellerId, isActive: true });
      return res.status(200).json({
        success: true,
        count: products.length,
        data: products
      });
    } else {
      const products = await Product.mockStore.find({ sellerId });
      return res.status(200).json({
        success: true,
        count: products.length,
        data: products
      });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Inter-service endpoints: stock reduction & restoration
exports.reduceStock = async (req, res) => {
  try {
    const { id } = req.params;
    const { quantity = 1 } = req.body;

    if (quantity <= 0) {
      return res.status(400).json({ success: false, message: 'Quantity must be greater than 0' });
    }

    if (isDbConnected()) {
      const product = await Product.findById(id);
      if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
      if (product.stock < quantity) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${product.name}. Available: ${product.stock}, Requested: ${quantity}`
        });
      }

      product.stock -= quantity;
      await product.save();
      return res.status(200).json({ success: true, message: 'Stock reserved successfully', data: product });
    } else {
      const result = await Product.mockStore.reduceStock(id, quantity);
      if (!result.success) {
        return res.status(400).json(result);
      }
      return res.status(200).json({ success: true, message: 'Stock reserved successfully', data: result.product });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.restoreStock = async (req, res) => {
  try {
    const { id } = req.params;
    const { quantity = 1 } = req.body;

    if (isDbConnected()) {
      const product = await Product.findById(id);
      if (product) {
        product.stock += quantity;
        await product.save();
      }
      return res.status(200).json({ success: true, message: 'Stock restored', data: product });
    } else {
      const product = await Product.mockStore.restoreStock(id, quantity);
      return res.status(200).json({ success: true, message: 'Stock restored', data: product });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getCategories = async (req, res) => {
  try {
    if (isDbConnected()) {
      const categories = await Product.find({ isActive: true }).distinct('category');
      return res.status(200).json({ success: true, data: categories });
    } else {
      const categories = await Product.mockStore.distinctCategories();
      return res.status(200).json({ success: true, data: categories });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.health = (req, res) => {
  res.status(200).json({
    service: 'product-service',
    status: 'UP',
    database: isDbConnected() ? 'connected' : 'fallback-mode',
    timestamp: new Date().toISOString()
  });
};
