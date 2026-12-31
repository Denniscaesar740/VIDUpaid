import dns from 'node:dns';
import { MongoClient, type Collection, type Db } from 'mongodb';
import { env, logger } from './env.ts';

try {
  dns.setDefaultResultOrder('ipv4first');
  dns.setServers(['8.8.8.8', '1.1.1.1', '9.9.9.9']);
} catch {
  // Fall back to the OS resolver if custom DNS servers cannot be applied
}

export interface UserDocument {
  id: string;
  fullName?: string;
  email: string;
  passwordHash: string;
  apiKey: string;
  credits: number;
  role?: 'user' | 'admin';
  emailVerified?: boolean;
  resetToken?: string;
  resetTokenExpires?: number;
  createdAt: string;
}

export interface AvatarDocument {
  id: string;
  userId: string;
  name: string;
  imageUrl: string;
  persona: string;
  voice: string;
  createdAt: string;
}

export interface SessionDocument {
  id: string;
  userId: string;
  avatarId?: string;
  avatarName?: string;
  mode: string;
  liveId?: string;
  durationSeconds?: number;
  status: string;
  createdAt: string;
}

export interface TransactionDocument {
  id: string;
  userId: string;
  type: 'starter' | 'purchase' | 'usage';
  amount: number;
  balanceAfter: number;
  description: string;
  createdAt: string;
}

let db: Db | null = null;
let connecting: Promise<Db> | null = null;

function formatMongoError(err: unknown): Error {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();

  if (lower.includes('mongodb_uri is not configured')) {
    return err instanceof Error ? err : new Error(message);
  }
  if (lower.includes('authentication failed') || lower.includes('bad auth')) {
    return new Error(
      'MongoDB authentication failed. Check the username and password in MONGODB_URI.'
    );
  }
  if (lower.includes('querytxt') || lower.includes('querysrv') || lower.includes('etimeout')) {
    return new Error(
      'MongoDB DNS lookup timed out (SRV/TXT). Check internet/DNS, or use a standard (non-SRV) Atlas connection string.'
    );
  }
  if (
    lower.includes('whitelist') ||
    (lower.includes('ip') && lower.includes('not allowed')) ||
    lower.includes('could not connect') ||
    lower.includes('server selection timed out') ||
    lower.includes('enotfound') ||
    lower.includes('econnrefused')
  ) {
    return new Error(
      'Could not reach MongoDB Atlas. Allow this machine’s IP (or 0.0.0.0/0 for development) under Atlas Network Access, then retry.'
    );
  }
  return new Error(`MongoDB connection failed: ${message}`);
}

function withConnectionOptions(uri: string): string {
  try {
    const parsed = new URL(uri);
    if (!parsed.searchParams.has('retryWrites')) {
      parsed.searchParams.set('retryWrites', 'true');
    }
    if (!parsed.searchParams.has('w')) {
      parsed.searchParams.set('w', 'majority');
    }
    if (!parsed.searchParams.has('appName')) {
      parsed.searchParams.set('appName', 'vidu-s3-studio');
    }
    return parsed.toString();
  } catch {
    return uri;
  }
}

async function openConnection(): Promise<Db> {
  const uri = env.MONGODB_URI.trim();
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not configured. Add your Atlas connection string to the project .env file.'
    );
  }

  if (uri.startsWith('mongodb+srv://')) {
    try {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
    } catch {
      // Fall back to system DNS if overriding is not permitted
    }
  }

  const nextClient = new MongoClient(withConnectionOptions(uri), {
    serverSelectionTimeoutMS: 25000,
    connectTimeoutMS: 20000,
    maxPoolSize: 20,
    minPoolSize: 2,
    maxIdleTimeMS: 60000,
    compressors: ['zlib'],
    family: 4,
  });

  try {
    await nextClient.connect();
    const database = nextClient.db(env.MONGODB_DB_NAME);

    // Run index creation in background after fast ping so the first request isn't blocked
    await database.command({ ping: 1 });
    db = database;

    const users = database.collection<UserDocument>('users');
    const avatars = database.collection<AvatarDocument>('avatars');
    const sessions = database.collection<SessionDocument>('sessions');
    const transactions = database.collection<TransactionDocument>('transactions');

    void Promise.all([
      users.createIndex({ email: 1 }, { unique: true }),
      users.createIndex({ apiKey: 1 }, { unique: true }),
      users.createIndex({ id: 1 }, { unique: true }),
      avatars.createIndex({ userId: 1, createdAt: -1 }),
      avatars.createIndex({ id: 1 }, { unique: true }),
      sessions.createIndex({ userId: 1, createdAt: -1 }),
      sessions.createIndex({ id: 1 }, { unique: true }),
      transactions.createIndex({ userId: 1, createdAt: -1 }),
    ]).catch((err) => {
      logger.warn('db', 'Background index creation warning', {
        error: err instanceof Error ? err.message : String(err),
      });
    });

    logger.info('db', 'Connected to MongoDB and ensured database', {
      database: env.MONGODB_DB_NAME,
    });
    return database;
  } catch (err) {
    await nextClient.close().catch(() => undefined);
    throw formatMongoError(err);
  }
}

export async function connectToDatabase(): Promise<Db> {
  if (db) return db;
  if (connecting) return connecting;

  connecting = openConnection().finally(() => {
    connecting = null;
  });

  return connecting;
}

export function isDatabaseConnected(): boolean {
  return Boolean(db);
}

export async function getUsersCollection(): Promise<Collection<UserDocument>> {
  const database = await connectToDatabase();
  return database.collection<UserDocument>('users');
}

export async function getAvatarsCollection(): Promise<Collection<AvatarDocument>> {
  const database = await connectToDatabase();
  return database.collection<AvatarDocument>('avatars');
}

export async function getSessionsCollection(): Promise<Collection<SessionDocument>> {
  const database = await connectToDatabase();
  return database.collection<SessionDocument>('sessions');
}

export async function getTransactionsCollection(): Promise<Collection<TransactionDocument>> {
  const database = await connectToDatabase();
  return database.collection<TransactionDocument>('transactions');
}
