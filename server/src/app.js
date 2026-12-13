const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const environment = require('./config/environment');
const authRoutes = require('./routes/authRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const productRoutes = require('./routes/productRoutes');
const supplierRoutes = require('./routes/supplierRoutes');

const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: environment.CLIENT_ORIGIN }));
app.use(morgan('combined'));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Allow a conservative 100 requests per IP every 15 minutes for API routes.
app.use('/api/v1', rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }));
app.locals.jwtExpiresIn = environment.JWT_EXPIRES_IN;
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/suppliers', supplierRoutes);

app.get('/api/v1/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'invtrack-api',
    timestamp: new Date().toISOString(),
  });
});

app.use((req, res, next) => {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.status = 404;
  next(error);
});

app.use((error, req, res, next) => {
  const status = [error.status, error.statusCode].find((candidate) => (
    Number.isInteger(candidate) && candidate >= 400 && candidate < 600
  )) || 500;
  if (status >= 500) {
    console.error(error);
  }
  const message = status >= 500 && environment.NODE_ENV === 'production'
    ? 'Internal server error'
    : error.message || 'Internal server error';
  res.status(status).json({
    error: message,
    ...(status < 500 && error.details ? { details: error.details } : {}),
  });
});

module.exports = app;
