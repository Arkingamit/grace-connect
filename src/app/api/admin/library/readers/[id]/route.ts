import { NextResponse } from 'next/server';
import { requireLibraryStaff } from '@/lib/library-access';
import { isLibraryConfigured, LibraryError, libraryReaderBorrowList, setLibraryReaderActive } from '@/lib/library';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  if (!isLibraryConfigured()) {
    return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
  }
  const { id } = await params;
  const readerId = Number(id);
  if (!Number.isFinite(readerId)) {
    return NextResponse.json({ error: 'That reader was not found.' }, { status: 400 });
  }
  try {
    return NextResponse.json(await libraryReaderBorrowList(readerId));
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/library/readers]', error);
    return NextResponse.json({ error: 'Could not load this borrow list.' }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  if (!isLibraryConfigured()) {
    return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  const { id } = await params;
  try {
    await setLibraryReaderActive(Number(id), Boolean(body.active));
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/library/readers/active]', error);
    return NextResponse.json({ error: 'Could not update the reader.' }, { status: 500 });
  }
}
