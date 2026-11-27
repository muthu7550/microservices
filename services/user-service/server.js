const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config();

const connectDB = require('./src/config/db');
const userRoutes = require('./src/routes/user.routes');

const app = express();
const PORT = process.env.PORT || process.env.PORT_USER_SERVICE || 5001;

// Middlewares
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('dev'));

// Routes
app.use('/api/users', userRoutes);
app.use('/api/auth', userRoutes);
app.use('/', userRoutes);
app.get('/health', (req, res) => {
  res.json({ service: 'user-service', status: 'OK', port: PORT });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[User Service Error]:', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

// Connect to DB in background & seed admin
connectDB().then(async (connected) => {
  if (connected) {
    try {
      const User = require('./src/models/User');
      const existing = await User.findOne({ email: 'admin@ecommerce.test' });
      if (!existing) {
        await User.create({
          name: 'Super Admin',
          email: 'admin@ecommerce.test',
          password: 'AdminPassword123!',
          role: 'admin',
          isVerified: true
        });
        console.log('[User Service] Default admin created: admin@ecommerce.test / AdminPassword123!');
      }
    } catch (e) {
      console.warn('[User Service] Admin seed check notice:', e.message);
    }
  }
});
const server = app.listen(PORT, () => {
  console.log(`[User Service] Running on port ${PORT}`);
});

app.closeServer = () => server.close();

module.exports = app;