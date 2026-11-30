const express = require('express');
const router = express.Router();
const reviewController = require('../controllers/review.controller');
const { authMiddleware } = require('../../user-service/middleware/auth');

router.post('/', authMiddleware, reviewController.createOrUpdateReview);
router.get('/order/:orderId', authMiddleware, reviewController.getReviewByOrder);
router.get('/product/:productId', reviewController.getProductReviews);

module.exports = router;
