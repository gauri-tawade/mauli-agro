import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { adminAuth } from '../src/lib/firebase-admin.ts';
import { getOrCreateUser } from '../src/db/users.ts';
import { db, sanitizeDbError } from './db.ts';
import { auditLog, otpSessions, users } from '../src/db/schema.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored || !stored.startsWith('scrypt:')) return false;
  const [, salt, originalHex] = stored.split(':');
  if (!salt || !originalHex) return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

export interface AuthPayload {
  uid: number;
  role: 'customer' | 'staff' | 'admin';
  name: string;
  exp: number;
}

export function signToken(user: { id: number; role: 'customer' | 'staff' | 'admin'; name: string }): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload: AuthPayload = {
    uid: user.id,
    role: user.role,
    name: user.name,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token: string): AuthPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(`${header}.${body}`).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export interface AuthenticatedUser {
  id: number;
  uid: string;
  name: string;
  mobile: string | null;
  email: string | null;
  username: string | null;
  role: 'customer' | 'staff' | 'admin';
  business_type: string;
  company_name: string;
  gst_number: string;
  district: string;
  taluka: string;
  pincode: string;
  permissions: Record<string, boolean>;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

function mapUserRowToAuth(row: typeof users.$inferSelect): AuthenticatedUser {
  return {
    id: row.id,
    uid: row.uid,
    name: row.name,
    mobile: row.mobile ?? null,
    email: row.email || null,
    username: row.username ?? null,
    role: (row.role as 'customer' | 'staff' | 'admin') || 'customer',
    business_type: row.businessType || '',
    company_name: row.companyName || '',
    gst_number: row.gstNumber || '',
    district: row.district || '',
    taluka: row.taluka || '',
    pincode: row.pincode || '',
    permissions: row.permissions || {},
  };
}

export async function authenticateOptional(req: AuthRequest, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const token = header.slice(7).trim();
      const payload = verifyToken(token);
      if (payload) {
        const rows = await db
          .select()
          .from(users)
          .where(eq(users.id, payload.uid))
          .limit(1);
        const row = rows[0];
        if (row && row.isActive === 1) {
          req.authUser = mapUserRowToAuth(row);
        }
      } else if (token.split('.').length === 3) {
        // Attempt Firebase ID token verification for Google Sign-In sessions
        try {
          const decoded = await adminAuth.verifyIdToken(token);
          const syncedUser = await getOrCreateUser({
            uid: decoded.uid,
            email: decoded.email || '',
            name: decoded.name || decoded.email?.split('@')[0] || 'Mauli User',
          });
          if (syncedUser && syncedUser.isActive === 1) {
            req.authUser = mapUserRowToAuth(syncedUser);
          }
        } catch {
          // Invalid or expired Firebase token — leave unauthenticated
        }
      }
    }
  } catch (error) {
    console.error('Authentication check warning:', error);
  }
  next();
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

export function requireRole(...roles: Array<'customer' | 'staff' | 'admin'>) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
}

function hashOtpCode(identifier: string, otp: string): string {
  return crypto.createHmac('sha256', getSessionSecret()).update(`${identifier}:${otp}`).digest('hex');
}

export async function createOtpSession(
  identifier: string,
  purpose: string
): Promise<{ ok: true; demoOtp?: string } | { ok: false; error: string }> {
  try {
    const cleanId = identifier.trim();
    const now = Math.floor(Date.now() / 1000);
    const windowStart = now - 600;

    const recentRows = await db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(otpSessions)
      .where(and(eq(otpSessions.identifier, cleanId), eq(otpSessions.purpose, purpose), gt(otpSessions.createdAt, windowStart)));

    const cnt = Number(recentRows[0]?.cnt || 0);
    if (cnt >= 6) {
      return { ok: false, error: 'Too many OTP requests. Please wait 10 minutes before trying again.' };
    }

    const code = String(crypto.randomInt(100000, 999999));
    const otpHash = hashOtpCode(cleanId, code);
    const expiresAt = now + 300;

    await db.insert(otpSessions).values({
      identifier: cleanId,
      purpose,
      otpHash,
      attempts: 0,
      expiresAt,
      createdAt: now,
    });

    const hasSmsProvider = Boolean(process.env.WHATSAPP_API_TOKEN || process.env.SMS_GATEWAY_KEY);
    return hasSmsProvider ? { ok: true } : { ok: true, demoOtp: code };
  } catch (error) {
    throw sanitizeDbError('createOtpSession', error);
  }
}

export async function verifyOtpSession(
  identifier: string,
  purpose: string,
  otp: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const cleanId = identifier.trim();
    const now = Math.floor(Date.now() / 1000);
    const sessions = await db
      .select()
      .from(otpSessions)
      .where(and(eq(otpSessions.identifier, cleanId), eq(otpSessions.purpose, purpose)))
      .orderBy(desc(otpSessions.id))
      .limit(1);

    const session = sessions[0];
    if (!session) {
      return { ok: false, error: 'No active OTP found. Please request a new code.' };
    }
    if (session.expiresAt < now) {
      return { ok: false, error: 'OTP has expired. Please request a new code.' };
    }
    if (session.attempts >= 5) {
      return { ok: false, error: 'Too many invalid attempts. Request a new OTP.' };
    }

    const expected = Buffer.from(session.otpHash, 'hex');
    const provided = Buffer.from(hashOtpCode(cleanId, otp.trim()), 'hex');
    const matches = expected.length === provided.length && crypto.timingSafeEqual(expected, provided);

    if (!matches) {
      await db
        .update(otpSessions)
        .set({ attempts: session.attempts + 1 })
        .where(eq(otpSessions.id, session.id));
      return { ok: false, error: 'Invalid OTP code.' };
    }

    await db
      .delete(otpSessions)
      .where(and(eq(otpSessions.identifier, cleanId), eq(otpSessions.purpose, purpose)));
    return { ok: true };
  } catch (error) {
    throw sanitizeDbError('verifyOtpSession', error);
  }
}

export async function logAudit(
  actor: { id?: number | null; name: string; role: string },
  action: string,
  entityType: string,
  entityId: string | number = '',
  details = '',
  ip = ''
) {
  try {
    await db.insert(auditLog).values({
      actorId: actor.id ?? null,
      actorName: actor.name,
      actorRole: actor.role,
      action,
      entityType,
      entityId: String(entityId),
      details,
      ipAddress: ip,
    });
  } catch (error) {
    console.warn('Non-blocking audit log insert failed:', error);
  }
}
