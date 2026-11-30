const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');

const generateToken = (user) => {
  return jwt.sign(
    { id: user._id || user.id, email: user.email, role: user.role, name: user.name },
    process.env.JWT_SECRET || 'supersecret_ecommerce_jwt_secret_key_2026_secure',
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
};

const isDbConnected = () => mongoose.connection.readyState === 1;

// Resilient user finder across MongoDB (ObjectId & string) and mockStore
async function findUserSafely(userId, userEmail) {
  if (!userId && !userEmail) return null;
  let user = null;
  if (isDbConnected()) {
    try {
      if (userId && mongoose.Types.ObjectId.isValid(userId)) {
        user = await User.findById(userId);
      }
      if (!user && userEmail) {
        user = await User.findOne({ email: userEmail.toLowerCase().trim() });
      }
      if (!user && userId) {
        user = await User.findOne({ $or: [{ _id: userId }, { email: String(userId).toLowerCase() }] });
      }
    } catch (e) {
      console.warn('[findUserSafely] DB notice:', e.message);
    }
  }
  if (!user && userId) {
    user = await User.mockStore.findById(userId);
  }
  if (!user && userEmail) {
    user = await User.mockStore.findOneByEmail(userEmail);
  }
  return user;
}
exports.findUserSafely = findUserSafely;

exports.register = async (req, res) => {
  try {
    const { name, email, password, role, address, phone, gstn, profileImage } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email, and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    if (isDbConnected()) {
      const existingUser = await User.findOne({ email: email.toLowerCase() });
      if (existingUser) {
        return res.status(400).json({ success: false, message: 'User already exists with this email' });
      }

      const user = await User.create({
        name,
        email,
        password,
        role: role || 'customer',
        gstn: gstn || '',
        profileImage: profileImage || '',
        address: address || {},
        phone: phone || ''
      });

      const userResponse = user.toObject();
      delete userResponse.password;

      // Broadcast new user registration for admin auto-update
      try {
        const io = req.app?.get('io');
        if (io) {
          io.emit('user_registered', { user: userResponse });
          io.emit('user_updated', { user: userResponse, userId: userResponse._id, role: userResponse.role });
        }
      } catch (e) {}

      const token = generateToken(user);
      return res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: { user: userResponse, token }
      });
    } else {
      // Fallback
      const existing = await User.mockStore.findOneByEmail(email);
      if (existing) {
        return res.status(400).json({ success: false, message: 'User already exists with this email' });
      }
      const user = await User.mockStore.create({ name, email, password, role, address, phone, gstn, profileImage });

      // Broadcast new user registration for admin auto-update
      try {
        const io = req.app?.get('io');
        if (io) {
          io.emit('user_registered', { user });
          io.emit('user_updated', { user, userId: user._id || user.id, role: user.role });
        }
      } catch (e) {}

      const token = generateToken(user);
      return res.status(201).json({
        success: true,
        message: 'User registered successfully (in-memory mode)',
        data: { user, token }
      });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    if (isDbConnected()) {
      let user = await User.findOne({ email: normalizedEmail }).select('+password');
      
      // Auto-provision default admin if logging in with default credentials and DB is empty
      if (!user && normalizedEmail === 'admin@ecommerce.test' && password === 'AdminPassword123!') {
        user = await User.create({
          name: 'Super Admin',
          email: 'admin@ecommerce.test',
          password: 'AdminPassword123!',
          role: 'admin',
          isVerified: true,
          isBlocked: false
        });
        user = await User.findOne({ email: normalizedEmail }).select('+password');
      }

      if (!user) {
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
      }

      // Automatically unblock admin if accidentally blocked
      if (user.role === 'admin' && user.isBlocked) {
        user.isBlocked = false;
        await user.save({ validateBeforeSave: false });
      }

      // Check if user is blocked
      if (user.isBlocked) {
        return res.status(403).json({ success: false, message: 'Account is blocked' });
      }

      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
      }

      const userResponse = user.toObject();
      delete userResponse.password;

      const token = generateToken(user);
      return res.status(200).json({
        success: true,
        message: 'Logged in successfully',
        data: { user: userResponse, token }
      });
    } else {
      let user = await User.mockStore.findOneByEmail(normalizedEmail, true);

      // Auto-provision default admin in mockStore if not present
      if (!user && normalizedEmail === 'admin@ecommerce.test' && password === 'AdminPassword123!') {
        await User.mockStore.create({
          name: 'Super Admin',
          email: 'admin@ecommerce.test',
          password: 'AdminPassword123!',
          role: 'admin',
          isVerified: true,
          isBlocked: false
        });
        user = await User.mockStore.findOneByEmail(normalizedEmail, true);
      }

      if (!user) {
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
      }

      // Automatically unblock admin if accidentally blocked
      if (user.role === 'admin' && user.isBlocked) {
        user = await User.mockStore.update(user._id || user.id, { isBlocked: false });
      }

      // Check if user is blocked
      if (user.isBlocked) {
        return res.status(403).json({ success: false, message: 'Account is blocked' });
      }

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
      }

      const copy = { ...user };
      delete copy.password;
      const token = generateToken(user);
      return res.status(200).json({
        success: true,
        message: 'Logged in successfully (in-memory mode)',
        data: { user: copy, token }
      });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpires = Date.now() + 30 * 60 * 1000; // 30 minutes

    if (isDbConnected()) {
      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user) {
        return res.status(404).json({ success: false, message: 'No user found with this email' });
      }

      user.resetPasswordToken = resetToken;
      user.resetPasswordExpires = resetExpires;
      await user.save({ validateBeforeSave: false });

      return res.status(200).json({
        success: true,
        message: 'Password reset token generated',
        resetToken
      });
    } else {
      const user = await User.mockStore.findOneByEmail(email);
      if (!user) {
        return res.status(404).json({ success: false, message: 'No user found with this email' });
      }

      await User.mockStore.update(user._id, {
        resetPasswordToken: resetToken,
        resetPasswordExpires: resetExpires
      });

      return res.status(200).json({
        success: true,
        message: 'Password reset token generated (in-memory mode)',
        resetToken
      });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) {
      return res.status(400).json({ success: false, message: 'Token and new password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    if (isDbConnected()) {
      const user = await User.findOne({
        resetPasswordToken: token,
        resetPasswordExpires: { $gt: Date.now() }
      }).select('+password');

      if (!user) {
        return res.status(400).json({ success: false, message: 'Invalid or expired reset token' });
      }

      user.password = newPassword;
      user.resetPasswordToken = undefined;
      user.resetPasswordExpires = undefined;
      await user.save();

      return res.status(200).json({
        success: true,
        message: 'Password reset successfully'
      });
    } else {
      const user = await User.mockStore.findOneByResetToken(token);
      if (!user) {
        return res.status(400).json({ success: false, message: 'Invalid or expired reset token' });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(newPassword, salt);
      await User.mockStore.updatePassword(user._id, hashedPassword);

      return res.status(200).json({
        success: true,
        message: 'Password reset successfully (in-memory mode)'
      });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getProfile = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    const userEmail = req.user?.email;
    const user = await findUserSafely(userId, userEmail);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    return res.status(200).json({ success: true, data: user });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const { name, address, phone, profileImage } = req.body;

    if (isDbConnected()) {
      const updated = await User.findByIdAndUpdate(
        userId,
        {
          $set: {
            ...(name && { name }),
            ...(address && { address }),
            ...(phone && { phone }),
            ...(profileImage !== undefined && { profileImage })
          }
        },
        { new: true, runValidators: true }
      );
      return res.status(200).json({ success: true, message: 'Profile updated', data: updated });
    } else {
      const updates = {};
      if (name) updates.name = name;
      if (address) updates.address = address;
      if (phone) updates.phone = phone;
      if (profileImage !== undefined) updates.profileImage = profileImage;
      const updated = await User.mockStore.update(userId, updates);
      return res.status(200).json({ success: true, message: 'Profile updated', data: updated });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getUserById = async (req, res) => {
  try {
    const { id } = req.params;
    if (isDbConnected()) {
      const user = await User.findById(id);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      return res.status(200).json({ success: true, data: user });
    } else {
      const user = await User.mockStore.findById(id);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      return res.status(200).json({ success: true, data: user });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getAllUsers = async (req, res) => {
  try {
    if (isDbConnected()) {
      const users = await User.find();
      return res.status(200).json({ success: true, count: users.length, data: users });
    } else {
      const users = await User.mockStore.find();
      return res.status(200).json({ success: true, count: users.length, data: users });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.verifySeller = async (req, res) => {
  try {
    const { id } = req.params;
    const { status = 'approved', reason = '', checklist = {} } = req.body;
    const isApproved = status === 'approved';

    let updated;
    if (isDbConnected()) {
      const user = await User.findById(id);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      if (user.role !== 'seller') {
        return res.status(400).json({ success: false, message: 'User is not a seller' });
      }

      user.isVerified = isApproved;
      user.verificationStatus = isApproved ? 'verified' : 'rejected';
      if (!isApproved) {
        user.rejectionReason = reason || 'Documents did not satisfy verification criteria';
      }
      await user.save({ validateBeforeSave: false });
      updated = user;
    } else {
      const user = await User.mockStore.findById(id);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      if (user.role !== 'seller') {
        return res.status(400).json({ success: false, message: 'User is not a seller' });
      }

      updated = await User.mockStore.update(id, {
        isVerified: isApproved,
        verificationStatus: isApproved ? 'verified' : 'rejected',
        rejectionReason: !isApproved ? (reason || 'Verification rejected by administrator') : ''
      });
    }

    // Broadcast instant socket update across all open frontends and tabs
    try {
      const io = req.app?.get('io');
      if (io) {
        io.emit('user_verified', {
          userId: id,
          isVerified: isApproved,
          status: isApproved ? 'verified' : 'rejected',
          reason: reason || ''
        });
        io.emit('user_updated', {
          userId: id,
          isVerified: isApproved,
          status: isApproved ? 'verified' : 'rejected'
        });
      }
    } catch (e) {
      console.warn('[verifySeller] socket notice:', e.message);
    }

    const actionMsg = isApproved
      ? 'Seller account successfully activated and verified'
      : 'Seller verification rejected';

    return res.status(200).json({
      success: true,
      message: actionMsg,
      data: updated
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.blockUser = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user?.id || req.user?._id;

    // Prevent blocking an administrator account or self-blocking
    let target = await findUserSafely(id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });

    if (target.role === 'admin' || target.email === 'admin@ecommerce.test' || (currentUserId && String(id) === String(currentUserId))) {
      return res.status(400).json({ success: false, message: 'Cannot block an administrator account or yourself' });
    }

    let user;
    if (isDbConnected()) {
      user = await User.findByIdAndUpdate(id, { isBlocked: true }, { new: true });
    } else {
      user = await User.mockStore.update(id, { isBlocked: true });
    }

    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    // Instantly notify and logout the blocked user over real-time WebSockets
    try {
      const io = req.app?.get('io');
      if (io) {
        io.emit('user_blocked', {
          userId: id,
          message: 'Your account has been suspended/blocked by an administrator.'
        });
        io.emit('user_updated', { userId: id, isBlocked: true });
      }
    } catch (e) {
      console.warn('[blockUser] socket notice:', e.message);
    }

    return res.status(200).json({ success: true, message: 'User blocked successfully', data: user });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.unblockUser = async (req, res) => {
  try {
    const { id } = req.params;

    let user;
    if (isDbConnected()) {
      user = await User.findByIdAndUpdate(id, { isBlocked: false }, { new: true });
    } else {
      user = await User.mockStore.update(id, { isBlocked: false });
    }

    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    try {
      const io = req.app?.get('io');
      if (io) {
        io.emit('user_unblocked', { userId: id });
      }
    } catch (e) {
      console.warn('[unblockUser] socket notice:', e.message);
    }

    return res.status(200).json({ success: true, message: 'User unblocked successfully', data: user });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.health = (req, res) => {
  res.status(200).json({
    service: 'user-service',
    status: 'UP',
    database: isDbConnected() ? 'connected' : 'fallback-mode',
    timestamp: new Date().toISOString()
  });
};

exports.getWallet = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    const userEmail = req.user?.email || req.headers['x-user-email'];
    if (!userId && !userEmail) return res.status(401).json({ success: false, message: 'Authentication required' });

    const user = await findUserSafely(userId, userEmail);

    const defaultVouchers = [
      {
        code: 'SUPPORT200',
        discount: 200,
        title: 'Customer Goodwill Credit',
        description: 'Flat ₹200 off on any order.'
      },
      {
        code: 'WELCOME100',
        discount: 100,
        title: 'Welcome Shopping Bonus',
        description: 'Flat ₹100 off on cart checkout.'
      }
    ];

    const walletBalance = user?.walletBalance || 0;
    const userVouchers = (user?.vouchers && user.vouchers.length > 0) ? user.vouchers : defaultVouchers;
    const walletTransactions = user?.walletTransactions || [];

    return res.status(200).json({
      success: true,
      data: {
        walletBalance,
        vouchers: userVouchers,
        walletTransactions
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.creditWallet = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    const { amount, reason, voucherCode } = req.body;
    const creditAmount = Number(amount) || 0;

    if (creditAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid credit amount' });
    }

    let updatedBalance = 0;
    if (isDbConnected()) {
      const user = await User.findById(userId);
      if (user) {
        user.walletBalance = (user.walletBalance || 0) + creditAmount;
        if (voucherCode) {
          user.vouchers = user.vouchers || [];
          user.vouchers.push({
            code: voucherCode,
            discount: creditAmount,
            title: reason || 'Refund / Credit Voucher',
            description: reason || 'Credited to account'
          });
        }
        await user.save();
        updatedBalance = user.walletBalance;
      }
    } else {
      const user = await User.mockStore.findById(userId);
      const newBal = ((user?.walletBalance) || 0) + creditAmount;
      const newVouchers = [...(user?.vouchers || [])];
      if (voucherCode) {
        newVouchers.push({
          code: voucherCode,
          discount: creditAmount,
          title: reason || 'Refund / Credit Voucher'
        });
      }
      await User.mockStore.update(userId, { walletBalance: newBal, vouchers: newVouchers });
      updatedBalance = newBal;
    }

    return res.status(200).json({
      success: true,
      message: `Credited ₹${creditAmount} to user wallet successfully`,
      data: { walletBalance: updatedBalance }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.debitWallet = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    const { amount, orderId } = req.body;
    const debitAmount = Number(amount) || 0;

    if (debitAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid debit amount' });
    }

    let currentBalance = 0;
    if (isDbConnected()) {
      const user = await User.findById(userId);
      if (!user || (user.walletBalance || 0) < debitAmount) {
        return res.status(400).json({ success: false, message: 'Insufficient wallet balance' });
      }
      user.walletBalance -= debitAmount;
      await user.save();
      currentBalance = user.walletBalance;
    } else {
      const user = await User.mockStore.findById(userId);
      if (!user || (user.walletBalance || 0) < debitAmount) {
        return res.status(400).json({ success: false, message: 'Insufficient wallet balance' });
      }
      currentBalance = (user.walletBalance || 0) - debitAmount;
      await User.mockStore.update(userId, { walletBalance: currentBalance });
    }

    return res.status(200).json({
      success: true,
      message: `Debited ₹${debitAmount} for order #${orderId}`,
      data: { walletBalance: currentBalance }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.applyVoucher = async (req, res) => {
  try {
    const { code, cartTotal = 0 } = req.body;
    const cleanCode = (code || '').trim().toUpperCase();

    if (!cleanCode) {
      return res.status(400).json({ success: false, message: 'Voucher code is required' });
    }

    let discount = 0;
    let title = '';

    if (cleanCode === 'SUPPORT200') {
      discount = 200;
      title = 'Customer Goodwill Credit (₹200 Off)';
    } else if (cleanCode === 'WELCOME100') {
      discount = 100;
      title = 'Welcome Bonus (₹100 Off)';
    } else if (cleanCode.startsWith('REFUND-')) {
      discount = Math.min(Math.max(Number(cartTotal) * 0.5, 300), 1000);
      title = `Delivered Product Refund Credit (₹${discount.toFixed(0)} Off)`;
    } else {
      const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
      let user;
      if (userId) {
        user = isDbConnected() ? await User.findById(userId) : await User.mockStore.findById(userId);
      }
      const matched = user?.vouchers?.find(v => v.code.toUpperCase() === cleanCode && !v.isUsed);
      if (matched) {
        discount = matched.discount;
        title = matched.title || `Voucher ${cleanCode}`;
      } else {
        return res.status(400).json({ success: false, message: 'Invalid or expired voucher code' });
      }
    }

    return res.status(200).json({
      success: true,
      message: `Voucher "${cleanCode}" applied successfully!`,
      data: {
        code: cleanCode,
        discount: Number(discount),
        title
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.depositWallet = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    const userEmail = req.user?.email || req.headers['x-user-email'];
    const { amount, method, senderInfo, senderUpiId, senderAccount, senderIfsc, transactionRef } = req.body;
    const depAmount = Number(amount) || 0;
    if (depAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid deposit amount' });
    }

    const txItem = {
      type: 'DEPOSIT',
      amount: depAmount,
      method: method || 'Instant Free UPI / QR Simulation',
      description: senderInfo ? `Wallet Deposit via ${senderInfo} to muthu3861406-5@oksbi` : `Wallet Deposit to muthu3861406-5@oksbi`,
      senderUpiId: senderUpiId || '',
      senderAccount: senderAccount || '',
      senderIfsc: senderIfsc || '',
      beneficiaryUpi: 'muthu3861406-5@oksbi',
      referenceId: transactionRef || `DEP-${Date.now().toString().slice(-6)}`,
      createdAt: new Date()
    };

    let user = await findUserSafely(userId, userEmail);
    if (!user) {
      // Auto-provision user in serverless mode if verified by token
      if (req.user && (userId || userEmail)) {
        user = await User.mockStore.create({
          _id: userId,
          name: req.user.name || 'ShopZone User',
          email: userEmail || req.user.email || `user_${Date.now()}@ecommerce.test`,
          password: 'AutoGeneratedPassword123!',
          role: req.user.role || 'customer',
          isVerified: true
        });
      }
    }
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    let finalBal = (user.walletBalance || 0) + depAmount;
    if (user.save && typeof user.save === 'function') {
      user.walletBalance = finalBal;
      user.walletTransactions = user.walletTransactions || [];
      user.walletTransactions.unshift(txItem);
      await user.save({ validateBeforeSave: false });
    } else {
      const txs = [txItem, ...(user.walletTransactions || [])];
      user = await User.mockStore.update(user._id || userId, { walletBalance: finalBal, walletTransactions: txs });
    }

    try {
      const io = req.app?.get('io');
      if (io) {
        io.emit('wallet_updated', { userId: user._id || userId, walletBalance: finalBal, transaction: txItem });
        io.emit('user_updated', { userId: user._id || userId, walletBalance: finalBal });
      }
    } catch (e) {}

    return res.status(200).json({
      success: true,
      message: `₹${depAmount} successfully deposited to your ShopZone Wallet!`,
      walletBalance: finalBal,
      transaction: txItem
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.withdrawWallet = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    const userEmail = req.user?.email || req.headers['x-user-email'];
    const { amount, payoutMethod = 'upi', upiId = '', accountNo = '', ifsc = '' } = req.body;
    const withAmount = Number(amount) || 0;
    if (withAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid withdrawal amount' });
    }

    let user = await findUserSafely(userId, userEmail);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    if ((user.walletBalance || 0) < withAmount) {
      return res.status(400).json({ success: false, message: 'Insufficient wallet balance for withdrawal' });
    }

    const dest = payoutMethod === 'upi' ? `UPI: ${upiId || 'test@upi'}` : `Bank Acc: ${accountNo ? accountNo.slice(-4) : 'XXXX'} (${ifsc || 'IFSC'})`;
    const txItem = {
      type: 'WITHDRAWAL',
      amount: withAmount,
      method: payoutMethod === 'upi' ? 'Instant UPI Transfer' : 'IMPS / NEFT Bank Payout',
      description: `Withdrawal payout to ${dest}`,
      referenceId: `WTH-${Date.now().toString().slice(-6)}`,
      createdAt: new Date()
    };

    let finalBal = (user.walletBalance || 0) - withAmount;
    if (user.save && typeof user.save === 'function') {
      user.walletBalance = finalBal;
      user.walletTransactions = user.walletTransactions || [];
      user.walletTransactions.unshift(txItem);
      await user.save({ validateBeforeSave: false });
    } else {
      const txs = [txItem, ...(user.walletTransactions || [])];
      user = await User.mockStore.update(user._id || userId, { walletBalance: finalBal, walletTransactions: txs });
    }

    try {
      const io = req.app?.get('io');
      if (io) {
        io.emit('wallet_updated', { userId: user._id || userId, walletBalance: finalBal, transaction: txItem });
        io.emit('user_updated', { userId: user._id || userId, walletBalance: finalBal });
      }
    } catch (e) {}

    return res.status(200).json({
      success: true,
      message: `₹${withAmount} payout to ${dest} processed successfully!`,
      walletBalance: finalBal,
      transaction: txItem
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.spinAndWin = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id || req.headers['x-user-id'];
    const userEmail = req.user?.email || req.headers['x-user-email'];
    const { prizeType = 'CASH', amount = 25, voucherCode = '', title = '' } = req.body;
    const today = new Date().toISOString().slice(0, 10);

    let user = await findUserSafely(userId, userEmail);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    let currentSpinCount = 0;
    if (user.dailySpins && user.dailySpins.date === today) {
      currentSpinCount = Number(user.dailySpins.count) || 0;
    }
    if (currentSpinCount >= 2) {
      return res.status(400).json({
        success: false,
        message: 'You have used all 2 daily spins for today! Please check back tomorrow.',
        remainingSpins: 0
      });
    }

    const newSpinCount = currentSpinCount + 1;
    const remainingSpins = 2 - newSpinCount;
    let addedBal = 0;
    let txItem = null;

    if (prizeType === 'CASH') {
      addedBal = Number(amount) || 0;
      txItem = {
        type: 'SPIN_WIN',
        amount: addedBal,
        method: 'Daily Spin & Win Prize',
        description: `Won ₹${addedBal} in Daily Spin & Win Game!`,
        referenceId: `SPIN-${Date.now().toString().slice(-6)}`,
        createdAt: new Date()
      };
    }

    const updatedDailySpins = { date: today, count: newSpinCount };
    const newBal = (user.walletBalance || 0) + addedBal;
    const newVouchers = [...(user.vouchers || [])];
    if (voucherCode) {
      newVouchers.push({
        code: voucherCode,
        discount: Number(amount) || 50,
        title: title || 'Spin & Win Reward Voucher',
        description: `Won in Daily Spin & Win!`,
        isUsed: false,
        createdAt: new Date()
      });
    }

    if (user.save && typeof user.save === 'function') {
      user.walletBalance = newBal;
      user.dailySpins = updatedDailySpins;
      user.vouchers = newVouchers;
      if (txItem) {
        user.walletTransactions = user.walletTransactions || [];
        user.walletTransactions.unshift(txItem);
      }
      await user.save({ validateBeforeSave: false });
    } else {
      const txs = txItem ? [txItem, ...(user.walletTransactions || [])] : (user.walletTransactions || []);
      user = await User.mockStore.update(user._id || userId, {
        walletBalance: newBal,
        dailySpins: updatedDailySpins,
        vouchers: newVouchers,
        walletTransactions: txs
      });
    }

    try {
      const io = req.app?.get('io');
      if (io) {
        io.emit('wallet_updated', { userId: user._id || userId, walletBalance: newBal, vouchers: newVouchers });
        io.emit('user_updated', { userId: user._id || userId, walletBalance: newBal });
      }
    } catch (e) {}

    return res.status(200).json({
      success: true,
      message: prizeType === 'CASH'
        ? `🎉 Woohoo! ₹${addedBal} has been added directly to your ShopZone Wallet!`
        : `🎉 You won Voucher [${voucherCode}]! Added to your account vouchers.`,
      walletBalance: newBal,
      remainingSpins,
      vouchers: newVouchers
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
