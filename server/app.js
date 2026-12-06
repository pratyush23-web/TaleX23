const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config/env');
const { sanitizeInput } = require('./middleware/validateMiddleware');
const { apiLimiter } = require('./middleware/rateLimitMiddleware');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');
const { sendSuccess } = require('./utils/apiResponse');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const skillRoutes = require('./routes/skillRoutes');
const matchRoutes = require('./routes/matchRoutes');
const connectionRoutes = require('./routes/connectionRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const messageRoutes = require('./routes/messageRoutes');
const sessionRoutes = require('./routes/sessionRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const uploadRoutes = require('./routes/uploadRoutes');

const app = express();

// Trust reverse proxy headers when deployed on Render / Railway
app.set('trust proxy', 1);

// Security headers
app.use(helmet());

// CORS configuration allowing the TaleX frontend origin
const allowedOrigins = config.clientUrl
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Body parsers with sensible payload limits
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Block NoSQL operator injection in request payloads
app.use(sanitizeInput);

// Rate limiting across /api routes
app.use('/api', apiLimiter);

// Root & Health Check endpoints
app.get('/', (_req, res) => {
  return sendSuccess(res, 200, 'Welcome to the TaleX API', {
    service: 'TaleX Backend',
    version: '1.0.0',
  });
});

app.get('/api/health', (_req, res) => {
  return sendSuccess(res, 200, 'TaleX server is healthy', {
    status: 'ok',
    environment: config.nodeEnv,
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/skills', skillRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/connections', connectionRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/upload', uploadRoutes);

// 404 & centralized error handlers
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
