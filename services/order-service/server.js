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
const orderRoutes = require('./src/routes/order.routes');

const app = express();
const PORT = process.env.PORT || process.env.PORT_ORDER_SERVICE || 5003;

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Routes
app.use('/api/orders', orderRoutes);
app.use('/', orderRoutes);
app.get('/health', (req, res) => {
  res.json({ service: 'order-service', status: 'OK', port: PORT });
});

// Error handling
app.use((err, req, res, next) => {
  console.error('[Order Service Error]:', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

connectDB();
const server = app.listen(PORT, () => {
  console.log(`[Order Service] Running on port ${PORT}`);
});

app.closeServer = () => server.close();

module.exports = app;