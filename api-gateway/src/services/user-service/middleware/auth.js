const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
  // Check headers passed by API Gateway first
  const gatewayUserId = req.headers['x-user-id'];
  const gatewayUserRole = req.headers['x-user-role'];
  const gatewayUserEmail = req.headers['x-user-email'];

  if (gatewayUserId) {
    req.user = {
      id: gatewayUserId,
      role: gatewayUserRole || 'customer',
      email: gatewayUserEmail || ''
    };
    return next();
  }

  // Fallback to direct Bearer token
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
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecret_ecommerce_jwt_secret_key_2026_secure');
    req.user = decoded;
    if (decoded.id || decoded._id) {
      req.headers['x-user-id'] = decoded.id || decoded._id;
      req.headers['x-user-role'] = decoded.role || 'customer';
      req.headers['x-user-email'] = decoded.email || '';
    }
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Token is invalid or expired', reason: error.message });
  }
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