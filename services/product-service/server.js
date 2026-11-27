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
const productRoutes = require('./src/routes/product.routes');

const app = express();
const PORT = process.env.PORT || process.env.PORT_PRODUCT_SERVICE || 5002;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('dev'));

// Routes
app.use('/api/products', productRoutes);
app.use('/', productRoutes);
app.get('/health', (req, res) => {
  res.json({ service: 'product-service', status: 'OK', port: PORT });
});

// Error handling
app.use((err, req, res, next) => {
  console.error('[Product Service Error]:', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

connectDB();
const server = app.listen(PORT, () => {
  console.log(`[Product Service] Running on port ${PORT}`);
});

app.closeServer = () => server.close();

module.exports = app;