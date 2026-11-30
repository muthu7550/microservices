const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

/**
 * Authentication Middleware for API Gateway
 * Validates JWT from Authorization: Bearer <token>
 * Injects authenticated user info into request headers for downstream microservices
 * Enforces immediate block check against database / mockStore
 */
const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({
      success: false,
      message: 'Access denied: No Authorization header provided'
    });
  }

  // Support 'Bearer <token>' case-insensitively, handle multiple spaces, and strip any surrounding quotes
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({
      success: false,
      message: 'Access denied: Invalid Authorization header format. Expected "Bearer <token>"'
    });
  }

  const token = match[1].trim().replace(/^["']|["']$/g, '');

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access denied: Token string is empty'
    });
  }

  try {
    const secret = process.env.JWT_SECRET || 'supersecret_ecommerce_jwt_secret_key_2026_secure';
    const decoded = jwt.verify(token, secret);
    const userId = decoded.id || decoded._id;

    // Verify if user is currently blocked
    if (userId) {
      try {
        const User = require('../services/user-service/models/User');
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
        }
      } catch (checkErr) {
        console.warn('[Gateway Auth Block Check Warning]:', checkErr.message);
      }
    }

    // Attach to request object
    req.user = decoded;
    
    // Forward decoded details as custom headers to downstream services
    req.headers['x-user-id'] = userId || '';
    req.headers['x-user-role'] = decoded.role || 'customer';
    req.headers['x-user-email'] = decoded.email || '';

    next();
  } catch (error) {
    console.error(`[Gateway Auth Verification Failed]: ${error.name} - ${error.message}`);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authorization token',
      reason: error.message
    });
  }
};

/**
 * Optional Authentication Middleware
 * If token is present, decode it and pass headers; if not, proceed anonymously
 */
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const secret = process.env.JWT_SECRET || 'supersecret_ecommerce_jwt_secret_key_2026_secure';
      const decoded = jwt.verify(token, secret);
      req.user = decoded;
      req.headers['x-user-id'] = decoded.id || decoded._id || '';
      req.headers['x-user-role'] = decoded.role || 'customer';
      req.headers['x-user-email'] = decoded.email || '';
    } catch (e) {
      // Ignore token errors for optional routes
    }
  }
  next();
};

/**
 * Role-based Authorization Middleware
 * Verifies that the authenticated user possesses one of the required roles
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Requires one of [${roles.join(', ')}] permissions`
      });
    }
    next();
  };
};

module.exports = {
  authenticate,
  optionalAuth,
  authorize
};