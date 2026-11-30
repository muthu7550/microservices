const express = require('express');
const router = express.Router();
const productController = require('../controllers/product.controller');
const { authMiddleware, requireRole } = require('../middleware/auth');

// Public catalog routes
router.get('/health', productController.health);
router.get('/categories', productController.getCategories);
router.get('/', productController.getProducts);

// Seller's own products (must be before /:id to avoid route conflict)
router.get('/seller/my', authMiddleware, requireRole('admin', 'seller'), productController.getSellerProducts);

// Public product detail
router.get('/:id', productController.getProductById);

// Inter-service stock endpoints (can be called by Order Service)
router.post('/:id/reduce-stock', productController.reduceStock);
router.post('/:id/restore-stock', productController.restoreStock);

// Admin & Seller product management
router.post('/', authMiddleware, requireRole('admin', 'seller'), productController.createProduct);
router.put('/:id', authMiddleware, requireRole('admin', 'seller'), productController.updateProduct);
router.delete('/:id', authMiddleware, requireRole('admin', 'seller'), productController.deleteProduct);

module.exports = router;
