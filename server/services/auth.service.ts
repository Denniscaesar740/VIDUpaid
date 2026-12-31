import crypto from 'node:crypto';
import {
  getSessionsCollection,
  getTransactionsCollection,
  getUsersCollection,
  type UserDocument,
} from '../config/db.ts';
import { env } from '../config/env.ts';

export interface PublicUser {
  id: string;
  fullName?: string;
  email: string;
  apiKey: string;
  credits: number;
  role: 'user' | 'admin';
  emailVerified: boolean;
  createdAt: string;
}

const STARTER_CREDITS = 10;

async function recordTransaction(
  userId: string,
  type: 'starter' | 'purchase' | 'usage',
  amount: number,
  balanceAfter: number,
  description: string
): Promise<void> {
  try {
    const col = await getTransactionsCollection();
    await col.insertOne({
      id: crypto.randomUUID(),
      userId,
      type,
      amount,
      balanceAfter,
      description,
      createdAt: new Date().toISOString(),
    });
  } catch {
    // Non-fatal: don't block auth/session if logging fails
  }
}

function getTokenSecret(): string {
  const secret = env.AUTH_TOKEN_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_TOKEN_SECRET must be set in production');
  }
  return env.VIDU_API_KEY || 'vidu-s3-dev-secret-change-me';
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateUserApiKey(): string {
  return `vidu_usr_${crypto.randomBytes(24).toString('hex')}`;
}

export function toPublicUser(user: UserDocument): PublicUser {
  const adminEmail = env.ADMIN_EMAIL?.trim().toLowerCase();
  const isAdmin = user.role === 'admin' || (Boolean(adminEmail) && user.email === adminEmail);
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    apiKey: user.apiKey,
    credits: user.credits,
    role: isAdmin ? 'admin' : 'user',
    emailVerified: Boolean(user.emailVerified),
    createdAt: user.createdAt,
  };
}

export function signSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, iat: Date.now(), exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getTokenSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getTokenSecret())
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!data.sub || (data.exp && Date.now() > data.exp)) return null;
    return data.sub;
  } catch {
    return null;
  }
}

export async function signupUser(
  email: string,
  password: string,
  fullName?: string
): Promise<{ user: PublicUser; token: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const users = await getUsersCollection();

  const existing = await users.findOne({ email: normalizedEmail });
  if (existing) {
    throw new Error('An account with this email already exists');
  }

  const userCount = await users.countDocuments();
  const adminEmail = env.ADMIN_EMAIL?.trim().toLowerCase();
  const role: 'user' | 'admin' =
    userCount === 0 || (adminEmail && normalizedEmail === adminEmail) ? 'admin' : 'user';

  const newUser: UserDocument = {
    id: crypto.randomUUID(),
    fullName: fullName?.trim() || undefined,
    email: normalizedEmail,
    passwordHash: hashPassword(password),
    apiKey: generateUserApiKey(),
    credits: STARTER_CREDITS,
    role,
    emailVerified: false,
    createdAt: new Date().toISOString(),
  };

  try {
    await users.insertOne(newUser);
  } catch (err) {
    const code = typeof err === 'object' && err && 'code' in err ? Number((err as { code?: number }).code) : 0;
    if (code === 11000) {
      throw new Error('An account with this email already exists');
    }
    throw err;
  }
  await recordTransaction(
    newUser.id,
    'starter',
    STARTER_CREDITS,
    STARTER_CREDITS,
    'Welcome starter credits'
  );

  return {
    user: toPublicUser(newUser),
    token: signSessionToken(newUser.id),
  };
}

export async function loginUser(
  email: string,
  password: string
): Promise<{ user: PublicUser; token: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const users = await getUsersCollection();
  const user = await users.findOne({ email: normalizedEmail });
  if (!user) {
    const err = new Error('No account found with this email. Please create an account.') as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 404;
    err.code = 'USER_NOT_FOUND';
    throw err;
  }
  if (!verifyPassword(password, user.passwordHash)) {
    const err = new Error('Incorrect password. Please try again.') as Error & {
      statusCode?: number;
      code?: string;
    };
    err.statusCode = 401;
    err.code = 'INVALID_PASSWORD';
    throw err;
  }

  return {
    user: toPublicUser(user),
    token: signSessionToken(user.id),
  };
}

export async function requestPasswordReset(email: string): Promise<{ resetToken?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const users = await getUsersCollection();
  const user = await users.findOne({ email: normalizedEmail });
  if (!user) {
    // Do not leak account existence in reset flow
    return {};
  }

  const resetToken = crypto.randomBytes(24).toString('hex');
  const resetTokenExpires = Date.now() + 30 * 60 * 1000; // 30 minutes
  await users.updateOne(
    { id: user.id },
    { $set: { resetToken, resetTokenExpires } }
  );

  // Return token only when no SMTP provider is configured so dev testing works cleanly
  return process.env.NODE_ENV === 'production' && process.env.SMTP_HOST ? {} : { resetToken };
}

export async function resetPasswordWithToken(
  token: string,
  newPassword: string
): Promise<boolean> {
  const users = await getUsersCollection();
  const user = await users.findOne({
    resetToken: token,
    resetTokenExpires: { $gt: Date.now() },
  });
  if (!user) return false;

  await users.updateOne(
    { id: user.id },
    {
      $set: { passwordHash: hashPassword(newPassword) },
      $unset: { resetToken: '', resetTokenExpires: '' },
    }
  );
  return true;
}

