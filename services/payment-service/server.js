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
const paymentRoutes = require('./src/routes/payment.routes');

const app = express();
const PORT = process.env.PORT || process.env.PORT_PAYMENT_SERVICE || 5004;

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Routes
app.use('/api/payments', paymentRoutes);
app.use('/', paymentRoutes);
app.get('/health', (req, res) => {
  res.json({ service: 'payment-service', status: 'OK', port: PORT });
});

// Error handling
app.use((err, req, res, next) => {
  console.error('[Payment Service Error]:', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

connectDB();
const server = app.listen(PORT, () => {
  console.log(`[Payment Service] Running on port ${PORT}`);
});

app.closeServer = () => server.close();

module.exports = app;