import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import User from '@/models/User';
import { verifySession } from '@/lib/auth-utils';
import {
  cancelMyBooking,
  findLibraryReader,
  isLibraryConfigured,
  LIBRARY_REGISTRATION_MESSAGE,
  LibraryError,
} from '@/lib/library';

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    if (!isLibraryConfigured()) {
      return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
    }

    const session = await verifySession();
    if (!session.isAuth || !session.userId) {
      return NextResponse.json({ error: 'Sign in to manage bookings.' }, { status: 401 });
    }

    const { id } = await params;
    const loanId = Number(id);
    if (!Number.isFinite(loanId)) {
      return NextResponse.json({ error: 'Invalid booking.' }, { status: 400 });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId, {
      firstName: 1,
      lastName: 1,
      name: 1,
      email: 1,
      phone: 1,
      whatsapp: 1,
    }).lean() as any;

    if (!user) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    const reader = await findLibraryReader({
      memberId: String(user._id),
      name: user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim(),
      email: user.email,
      phone: user.phone || user.whatsapp,
    });
    if (!reader) throw new LibraryError(LIBRARY_REGISTRATION_MESSAGE, 403);

    await cancelMyBooking(reader, loanId);
    return NextResponse.json({ success: true, message: 'Booking cancelled.' });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[library/cancel]', error);
    return NextResponse.json({ error: 'Could not cancel that booking.' }, { status: 500 });
  }
}
