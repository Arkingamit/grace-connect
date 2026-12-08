import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import User from '@/models/User';
import { verifySession } from '@/lib/auth-utils';
import {
  findLibraryReader,
  isLibraryConfigured,
  LibraryError,
  shelfFor,
} from '@/lib/library';

export async function GET() {
  try {
    if (!isLibraryConfigured()) {
      return NextResponse.json(
        { error: 'Library is not configured yet.' },
        { status: 503 },
      );
    }

    const session = await verifySession();
    await connectToDatabase();

    let reader = null;
    let isLibraryStaff = false;
    const approved = session.isAuth && session.status !== 'pending' && session.status !== 'rejected';
    if (approved && session.userId) {
      const user = await User.findById(session.userId, {
        firstName: 1,
        lastName: 1,
        name: 1,
        email: 1,
        phone: 1,
        whatsapp: 1,
        permissions: 1,
      }).lean() as any;

      if (user) {
        isLibraryStaff = (Array.isArray(user.permissions) ? user.permissions : [])
          .some((permission: string) => permission.startsWith('library:') && !permission.endsWith(':global'));
        try {
          reader = await findLibraryReader({
            memberId: String(user._id),
            name: user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim(),
            email: user.email,
            phone: user.phone || user.whatsapp,
          });
        } catch (error) {
          if (!isLibraryStaff) throw error;
        }
      }
    }

    const shelf = await shelfFor(reader);
    return NextResponse.json({
      reader: reader ? { id: reader.id, name: reader.name, mobile: reader.mobile } : null,
      staff: isLibraryStaff,
      canBorrow: Boolean(reader),
      ...shelf,
    });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[library/catalog]', error);
    return NextResponse.json({ error: 'Failed to load the shelf.' }, { status: 500 });
  }
}
