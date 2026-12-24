import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextRequest, NextResponse } from 'next/server';
import { SignJWT, jwtVerify } from 'jose';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from './db';
import { users } from '@/db/schema';
import { redis } from './redis';
import { env } from './env';
import { ApiError } from './api';

export const SESSION_COOKIE = 'echolab_session';

export type SessionUser = {
  id: string;
  username: string;
  nickname: string;
  email: string | null;
  role: 'user' | 'admin';
  status: string;
};

export type AuthContext = {
  user: SessionUser;
  sid: string;
  token: string;
};

type StoredSession = {
  userId: string;
  role: string;
  createdAt: string;
  lastSeenAt: string;
  ip: string;
  userAgent: string;
};

const secretKey = () => {
  const secret = env.sessionSecret;
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters');
  }
  return new TextEncoder().encode(secret);
};
const sessKey = (sid: string) => `sess:${sid}`;
const userSessionsKey = (userId: string) => `user_sessions:${userId}`;

export function isSecureRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers.get('x-forwarded-proto');
  if (forwardedProto) {
    return forwardedProto.split(',')[0]?.trim() === 'https';
  }
  return request.nextUrl.protocol === 'https:';
}

export function setSessionCookie(response: NextResponse, token: string, request: NextRequest) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureRequest(request),
    path: '/',
    maxAge: env.sessionCookieMaxAge,
  });
}

export function clearSessionCookie(response: NextResponse, request?: NextRequest) {
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: request ? isSecureRequest(request) : false,
    path: '/',
    maxAge: 0,
  });
}

async function signSessionToken(sid: string, userId: string, role: string): Promise<string> {
  return new SignJWT({ sid, uid: userId, role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('echolab')
    .setAudience('echolab-web')
    .setExpirationTime(`${env.sessionCookieMaxAge}s`)
    .sign(secretKey());
}

async function verifySessionToken(token: string): Promise<{ sid: string; uid: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), {
      algorithms: ['HS256'],
      issuer: 'echolab',
      audience: 'echolab-web',
    });
    if (typeof payload.sid !== 'string' || typeof payload.uid !== 'string') return null;
    return { sid: payload.sid, uid: payload.uid };
  } catch {
    return null;
  }
}

export async function createSession(
  user: SessionUser,
  meta: { ip: string; userAgent: string },
): Promise<{ token: string; sid: string }> {
  const sid = randomBytes(32).toString('base64url');
  const now = new Date().toISOString();
  const stored: StoredSession = {
    userId: user.id,
    role: user.role,
    createdAt: now,
    lastSeenAt: now,
    ip: meta.ip,
    userAgent: meta.userAgent,
  };
  const ttl = env.sessionTtlSeconds;
  await redis.set(sessKey(sid), JSON.stringify(stored), 'EX', ttl);
  await redis.sadd(userSessionsKey(user.id), sid);
  await redis.expire(userSessionsKey(user.id), env.sessionCookieMaxAge);
  const token = await signSessionToken(sid, user.id, user.role);
  return { token, sid };
}

