const mongoose = require('mongoose');
const axios = require('axios');
const Payment = require('../models/Payment');

const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL || 'https://microservices-mu.vercel.app';
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || 'https://microservices-mu.vercel.app';

const isDbConnected = () => mongoose.connection.readyState === 1;

exports.processPayment = async (req, res) => {
  try {
    const userId = req.user?.id || req.body.userId;
    const userEmail = req.user?.email || req.body.userEmail || '';
    const { orderId, amount, paymentMethod = 'stripe', cardLast4 = '4242' } = req.body;

    if (!orderId || !amount) {
      return res.status(400).json({ success: false, message: 'orderId and amount are required' });
    }

    // Generate transaction ID & provider details based on method
    let transactionId;
    let provider = 'Stripe Payments (Free Test Mode)';
    let resolvedStatus = 'COMPLETED';
    let resolvedLast4 = cardLast4 || '4242';

    if (paymentMethod === 'cod') {
      transactionId = `COD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      provider = 'Cash on Delivery';
      resolvedStatus = 'PENDING';
      resolvedLast4 = 'COD';
    } else if (paymentMethod === 'stripe_gpay') {
      transactionId = `pi_gpay_test_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      provider = 'Google Pay via Stripe';
      resolvedLast4 = 'GPAY';
    } else if (paymentMethod === 'stripe_upi') {
      transactionId = `upi_test_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      provider = 'UPI (GPay/PhonePe) via Stripe';
      resolvedLast4 = 'UPI';
    } else {
      transactionId = `pi_stripe_test_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      provider = 'Stripe Payments (Test Mode)';
    }

    const paymentData = {
      orderId,
      userId,
      userEmail,
      amount: Number(amount),
      currency: 'INR',
      paymentMethod,
      transactionId,
      status: resolvedStatus,
      paymentDetails: {
        cardLast4: resolvedLast4,
        provider
      }
    };

    let payment;
    if (isDbConnected()) {
      payment = await Payment.create(paymentData);
    } else {
      payment = await Payment.mockStore.create(paymentData);
    }

    // Inter-service call: Update Order Service payment status to PAID
    try {
      await axios.patch(`${ORDER_SERVICE_URL}/api/orders/${orderId}/payment`, {
        status: 'CONFIRMED',
        paymentId: transactionId,
        paymentStatus: 'PAID'
      }, { timeout: 3000 });
      console.log(`[Payment Service -> Order Service] Updated order #${orderId} to PAID`);
    } catch (err) {
      console.warn(`[Payment Service -> Order Service Warning]: Failed to update order status: ${err.message}`);
    }

    // Inter-service call: Notify user of payment receipt
    try {
      await axios.post(`${NOTIFICATION_SERVICE_URL}/api/notifications`, {
        userId,
        userEmail,
        type: 'PAYMENT_SUCCESS',
        title: 'Payment Successful',
        message: `Your payment of $${amount} for order #${orderId} was processed successfully. Transaction: ${transactionId}`,
        metadata: { orderId, transactionId, amount }
      }, { timeout: 3000 });
    } catch (err) {
      console.warn(`[Payment Service -> Notification Service Warning]: ${err.message}`);
    }

    return res.status(201).json({
      success: true,
      message: 'Payment processed successfully',
      data: payment
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getPaymentByOrderId = async (req, res) => {
  try {
    const { orderId } = req.params;
    let payment;
    if (isDbConnected()) {
      payment = await Payment.findOne({ orderId });
    } else {
      payment = await Payment.mockStore.findByOrderId(orderId);
    }

    if (!payment) return res.status(404).json({ success: false, message: 'Payment record not found for this order' });
    return res.status(200).json({ success: true, data: payment });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.refundPayment = async (req, res) => {
  try {
    const { id } = req.params;
    let payment;
    if (isDbConnected()) {
      payment = await Payment.findOneAndUpdate({ transactionId: id }, { status: 'REFUNDED' }, { new: true });
    } else {
      payment = await Payment.mockStore.updateStatus(id, 'REFUNDED');
    }

    if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });

    // Notify Order Service of refund
    try {
      await axios.patch(`${ORDER_SERVICE_URL}/api/orders/${payment.orderId}/payment`, {
        status: 'CANCELLED',
        paymentStatus: 'REFUNDED'
      }, { timeout: 3000 });
    } catch (err) {
      console.warn(`[Payment Service -> Order Service Warning]: ${err.message}`);
    }

    return res.status(200).json({ success: true, message: 'Payment refunded successfully', data: payment });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.health = (req, res) => {
  res.status(200).json({
    service: 'payment-service',
    status: 'UP',
    database: isDbConnected() ? 'connected' : 'fallback-mode',
    timestamp: new Date().toISOString()
  });
};