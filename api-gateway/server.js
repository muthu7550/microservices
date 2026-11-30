const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables from services/.env or local
dotenv.config({ path: path.resolve(__dirname, '../services/.env') });
dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config();

const userRoutes = require('./src/routes/user.routes');
const productRoutes = require('./src/routes/product.routes');
const orderRoutes = require('./src/routes/order.routes');
const paymentRoutes = require('./src/routes/payment.routes');
const notificationRoutes = require('./src/routes/notification.routes');
const supportRoutes = require('./src/services/support-service/routes/support.routes');
const reviewRoutes = require('./src/services/support-service/routes/review.routes');

const app = express();
const PORT = process.env.PORT || process.env.PORT_GATEWAY || 5000;

// Security & Parsing Middlewares
const allowedOrigins = [
  'https://micro-frontend-red.vercel.app',
  'https://microservices-mu.vercel.app'
];
app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
      callback(null, true);
    } else {
      callback(null, true); // Permissive fallback to prevent breaking any client
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('combined'));

// Rate Limiting (2000 requests per 15 minutes to support real-time chat polling)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2000,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again after 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api/', limiter);

// Service Routes Proxy Mapping
app.use('/api/users', userRoutes);
app.use('/api/auth', userRoutes); // Alias for authentication
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/reviews', reviewRoutes);

// Gateway Health & Overview Endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    service: 'api-gateway',
    status: 'UP',
    timestamp: new Date().toISOString(),
    routes: {
      users: '/api/users',
      products: '/api/products',
      orders: '/api/orders',
      payments: '/api/payments',
      notifications: '/api/notifications'
    }
  });
});

// Interactive API Gateway Dashboard & Guide for root GET /
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>E-Commerce Microservices API Gateway</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 40px; }
        .container { max-width: 900px; margin: 0 auto; background: #1e293b; padding: 32px; border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
        h1 { color: #38bdf8; margin-top: 0; }
        .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; font-weight: bold; font-size: 12px; }
        .badge-up { background: #059669; color: #fff; }
        .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-top: 24px; }
        .card { background: #334155; padding: 18px; border-radius: 8px; border-left: 4px solid #38bdf8; }
        .card h3 { margin: 0 0 8px 0; color: #e2e8f0; font-size: 16px; }
        .card p { margin: 0; font-size: 13px; color: #94a3b8; }
        code { background: #0f172a; padding: 2px 6px; border-radius: 4px; color: #f472b6; font-family: monospace; font-size: 13px; }
        ul { padding-left: 20px; color: #cbd5e1; }
        li { margin-bottom: 6px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <h1>E-Commerce Microservices Gateway</h1>
          <span class="badge badge-up">ONLINE :${PORT}</span>
        </div>
        <p style="color: #94a3b8;">Central proxy gateway routing traffic with unified authentication, rate limiting, and observability.</p>
        
        <div class="grid">
          <div class="card">
            <h3>User & Auth Service</h3>
            <p><code>POST /api/auth/register</code></p>
            <p><code>POST /api/auth/login</code></p>
            <p><code>GET  /api/users/profile</code></p>
          </div>
          <div class="card">
            <h3>Product Catalog</h3>
            <p><code>GET  /api/products</code></p>
            <p><code>GET  /api/products/:id</code></p>
            <p><code>POST /api/products</code> (Admin)</p>
          </div>
          <div class="card">
            <h3>Cart & Orders</h3>
            <p><code>GET  /api/orders/cart</code></p>
            <p><code>POST /api/orders/cart</code></p>
            <p><code>POST /api/orders</code> (Checkout)</p>
          </div>
          <div class="card">
            <h3>Payment Service</h3>
            <p><code>POST /api/payments/process</code></p>
            <p><code>GET  /api/payments/order/:id</code></p>
          </div>
          <div class="card">
            <h3>Notification Service</h3>
            <p><code>GET  /api/notifications/my</code></p>
            <p><code>PUT  /api/notifications/:id/read</code></p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `);
});

// Central Error Handler
app.use((err, req, res, next) => {
  console.error('[API Gateway Error]:', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Gateway Error'
  });
});

// Connect to MongoDB Atlas in background & seed admin
try {
  const userDb = require('./src/services/user-service/config/db');
  userDb().then(async (connected) => {
    if (connected) {
      try {
        const User = require('./src/services/user-service/models/User');
        const existing = await User.findOne({ email: 'admin@ecommerce.test' });
        if (!existing) {
          await User.create({
            name: 'Super Admin',
            email: 'admin@ecommerce.test',
            password: 'AdminPassword123!',
            role: 'admin',
            isVerified: true
          });
          console.log('[API Gateway] Default admin verified/seeded.');
        }

        const existingAgent = await User.findOne({ email: 'agent@ecommerce.test' });
        if (!existingAgent) {
          await User.create({
            name: 'Customer Support Agent',
            email: 'agent@ecommerce.test',
            password: 'AgentPassword123!',
            role: 'agent',
            isVerified: true
          });
          console.log('[API Gateway] Default support agent seeded: agent@ecommerce.test / AgentPassword123!');
        }
      } catch (e) {
        console.warn('[API Gateway] Admin check notice:', e.message);
      }
    }
  });
} catch (e) {
  console.warn('[API Gateway] Background DB connection notice:', e.message);
}

const http = require('http');
const { Server } = require('socket.io');

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  transports: ['websocket', 'polling']
});

app.set('io', io);

io.on('connection', (socket) => {
  socket.on('join_ticket', (ticketId) => {
    if (ticketId) {
      socket.join(ticketId);
    }
  });

  socket.on('join_agent', () => {
    socket.join('agent_room');
  });

  socket.on('ticket_message', (payload) => {
    if (payload?.ticketId) {
      io.to(payload.ticketId).emit('ticket_message', payload);
      io.to('agent_room').emit('ticket_message', payload);
    }
  });
});

server.listen(PORT, () => {
  console.log(`[API Gateway] Running with Socket.io and listening on port ${PORT}`);
  console.log(`[API Gateway] Routing to User (:5001), Product (:5002), Order (:5003), Payment (:5004), Notification (:5005)`);
});

app.closeServer = () => server.close();

module.exports = app;