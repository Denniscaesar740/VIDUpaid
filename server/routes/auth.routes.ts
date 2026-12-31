import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  addUserCredits,
  getUserById,
  loginUser,
  regenerateUserApiKey,
  requestPasswordReset,
  resetPasswordWithToken,
  signupUser,
  verifySessionToken,
} from '../services/auth.service.ts';
import { createRateLimiter } from '../middleware/security.ts';

export const authRouter = Router();

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
});

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be 128 characters or fewer')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

const credentialsSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(128),
});

const signupSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name must be 100 characters or fewer')
      .regex(/^[A-Za-z\s'-]+$/, 'Full name can only contain letters, spaces, hyphens, and apostrophes'),
    email: z.string().trim().email('Please enter a valid email address'),
    password: strongPasswordSchema,
    confirmPassword: z.string().optional(),
  })
  .refine((data) => data.confirmPassword === undefined || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

function extractUserId(req: Request): string | null {
  const authHeader = req.header('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  return verifySessionToken(token);
}

authRouter.post('/signup', authLimiter, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues.map((i) => i.message).join('; '),
    });
    return;
  }

  try {
    const result = await signupUser(parsed.data.email, parsed.data.password, parsed.data.fullName);
    res.status(201).json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Signup failed';
    const isDuplicate = message.toLowerCase().includes('already exists');
    res.status(isDuplicate ? 409 : 503).json({ error: message });
  }
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues.map((i) => i.message).join('; '),
    });
    return;
  }

  try {
    const result = await loginUser(parsed.data.email, parsed.data.password);
    res.status(200).json(result);
  } catch (err) {
    const typed = err as Error & { statusCode?: number; code?: string };
    res.status(typed.statusCode || 401).json({
      error: typed.message || 'Login failed',
      code: typed.code,
    });
  }
});

authRouter.post('/forgot-password', authLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  if (!email) {
    res.status(400).json({ error: 'Email address is required' });
    return;
  }
  try {
    const result = await requestPasswordReset(email);
    res.status(200).json({
      ok: true,
      message: 'If an account exists for that email, a password reset link has been prepared.',
      ...(result.resetToken ? { resetToken: result.resetToken } : {}),
    });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, 'Reset token is required'),
  password: strongPasswordSchema,
});

authRouter.post('/reset-password', authLimiter, async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues.map((i) => i.message).join('; '),
    });
    return;
  }
  try {
    const ok = await resetPasswordWithToken(parsed.data.token, parsed.data.password);
    if (!ok) {
      res.status(400).json({ error: 'Invalid or expired reset token.' });
      return;
    }
    res.status(200).json({ ok: true, message: 'Password updated successfully. Please log in.' });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

authRouter.get('/me', async (req, res) => {
  const userId = extractUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const user = await getUserById(userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.status(200).json({ user });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

authRouter.post('/regenerate-key', async (req, res) => {
  const userId = extractUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const user = await regenerateUserApiKey(userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.status(200).json({ user });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

const addCreditsSchema = z.object({
  amount: z.number().int().positive().max(10000),
});

authRouter.post('/credits/add', async (req, res) => {
  const userId = extractUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const parsed = addCreditsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credit amount' });
    return;
  }
  try {
    const caller = await getUserById(userId);
    if (!caller) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    // Only admins or verified payment webhooks can grant credits directly
    if (caller.role !== 'admin') {
      res.status(403).json({
        error: 'Direct credit additions are disabled. Contact support or complete payment checkout to purchase credits.',
        code: 'PAYMENT_REQUIRED',
      });
      return;
    }
    const user = await addUserCredits(userId, parsed.data.amount, `Credit pack (+${parsed.data.amount})`);
    res.status(200).json({ user });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});
