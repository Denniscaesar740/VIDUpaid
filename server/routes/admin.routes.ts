import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  addUserCredits,
  deductUserCredits,
  getAdminStats,
  getUserById,
  listAllUsersForAdmin,
  verifySessionToken,
} from '../services/auth.service.ts';

export const adminRouter = Router();

async function requireAdmin(req: Request) {
  const authHeader = req.header('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const userId = verifySessionToken(token);
  if (!userId) return null;
  const user = await getUserById(userId);
  if (!user || user.role !== 'admin') return null;
  return user;
}

adminRouter.get('/stats', async (req, res) => {
  try {
    const admin = await requireAdmin(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }
    const stats = await getAdminStats();
    res.status(200).json(stats);
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

adminRouter.get('/users', async (req, res) => {
  try {
    const admin = await requireAdmin(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }
    const users = await listAllUsersForAdmin();
    res.status(200).json({ users });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

const adjustCreditsSchema = z.object({
  amount: z.number().int().min(-10000).max(10000),
  description: z.string().trim().max(200).optional(),
});

adminRouter.post('/users/:id/credits', async (req, res) => {
  try {
    const admin = await requireAdmin(req);
    if (!admin) {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }
    const parsed = adjustCreditsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid credit adjustment payload' });
      return;
    }
    const userId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const description =
      parsed.data.description ||
      `Admin adjustment (${parsed.data.amount >= 0 ? '+' : ''}${parsed.data.amount})`;
    const updated =
      parsed.data.amount < 0
        ? await deductUserCredits(userId, Math.abs(parsed.data.amount), description)
        : await addUserCredits(userId, parsed.data.amount, description);
    if (!updated) {
      res.status(parsed.data.amount < 0 ? 400 : 404).json({
        error:
          parsed.data.amount < 0
            ? 'Insufficient credits to deduct that amount'
            : 'User not found',
      });
      return;
    }
    res.status(200).json({ user: updated });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});
