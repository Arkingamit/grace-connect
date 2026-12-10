import User from '@/models/User';
import { buildSessionCookie, createSession, SessionCookie } from '@/lib/auth-utils';
import { formatRejectionMessage } from '@/lib/rejection-reasons';

export interface SocialLoginResult {
  ok: boolean;
  /** HTTP status to use when `ok` is false */
  status?: number;
  error?: string;
  rejectionReason?: string;
  rejectionNote?: string;
  /** No member exists yet — caller should start registration. */
  needsRegistration?: boolean;
  /** Only set when the caller asked to attach the cookie itself */
  sessionCookie?: SessionCookie;
  /** Session JWT so the mobile app can stay signed in if the WebView drops the cookie. */
  token?: string;
}

export interface SocialLoginOptions {
  picture?: string;
  firstName?: string;
  lastName?: string;
  /**
   * Return the session cookie instead of setting it, for callers building their
   * own response (an OAuth callback redirect, for example).
   */
  returnCookie?: boolean;
}

/**
 * Shared tail end of every social login: look the member up by their verified
 * email, enforce approval status, then issue the session cookie.
 * Caller must have already connected to the database and verified the token.
 */
export async function signInVerifiedEmail(
  email: string,
  providerLabel: 'Google' | 'Apple',
  options: SocialLoginOptions = {},
): Promise<SocialLoginResult> {
  const { picture, firstName, lastName, returnCookie } = options;
  const user = await User.findOne(
    { email },
    {
      _id: 1,
      email: 1,
      firstName: 1,
      lastName: 1,
      name: 1,
      role: 1,
      status: 1,
      permissions: 1,
      rejectionReason: 1,
      rejectionNote: 1,
    }
  ).lean();

  if (!user) {
    const label = providerLabel === 'Apple' ? 'Apple ID' : 'Google account';
    return {
      ok: false,
      status: 404,
      needsRegistration: true,
      error: `No registered account found with this ${label}. Please register first.`,
    };
  }

  if (user.status === 'rejected') {
    return {
      ok: false,
      status: 403,
      error: formatRejectionMessage(
        (user as any).rejectionReason,
        (user as any).rejectionNote,
      ),
      rejectionReason: (user as any).rejectionReason || '',
      rejectionNote: (user as any).rejectionNote || '',
    };
  }

  // Embed role and permissions in the session JWT so requireAdmin needs no DB call
  const displayName = (user as any).name || `${(user as any).firstName} ${(user as any).lastName}`;
  const permissions = (user as any).permissions || [];
  const userId = (user as any)._id.toString();

  let sessionCookie: SessionCookie | undefined;
  const memberStatus = (user as any).status || 'approved';
  let token = '';
  if (returnCookie) {
    sessionCookie = await buildSessionCookie(userId, user.email, displayName, user.role, permissions, memberStatus);
    token = sessionCookie.value;
  } else {
    token = await createSession(userId, user.email, displayName, user.role, permissions, memberStatus);
  }

  const profileUpdates: Record<string, string> = {};
  if (picture) profileUpdates.avatar = picture;
  if (firstName && !(user as any).firstName) profileUpdates.firstName = firstName;
  if (lastName && !(user as any).lastName) profileUpdates.lastName = lastName;
  if (Object.keys(profileUpdates).length > 0) {
    await User.updateOne({ _id: (user as any)._id }, { $set: profileUpdates });
  }

  return { ok: true, sessionCookie, token };
}
