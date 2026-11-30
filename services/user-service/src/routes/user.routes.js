const express = require('express');
const router = express.Router();
const userController = require('../controllers/user.controller');
const { authMiddleware, requireRole } = require('../middleware/auth');

// Public routes
router.get('/health', userController.health);
router.post('/register', userController.register);
router.post('/login', userController.login);
router.post('/forgot-password', userController.forgotPassword);
router.post('/reset-password', userController.resetPassword);

// Protected routes (Customer & Admin)
router.get('/profile', authMiddleware, userController.getProfile);
router.put('/profile', authMiddleware, userController.updateProfile);
router.get('/wallet/balance', authMiddleware, userController.getWallet);
router.post('/wallet/credit', authMiddleware, userController.creditWallet);
router.post('/wallet/debit', authMiddleware, userController.debitWallet);
router.post('/wallet/deposit', authMiddleware, userController.depositWallet);
router.post('/wallet/withdraw', authMiddleware, userController.withdrawWallet);
router.post('/wallet/spin-win', authMiddleware, userController.spinAndWin);
router.post('/voucher/apply', authMiddleware, userController.applyVoucher);

// Admin-only routes
router.get('/', authMiddleware, requireRole('admin'), userController.getAllUsers);
router.put('/:id/verify', authMiddleware, requireRole('admin'), userController.verifySeller);
router.put('/:id/block', authMiddleware, requireRole('admin'), userController.blockUser);
router.put('/:id/unblock', authMiddleware, requireRole('admin'), userController.unblockUser);

// Auth-required routes
router.get('/:id', authMiddleware, userController.getUserById);

module.exports = router;
