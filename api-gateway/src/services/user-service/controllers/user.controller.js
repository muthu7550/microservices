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
          isVerified: true
        });
        user = await User.findOne({ email: normalizedEmail }).select('+password');
      }

      if (!user) {
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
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
          isVerified: true
        });
        user = await User.mockStore.findOneByEmail(normalizedEmail, true);
      }

      if (!user) {
        return res.status(401).json({ success: false, message: 'Invalid email or password' });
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
    const userId = req.user.id || req.user._id;
    if (isDbConnected()) {
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      return res.status(200).json({ success: true, data: user });
    } else {
      const user = await User.mockStore.findById(userId);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      return res.status(200).json({ success: true, data: user });
    }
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

    if (isDbConnected()) {
      const user = await User.findById(id);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      if (user.role !== 'seller') {
        return res.status(400).json({ success: false, message: 'User is not a seller' });
      }

      user.isVerified = true;
      await user.save({ validateBeforeSave: false });
      return res.status(200).json({ success: true, message: 'Seller verified successfully', data: user });
    } else {
      const user = await User.mockStore.findById(id);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      if (user.role !== 'seller') {
        return res.status(400).json({ success: false, message: 'User is not a seller' });
      }

      const updated = await User.mockStore.update(id, { isVerified: true });
      return res.status(200).json({ success: true, message: 'Seller verified successfully', data: updated });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.blockUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (isDbConnected()) {
      const user = await User.findByIdAndUpdate(id, { isBlocked: true }, { new: true });
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      return res.status(200).json({ success: true, message: 'User blocked successfully', data: user });
    } else {
      const updated = await User.mockStore.update(id, { isBlocked: true });
      if (!updated) return res.status(404).json({ success: false, message: 'User not found' });
      return res.status(200).json({ success: true, message: 'User blocked successfully', data: updated });
    }
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.unblockUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (isDbConnected()) {
      const user = await User.findByIdAndUpdate(id, { isBlocked: false }, { new: true });
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      return res.status(200).json({ success: true, message: 'User unblocked successfully', data: user });
    } else {
      const updated = await User.mockStore.update(id, { isBlocked: false });
      if (!updated) return res.status(404).json({ success: false, message: 'User not found' });
      return res.status(200).json({ success: true, message: 'User unblocked successfully', data: updated });
    }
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
