import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import User from '@/models/User';
import { verifySession } from '@/lib/auth-utils';
import {
  borrowBook,
  findLibraryReader,
  isLibraryConfigured,
  LIBRARY_REGISTRATION_MESSAGE,
  LibraryError,
} from '@/lib/library';

export async function POST(req: Request) {
  try {
    if (!isLibraryConfigured()) {
      return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
    }

    const session = await verifySession();
    if (!session.isAuth || !session.userId) {
      return NextResponse.json({ error: LIBRARY_REGISTRATION_MESSAGE }, { status: 401 });
    }
    if (session.status === 'pending' || session.status === 'rejected') {
      return NextResponse.json({ error: LIBRARY_REGISTRATION_MESSAGE }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const bookId = String(body.bookId || '').trim();
    if (!bookId) {
      return NextResponse.json({ error: 'Choose a book to borrow.' }, { status: 400 });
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
    if (!reader) {
      return NextResponse.json({ error: LIBRARY_REGISTRATION_MESSAGE }, { status: 403 });
    }

    const result = await borrowBook(reader, bookId);
    return NextResponse.json({
      success: true,
      message: `"${result.bookName}" is booked. Pick it up at the Grace North library desk.`,
      loanId: result.loanId,
    });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[library/borrow]', error);
    return NextResponse.json({ error: 'Could not book that title.' }, { status: 500 });
  }
}
