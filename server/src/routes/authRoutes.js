const express = require('express');
const { rateLimit } = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const environment = require('../config/environment');
const Business = require('../models/Business');
const User = require('../models/User');
const Warehouse = require('../models/Warehouse');
const { createAuthService } = require('../services/authService');
const createAuthController = require('../controllers/authController');
const { createAuthenticate } = require('../middleware/authenticate');
const validateRequest = require('../validators/validateRequest');
const { registrationSchema, loginSchema } = require('../validators/auth');

const router = express.Router();
const authService = createAuthService({
  Business,
  User,
  Warehouse,
  bcrypt,
  jwt,
  jwtSecret: environment.JWT_SECRET,
  tokenExpiresIn: environment.JWT_EXPIRES_IN,
});
const controller = createAuthController(authService);
const authenticate = createAuthenticate({ User, Business, jwt, secret: environment.JWT_SECRET });
const authRateLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 });

router.post('/register', authRateLimit, validateRequest(registrationSchema), controller.register);
router.post('/login', authRateLimit, validateRequest(loginSchema), controller.login);
router.get('/me', authenticate, controller.me);
router.post('/logout', authenticate, controller.logout);

module.exports = router;
