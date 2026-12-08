import { NextResponse } from 'next/server';
import { requireLibraryStaff } from '@/lib/library-access';
import { isLibraryConfigured, issueLibraryByCode, LibraryError } from '@/lib/library';

export async function POST(req: Request) {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  if (!isLibraryConfigured()) {
    return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  try {
    const issued = await issueLibraryByCode({
      userId: Number(body.userId),
      code: String(body.code || ''),
      ignoreSheet: Boolean(body.ignoreSheet),
    });
    return NextResponse.json({
      ...issued,
      message: `Issued ${issued.book} to ${issued.reader}.`,
    });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/library/issue]', error);
    return NextResponse.json({ error: 'Could not issue the book.' }, { status: 500 });
  }
}
