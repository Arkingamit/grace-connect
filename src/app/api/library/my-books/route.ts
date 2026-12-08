import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import User from '@/models/User';
import { verifySession } from '@/lib/auth-utils';
import {
  findLibraryReader,
  isLibraryConfigured,
  LibraryError,
  myLibraryLoans,
} from '@/lib/library';

export async function GET() {
  try {
    if (!isLibraryConfigured()) {
      return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
    }

    const session = await verifySession();
    if (!session.isAuth || !session.userId || session.status === 'pending' || session.status === 'rejected') {
      return NextResponse.json({ active: [], history: [], registered: false });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId, {
      firstName: 1,
      lastName: 1,
      name: 1,
      email: 1,
      phone: 1,
      whatsapp: 1,
      permissions: 1,
    }).lean() as any;

    if (!user) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    const isLibraryStaff = (Array.isArray(user.permissions) ? user.permissions : [])
      .some((permission: string) => permission.startsWith('library:') && !permission.endsWith(':global'));

    let reader = null;
    try {
      reader = await findLibraryReader({
        memberId: String(user._id),
        name: user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim(),
        email: user.email,
        phone: user.phone || user.whatsapp,
      });
    } catch (error) {
      if (!isLibraryStaff) throw error;
      return NextResponse.json({ active: [], history: [], staff: true, registered: false });
    }

    if (!reader) {
      return NextResponse.json({ active: [], history: [], staff: isLibraryStaff, registered: false });
    }

    const loans = await myLibraryLoans(reader.id);
    return NextResponse.json({
      reader: { id: reader.id, name: reader.name, mobile: reader.mobile },
      registered: true,
      ...loans,
    });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[library/my-books]', error);
    return NextResponse.json({ error: 'Failed to load your books.' }, { status: 500 });
  }
}
