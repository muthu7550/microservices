const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide a product name'],
      trim: true
    },
    description: {
      type: String,
      required: [true, 'Please provide a product description'],
      trim: true
    },
    price: {
      type: Number,
      required: [true, 'Please provide a product price'],
      min: [0, 'Price must be positive']
    },
    category: {
      type: String,
      required: [true, 'Please provide a product category'],
      trim: true,
      index: true
    },
    stock: {
      type: Number,
      required: [true, 'Please provide stock quantity'],
      min: [0, 'Stock cannot be negative'],
      default: 0
    },
    imageUrl: {
      type: String,
      default: 'https://placehold.co/400x400/png?text=Product'
    },
    images: {
      type: [String],
      default: []
    },
    sku: {
      type: String,
      unique: true,
      trim: true
    },
    sellerId: {
      type: String,
      default: ''
    },
    ratings: {
      average: { type: Number, default: 0 },
      count: { type: Number, default: 0 }
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

productSchema.index({ name: 'text', description: 'text' });

// In-memory + disk-backed fallback mock repository for serverless persistence
const fs = require('fs');
const os = require('os');
const path = require('path');

const PROD_STORE_FILE = path.join(os.tmpdir(), 'shopzone_products_store.json');

function getDefaultProducts() {
  return [
    {
      _id: 'mock_prod_1',
      name: 'Wireless Noise-Canceling Headphones',
      description: 'Premium over-ear wireless headphones with active noise cancellation and 30h battery life.',
      price: 199.99,
      category: 'Electronics',
      stock: 50,
      imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500',
      images: [],
      sku: 'AUDIO-WH-100',
      sellerId: '',
      ratings: { average: 4.8, count: 42 },
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    },
    {
      _id: 'mock_prod_2',
      name: 'Ergonomic Mechanical Keyboard',
      description: 'Custom hot-swappable mechanical switches with RGB backlight and wrist rest.',
      price: 89.99,
      category: 'Electronics',
      stock: 35,
      imageUrl: 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?w=500',
      images: [],
      sku: 'KEY-MECH-87',
      sellerId: '',
      ratings: { average: 4.6, count: 28 },
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    },
    {
      _id: 'mock_prod_3',
      name: 'Smart Fitness Tracker Watch',
      description: 'Track heart rate, sleep, steps, and sports metrics with 7-day battery life and water resistance.',
      price: 59.99,
      category: 'Wearables',
      stock: 80,
      imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=500',
      images: [],
      sku: 'FIT-WATCH-02',
      sellerId: '',
      ratings: { average: 4.4, count: 19 },
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    }
  ];
}

function loadProducts() {
  try {
    if (fs.existsSync(PROD_STORE_FILE)) {
      const data = fs.readFileSync(PROD_STORE_FILE, 'utf8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[ProductStore] load error, using default products:', e.message);
  }
  return getDefaultProducts();
}

function persistProducts(prods) {
  try {
    fs.writeFileSync(PROD_STORE_FILE, JSON.stringify(prods, null, 2), 'utf8');
  } catch (e) {
    console.warn('[ProductStore] persist error:', e.message);
  }
}

let inMemoryProducts = loadProducts();
let mockProdCounter = inMemoryProducts.length + 10;

const Product = mongoose.models.Product || mongoose.model('Product', productSchema);

Product.mockStore = {
  async find(filter = {}) {
    inMemoryProducts = loadProducts();
    let result = [...inMemoryProducts].filter((p) => p.isActive);
    if (filter.category) {
      result = result.filter((p) => p.category.toLowerCase() === filter.category.toLowerCase());
    }
    if (filter.search) {
      const q = filter.search.toLowerCase();
      result = result.filter((p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q));
    }
    if (filter.sellerId) {
      result = result.filter((p) => String(p.sellerId) === String(filter.sellerId));
    }
    return result;
  },
  async findById(id) {
    inMemoryProducts = loadProducts();
    return inMemoryProducts.find((p) => (String(p._id) === String(id) || String(p.id) === String(id)) && p.isActive) || null;
  },
  async create(data) {
    inMemoryProducts = loadProducts();
    const prod = {
      _id: `mock_prod_${mockProdCounter++}_${Date.now()}`,
      name: data.name,
      description: data.description,
      price: Number(data.price),
      category: data.category,
      stock: Number(data.stock || 0),
      imageUrl: data.imageUrl || 'https://placehold.co/400x400/png?text=Product',
      images: data.images || [],
      sku: data.sku || `SKU-${Date.now()}`,
      sellerId: data.sellerId ? String(data.sellerId) : '',
      ratings: { average: 0, count: 0 },
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    inMemoryProducts.push(prod);
    persistProducts(inMemoryProducts);
    return prod;
  },
  async update(id, updates) {
    inMemoryProducts = loadProducts();
    const idx = inMemoryProducts.findIndex((p) => String(p._id) === String(id) || String(p.id) === String(id));
    if (idx === -1) return null;
    inMemoryProducts[idx] = { ...inMemoryProducts[idx], ...updates, updatedAt: new Date() };
    persistProducts(inMemoryProducts);
    return inMemoryProducts[idx];
  },
  async delete(id) {
    inMemoryProducts = loadProducts();
    const idx = inMemoryProducts.findIndex((p) => String(p._id) === String(id) || String(p.id) === String(id));
    if (idx === -1) return null;
    inMemoryProducts[idx].isActive = false;
    persistProducts(inMemoryProducts);
    return inMemoryProducts[idx];
  },
  async reduceStock(id, quantity) {
    inMemoryProducts = loadProducts();
    const prod = inMemoryProducts.find((p) => String(p._id) === String(id) || String(p.id) === String(id));
    if (!prod) return { success: false, message: 'Product not found' };
    if (prod.stock < quantity) return { success: false, message: `Insufficient stock for ${prod.name}. Available: ${prod.stock}` };
    prod.stock -= quantity;
    persistProducts(inMemoryProducts);
    return { success: true, product: prod };
  },
  async restoreStock(id, quantity) {
    inMemoryProducts = loadProducts();
    const prod = inMemoryProducts.find((p) => String(p._id) === String(id) || String(p.id) === String(id));
    if (prod) {
      prod.stock += quantity;
      persistProducts(inMemoryProducts);
    }
    return prod;
  },
  async distinctCategories() {
    inMemoryProducts = loadProducts();
    const cats = new Set(inMemoryProducts.filter((p) => p.isActive).map((p) => p.category));
    return Array.from(cats);
  }
};

module.exports = Product;
