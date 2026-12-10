import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import User from '@/models/User';
import { createSession, verifySession } from '@/lib/auth-utils';

export const dynamic = 'force-dynamic';

function sameStringList(a: string[] = [], b: string[] = []) {
  if (a.length !== b.length) return false;
  return a.every((value, index) => value === b[index]);
}

export async function GET() {
  try {
    const jwt = await verifySession();

    if (!jwt.isAuth || !jwt.userId) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    await connectToDatabase();
    const user = await User.findById(jwt.userId, { password: 0 }).lean();

    if (!user) {
      return NextResponse.json({ user: null }, { status: 404 });
    }

    const dbStatus = (user as any).status || 'approved';
    const dbRole = (user as any).role || 'member';
    const dbPermissions = ((user as any).permissions || []) as string[];

    // Re-issue when membership changes, and about once a day so the phone
    // cookie keeps a fresh expiry instead of dying while the app sits closed.
    const dayMs = 24 * 60 * 60 * 1000;
    const stale = !jwt.expiresAt || jwt.expiresAt - Date.now() < 29 * dayMs;
    const cookieToken = (await import('next/headers').then(m => m.cookies())).get('session')?.value;
    let token = cookieToken;
    if (
      !cookieToken ||
      stale ||
      jwt.status !== dbStatus ||
      jwt.role !== dbRole ||
      !sameStringList(jwt.permissions || [], dbPermissions)
    ) {
      const displayName =
        (user as any).name ||
        `${(user as any).firstName || ''} ${(user as any).lastName || ''}`.trim();
      token = await createSession(
        String((user as any)._id),
        (user as any).email,
        displayName,
        dbRole,
        dbPermissions,
        dbStatus,
      );
    }

    const linkedProfiles = await User.find(
      { parentAccountId: jwt.userId },
      { password: 0 }
    ).lean();

    const formattedProfiles = linkedProfiles.map((p: any) => ({
      ...p,
      id: p._id.toString(),
      _id: p._id.toString(),
    }));

    const formattedUser = {
      ...user,
      _id: String((user as any)._id),
      id: String((user as any)._id),
    };

    return NextResponse.json(
      { user: formattedUser, linkedProfiles: formattedProfiles, token: token },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch user session' }, { status: 500 });
  }
}