export async function getUserById(userId: string): Promise<PublicUser | null> {
  const users = await getUsersCollection();
  const user = await users.findOne(
    { id: userId },
    { projection: { _id: 0, passwordHash: 0, resetToken: 0, resetTokenExpires: 0 } }
  );
  return user ? toPublicUser(user) : null;
}

export async function regenerateUserApiKey(userId: string): Promise<PublicUser | null> {
  const users = await getUsersCollection();
  const nextKey = generateUserApiKey();
  const result = await users.findOneAndUpdate(
    { id: userId },
    { $set: { apiKey: nextKey } },
    { returnDocument: 'after' }
  );
  return result ? toPublicUser(result) : null;
}

export async function addUserCredits(
  userId: string,
  amount: number,
  description = 'Credit purchase'
): Promise<PublicUser | null> {
  const users = await getUsersCollection();
  const result = await users.findOneAndUpdate(
    { id: userId },
    { $inc: { credits: amount } },
    { returnDocument: 'after' }
  );
  if (result) {
    await recordTransaction(userId, 'purchase', amount, result.credits, description);
  }
  return result ? toPublicUser(result) : null;
}

export async function deductUserCredits(
  userId: string,
  amount = 2,
  description = 'Live Vidu S3 stream',
  recordLog = true
): Promise<PublicUser | null> {
  const users = await getUsersCollection();
  const result = await users.findOneAndUpdate(
    { id: userId, credits: { $gte: amount } },
    { $inc: { credits: -amount } },
    { returnDocument: 'after' }
  );
  if (result && recordLog) {
    await recordTransaction(userId, 'usage', -amount, result.credits, description);
  }
  return result ? toPublicUser(result) : null;
}

export async function logUsageSummaryTransaction(
  userId: string,
  totalDeducted: number,
  seconds: number,
  mode: string
): Promise<void> {
  if (totalDeducted <= 0) return;
  const user = await getUserById(userId);
  await recordTransaction(
    userId,
    'usage',
    -totalDeducted,
    user?.credits ?? 0,
    `Live Vidu S3 stream (${seconds}s, ${mode})`
  );
}

export async function listAllUsersForAdmin(): Promise<PublicUser[]> {
  const users = await getUsersCollection();
  const docs = await users.find({}).sort({ createdAt: -1 }).toArray();
  return docs.map(toPublicUser);
}

export async function getAdminStats() {
  const [users, sessions, transactions] = await Promise.all([
    getUsersCollection(),
    getSessionsCollection(),
    getTransactionsCollection(),
  ]);

  const [totalUsers, totalSessions, userDocs, purchaseDocs] = await Promise.all([
    users.countDocuments(),
    sessions.countDocuments(),
    users.find({}, { projection: { credits: 1 } }).toArray(),
    transactions.find({ type: 'purchase' }, { projection: { amount: 1 } }).toArray(),
  ]);

  const totalCreditsRemaining = userDocs.reduce((sum, u) => sum + (u.credits || 0), 0);
  const totalCreditsPurchased = purchaseDocs.reduce((sum, t) => sum + (t.amount || 0), 0);

  return {
    totalUsers,
    totalSessions,
    totalCreditsRemaining,
    totalCreditsPurchased,
  };
}

export function extractBearerToken(authorizationHeader?: string | null): string | undefined {
  const header = authorizationHeader?.trim() || '';
  if (!header.toLowerCase().startsWith('bearer ')) return undefined;
  const token = header.slice(7).trim();
  return token || undefined;
}

async function resolveUserForVidu(
  user: UserDocument
): Promise<
  | { ok: true; effectiveApiKey: string | undefined; user: PublicUser }
  | { ok: false; statusCode: number; error: string; code: string }
> {
  const publicUser = toPublicUser(user);
  if (publicUser.credits < 2) {
    return {
      ok: false,
      statusCode: 402,
      error: 'Insufficient credits. At least 2 credits are required to stream.',
      code: 'INSUFFICIENT_CREDITS',
    };
  }
  return { ok: true, effectiveApiKey: undefined, user: publicUser };
}

export async function resolveApiKeyForVidu(
  providedKey?: string,
  sessionToken?: string
): Promise<
  | { ok: true; effectiveApiKey: string | undefined; user: PublicUser | null }
  | { ok: false; statusCode: number; error: string; code: string }
> {
  const key = providedKey?.trim();

  if (key?.startsWith('vidu_usr_')) {
    const users = await getUsersCollection();
    const user = await users.findOne({ apiKey: key });
    if (!user) {
      return {
        ok: false,
        statusCode: 401,
        error: 'Invalid user API key. Please sign in again.',
        code: 'INVALID_USER_API_KEY',
      };
    }
    return resolveUserForVidu(user);
  }

  if (key) {
    // Direct Vidu API key override (e.g. vda_...) — billed against the upstream account, not platform credits
    return { ok: true, effectiveApiKey: key, user: null };
  }

  if (sessionToken) {
    const userId = verifySessionToken(sessionToken);
    if (userId) {
      const users = await getUsersCollection();
      const user = await users.findOne({ id: userId });
      if (user) {
        return resolveUserForVidu(user);
      }
    }
  }

  if (env.ALLOW_UNAUTHENTICATED_LOCAL) {
    return { ok: true, effectiveApiKey: undefined, user: null };
  }

  return {
    ok: false,
    statusCode: 401,
    error: 'Authentication required. Please log in to use your personal API key.',
    code: 'AUTH_REQUIRED',
  };
}
