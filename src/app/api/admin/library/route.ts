import { NextResponse } from 'next/server';
import { requireLibraryStaff } from '@/lib/library-access';
import { isLibraryConfigured, libraryDesk, LibraryError } from '@/lib/library';

export async function GET() {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  if (!isLibraryConfigured()) {
    return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
  }
  try {
    const desk = await libraryDesk();
    return NextResponse.json({ staff, ...desk });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/library]', error);
    return NextResponse.json({ error: 'Could not load the desk.' }, { status: 500 });
  }
}
