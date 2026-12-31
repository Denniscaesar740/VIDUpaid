import crypto from 'node:crypto';
import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  getAvatarsCollection,
  getSessionsCollection,
  getTransactionsCollection,
} from '../config/db.ts';
import { verifySessionToken } from '../services/auth.service.ts';

export const dataRouter = Router();

function requireUserId(req: Request): string | null {
  const authHeader = req.header('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  return verifySessionToken(token);
}

// --- Avatars ---
const avatarSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(120),
  imageUrl: z.string().trim().min(1),
  persona: z.string().trim().max(2000).default(''),
  voice: z.string().trim().max(120).default(''),
});

dataRouter.get('/avatars', async (req, res) => {
  const userId = requireUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const col = await getAvatarsCollection();
    const avatars = await col
      .find({ userId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    res.status(200).json({ avatars });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

dataRouter.post('/avatars', async (req, res) => {
  const userId = requireUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const parsed = avatarSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map((i) => i.message).join('; ') });
    return;
  }
  try {
    const col = await getAvatarsCollection();
    const doc = {
      id: parsed.data.id || crypto.randomUUID(),
      userId,
      name: parsed.data.name,
      imageUrl: parsed.data.imageUrl,
      persona: parsed.data.persona,
      voice: parsed.data.voice,
      createdAt: new Date().toISOString(),
    };
    await col.insertOne(doc);
    res.status(201).json({ avatar: doc });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

dataRouter.delete('/avatars/:id', async (req, res) => {
  const userId = requireUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const col = await getAvatarsCollection();
    const avatarId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    await col.deleteOne({ id: avatarId, userId });
    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

// --- Sessions / History ---
const sessionSchema = z.object({
  id: z.string().optional(),
  avatarId: z.string().optional(),
  avatarName: z.string().optional(),
  mode: z.string().default('character-replacement'),
  liveId: z.string().optional(),
  durationSeconds: z.number().nonnegative().optional(),
  status: z.string().default('completed'),
});

dataRouter.get('/sessions', async (req, res) => {
  const userId = requireUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const col = await getSessionsCollection();
    const sessions = await col
      .find({ userId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    res.status(200).json({ sessions });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

dataRouter.post('/sessions', async (req, res) => {
  const userId = requireUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const parsed = sessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues.map((i) => i.message).join('; ') });
    return;
  }
  try {
    const col = await getSessionsCollection();
    const doc = {
      id: parsed.data.id || crypto.randomUUID(),
      userId,
      avatarId: parsed.data.avatarId,
      avatarName: parsed.data.avatarName,
      mode: parsed.data.mode,
      liveId: parsed.data.liveId,
      durationSeconds: parsed.data.durationSeconds,
      status: parsed.data.status,
      createdAt: new Date().toISOString(),
    };
    await col.insertOne(doc);
    res.status(201).json({ session: doc });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

dataRouter.delete('/sessions', async (req, res) => {
  const userId = requireUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const col = await getSessionsCollection();
    await col.deleteMany({ userId });
    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});

// --- Credit Transactions ---
dataRouter.get('/transactions', async (req, res) => {
  const userId = requireUserId(req);
  if (!userId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const col = await getTransactionsCollection();
    const transactions = await col
      .find({ userId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    res.status(200).json({ transactions });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});
