import { NextResponse } from 'next/server';
import { requireLibraryStaff } from '@/lib/library-access';
import {
  cancelLibraryLoan,
  isLibraryConfigured,
  issueReservedLibraryLoan,
  LibraryError,
  loseLibraryLoan,
  returnLibraryLoan,
} from '@/lib/library';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  if (!isLibraryConfigured()) {
    return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  const { id: rawId } = await params;
  const id = Number(rawId);
  try {
    if (body.action === 'issue') await issueReservedLibraryLoan(id);
    else if (body.action === 'return') await returnLibraryLoan(id);
    else if (body.action === 'lost') await loseLibraryLoan(id);
    else if (body.action === 'cancel') await cancelLibraryLoan(id, String(body.reason || ''));
    else return NextResponse.json({ error: 'Unknown loan action.' }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/library/loans]', error);
    return NextResponse.json({ error: 'Could not update the loan.' }, { status: 500 });
  }
}
