import { NextResponse } from 'next/server';
import { requireLibraryStaff } from '@/lib/library-access';
import { isLibraryConfigured, LibraryError, linkLibraryMember } from '@/lib/library';

export async function POST(req: Request) {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  if (!isLibraryConfigured()) {
    return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  try {
    const reader = await linkLibraryMember(String(body.contact || body.email || body.mobile || ''));
    return NextResponse.json({
      reader,
      message: reader.message,
    });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/library/readers]', error);
    return NextResponse.json({ error: 'Could not create the reader.' }, { status: 500 });
  }
}
