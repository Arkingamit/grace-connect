import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

const secretKey = process.env.JWT_SECRET || 'fallback_secret_key_for_dev_only';
const encodedKey = new TextEncoder().encode(secretKey);
/** Sliding session. Long enough that closing the app does not force a new sign-in. */
const SESSION_SECONDS = 30 * 24 * 60 * 60;

function validateSecret() {
  if (process.env.NODE_ENV === 'production' && secretKey === 'fallback_secret_key_for_dev_only') {
    throw new Error('FATAL: JWT_SECRET is not set in production environment');
  }
}

export async function encrypt(payload: any) {
  validateSecret();
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(encodedKey);
}

export async function decrypt(session: string | undefined = '') {
  validateSecret();
  try {
    const { payload } = await jwtVerify(session, encodedKey, {
      algorithms: ['HS256'],
    });
    return payload;
  } catch (error) {
    return null;
  }
}

export interface SessionCookie {
  name: string;
  value: string;
  options: {
    httpOnly: boolean;
    secure: boolean;
    expires: Date;
    maxAge: number;
    sameSite: 'lax';
    path: string;
  };
}

/**
 * Build the session cookie without setting it, for handlers that attach it to a
 * response they construct themselves (e.g. an OAuth callback redirect).
 */
export async function buildSessionCookie(
  userId: string,
  email: string,
  name: string,
  role: string = 'member',
  permissions: string[] = [],
  status: string = 'approved',
): Promise<SessionCookie> {
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000);
  const session = await encrypt({ userId, email, name, role, permissions, status, expiresAt });

  return {
    name: 'session',
    value: session,
    options: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      expires: expiresAt,
      maxAge: SESSION_SECONDS,
      sameSite: 'lax',
      path: '/',
    },
  };
}

/** Create a session cookie embedding userId, email, name, role AND permissions (avoids DB lookup on every request) */
export async function createSession(
  userId: string,
  email: string,
  name: string,
  role: string = 'member',
  permissions: string[] = [],
  status: string = 'approved',
) {
  const cookie = await buildSessionCookie(userId, email, name, role, permissions, status);
  (await cookies()).set(cookie.name, cookie.value, cookie.options);
  return cookie.value;
}

export async function deleteSession() {
  (await cookies()).delete('session');
}

/** Returns isAuth, userId, role and permissions — no DB query needed */
export async function verifySession() {
  const cookieStore = await cookies();
  let token = cookieStore.get('session')?.value;
  
  if (!token) {
    const headersList = await import('next/headers').then(m => m.headers());
    const authHeader = headersList.get('authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    }
  }
  
  const session = await decrypt(token);

  if (!session?.userId) {
    return {
      isAuth: false,
      userId: null,
      role: 'guest' as string,
      permissions: [] as string[],
      status: null as string | null,
      expiresAt: null as number | null,
    };
  }

  return {
    isAuth: true,
    userId: session.userId as string,
    role: (session.role as string) || 'member',
    permissions: (session.permissions as string[]) || [],
    status: (session.status as string) || 'approved',
    expiresAt: typeof session.exp === 'number' ? session.exp * 1000 : null,
  };
}
