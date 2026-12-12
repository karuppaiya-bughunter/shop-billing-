import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  changePassword,
  getMe,
  login,
  logout,
  updatePreferences,
} from '../controllers/authController';
import { env } from '../config/env';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  changePasswordSchema,
  loginSchema,
  updatePreferencesSchema,
} from '../validators/authValidators';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 500 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    message: 'Too many login attempts. Please try again later.',
  },
});

router.post('/login', loginLimiter, validateBody(loginSchema), login);
router.post('/logout', logout);
router.get('/me', requireAuth, getMe);
router.patch('/preferences', requireAuth, validateBody(updatePreferencesSchema), updatePreferences);
router.post('/change-password', requireAuth, validateBody(changePasswordSchema), changePassword);

export default router;
