require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const pasteRoutes = require('./routes/paste');
const authRoutes = require('./routes/auth');
const startCleanupJob = require('./middleware/cleanup');
const { connectDB } = require('./models/database');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiter for guest users (5 attempts per 2 minutes)
const guestAuthLimiter = rateLimit({
  windowMs: 2 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again after 2 minutes.' },
  skip: () => process.env.DISABLE_RATE_LIMIT === 'true',
});

// Rate limiter for authenticated users (20 attempts per 3 minutes)
const authedAuthLimiter = rateLimit({
  windowMs: 3 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again after 3 minutes.' },
  skip: () => process.env.DISABLE_RATE_LIMIT === 'true',
});

// Apply appropriate rate limit based on authentication status
const smartAuthLimiter = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authedAuthLimiter(req, res, next);
  }
  return guestAuthLimiter(req, res, next);
};

app.use('/api/auth', smartAuthLimiter, authRoutes);
app.use('/api/paste', pasteRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Return 404 for undefined routes
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found.' });
});

// Global error handler for parsing and validation errors
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request body.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large. Maximum payload size is 10 MB.' });
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// Start server after database connection
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`LinkVault backend running on http://localhost:${PORT}`);
    startCleanupJob();
  });
});