async function resolveSession(token: string | undefined): Promise<AuthContext | null> {
  if (!token) return null;
  const claims = await verifySessionToken(token);
  if (!claims) return null;
  const raw = await redis.get(sessKey(claims.sid));
  if (!raw) return null;
  let stored: StoredSession;
  try {
    stored = JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
  if (!stored?.userId) return null;

  const [row] = await db
    .select({
      id: users.id,
      username: users.username,
      nickname: users.nickname,
      email: users.email,
      role: users.role,
      status: users.status,
    })
    .from(users)
    .where(and(eq(users.id, stored.userId), isNull(users.deletedAt)))
    .limit(1);

  if (!row || row.status !== 'active' || row.role !== 'admin' && row.role !== 'user') {
    await destroySession(claims.sid, stored.userId);
    return null;
  }

  // Sliding expiration + lastSeenAt update (XX prevents resurrecting a concurrently revoked session)
  stored.lastSeenAt = new Date().toISOString();
  stored.role = row.role;
  const renewed = await redis.set(
    sessKey(claims.sid),
    JSON.stringify(stored),
    'EX',
    env.sessionTtlSeconds,
    'XX',
  );
  if (renewed !== 'OK') return null;
  await redis.expire(userSessionsKey(row.id), env.sessionCookieMaxAge);

  const user: SessionUser = {
    id: row.id,
    username: row.username,
    nickname: row.nickname,
    email: row.email,
    role: row.role as 'user' | 'admin',
    status: row.status,
  };
  return { user, sid: claims.sid, token };
}

export async function getAuthFromRequest(request: NextRequest): Promise<AuthContext | null> {
  return resolveSession(request.cookies.get(SESSION_COOKIE)?.value);
}

export async function getAuth(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  return resolveSession(cookieStore.get(SESSION_COOKIE)?.value);
}

export async function requireApiUser(request: NextRequest): Promise<AuthContext> {
  const auth = await getAuthFromRequest(request);
  if (!auth) throw new ApiError(401, '未登录或会话已过期');
  return auth;
}

export async function requireApiAdmin(request: NextRequest): Promise<AuthContext> {
  const auth = await requireApiUser(request);
  if (auth.user.role !== 'admin') throw new ApiError(403, '需要管理员权限');
  return auth;
}

export async function requirePageUser(): Promise<AuthContext> {
  const auth = await getAuth();
  if (!auth) redirect('/login');
  return auth;
}

export async function requirePageAdmin(): Promise<AuthContext> {
  const auth = await getAuth();
  if (!auth) redirect('/login');
  if (auth.user.role !== 'admin') redirect('/app?error=forbidden');
  return auth;
}

export async function destroySession(sid: string, userId?: string) {
  const raw = await redis.get(sessKey(sid));
  let owner = userId;
  if (!owner && raw) {
    try {
      owner = (JSON.parse(raw) as StoredSession).userId;
    } catch {
      owner = undefined;
    }
  }
  await redis.del(sessKey(sid));
  if (owner) await redis.srem(userSessionsKey(owner), sid);
}

export async function revokeAllUserSessions(userId: string, exceptSid?: string) {
  const sids = await redis.smembers(userSessionsKey(userId));
  const toDelete = sids.filter((sid) => sid !== exceptSid);
  if (toDelete.length > 0) {
    await redis.del(...toDelete.map((sid) => sessKey(sid)));
    await redis.srem(userSessionsKey(userId), ...toDelete);
  }
}

export type SessionInfo = {
  id: string;
  sidMasked: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
};

export async function listUserSessions(userId: string, currentSid: string): Promise<SessionInfo[]> {
  const sids = await redis.smembers(userSessionsKey(userId));
  const result: SessionInfo[] = [];
  for (const sid of sids) {
    const raw = await redis.get(sessKey(sid));
    if (!raw) {
      await redis.srem(userSessionsKey(userId), sid);
      continue;
    }
    try {
      const stored = JSON.parse(raw) as StoredSession;
      result.push({
        id: sid,
        sidMasked: `${sid.slice(0, 6)}…${sid.slice(-4)}`,
        ip: stored.ip,
        userAgent: stored.userAgent,
        createdAt: stored.createdAt,
        lastSeenAt: stored.lastSeenAt,
        current: sid === currentSid,
      });
    } catch {
      // ignore malformed session entry
    }
  }
  result.sort((a, b) => (a.lastSeenAt < b.lastSeenAt ? 1 : -1));
  return result;
}

export async function getSessionOwner(sid: string): Promise<string | null> {
  const raw = await redis.get(sessKey(sid));
  if (!raw) return null;
  try {
    return (JSON.parse(raw) as StoredSession).userId;
  } catch {
    return null;
  }
}
