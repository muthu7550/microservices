const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const authMiddleware = async (req, res, next) => {
  const gatewayUserId = req.headers['x-user-id'];
  const gatewayUserRole = req.headers['x-user-role'];
  const gatewayUserEmail = req.headers['x-user-email'];

  let userId = gatewayUserId;
  let decodedUser = null;

  if (!userId) {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ success: false, message: 'Authorization header missing' });
    }

    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Invalid Authorization format. Expected "Bearer <token>"' });
    }

    const token = match[1].trim().replace(/^["']|["']$/g, '');
    try {
      decodedUser = jwt.verify(token, process.env.JWT_SECRET || 'supersecret_ecommerce_jwt_secret_key_2026_secure');
      userId = decodedUser.id || decodedUser._id;
    } catch (error) {
      return res.status(401).json({ success: false, message: 'Token is invalid or expired', reason: error.message });
    }
  }

  // Active suspension/block verification
  if (userId) {
    try {
      const User = require('../models/User');
      if (User) {
        const found = (mongoose.connection?.readyState === 1)
          ? await User.findById(userId)
          : await User.mockStore.findById(userId);
        if (found && found.isBlocked) {
          return res.status(403).json({
            success: false,
            isBlocked: true,
            message: 'Your account has been suspended/blocked by an administrator.'
          });
        }
        if (found) {
          req.user = {
            id: found._id,
            role: found.role,
            email: found.email,
            name: found.name,
            isVerified: found.isVerified,
            isBlocked: found.isBlocked
          };
          req.headers['x-user-id'] = found._id;
          req.headers['x-user-role'] = found.role;
          req.headers['x-user-email'] = found.email;
          return next();
        }
      }
    } catch (checkErr) {
      console.warn('[User Auth Block Check Warning]:', checkErr.message);
    }
  }

  req.user = decodedUser || {
    id: gatewayUserId,
    role: gatewayUserRole || 'customer',
    email: gatewayUserEmail || ''
  };
  next();
};

const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Access denied: insufficient permissions' });
    }
    next();
  };
};

module.exports = { authMiddleware, requireRole };