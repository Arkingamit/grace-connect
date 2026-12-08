import { NextResponse } from 'next/server';
import { requireLibraryStaff } from '@/lib/library-access';
import { isLibraryConfigured, LibraryError, updateLibraryRules } from '@/lib/library';

export async function POST(req: Request) {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  if (!isLibraryConfigured()) {
    return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  try {
    const rules = await updateLibraryRules(body.loanDays, body.maxLoans);
    return NextResponse.json({
      ...rules,
      message: `Readers may hold ${rules.maxLoans} books for ${rules.loanDays} days.`,
    });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/library/settings]', error);
    return NextResponse.json({ error: 'Could not save the library rules.' }, { status: 500 });
  }
}
