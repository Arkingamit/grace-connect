import { NextResponse } from 'next/server';
import { requireLibraryStaff } from '@/lib/library-access';
import { isLibraryConfigured, LibraryError, updateLibraryRules } from '@/lib/library';
import { LibraryReminderError, updateLibraryReminders } from '@/lib/library-reminders';

export async function POST(req: Request) {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  if (!isLibraryConfigured()) {
    return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  try {
    const messages: string[] = [];
    const payload: Record<string, unknown> = {};
    if (body.loanDays != null || body.maxLoans != null) {
      const rules = await updateLibraryRules(body.loanDays, body.maxLoans);
      payload.loanDays = rules.loanDays;
      payload.maxLoans = rules.maxLoans;
      messages.push(`Readers may hold ${rules.maxLoans} books for ${rules.loanDays} days.`);
    }
    if (body.reminders) {
      payload.reminders = await updateLibraryReminders(body.reminders);
      const count = (payload.reminders as { rules: unknown[] }).rules.length;
      messages.push(count ? `${count} return reminder${count === 1 ? '' : 's'} saved.` : 'Return reminders cleared.');
    }
    if (!messages.length) {
      return NextResponse.json({ error: 'Nothing to save.' }, { status: 400 });
    }
    return NextResponse.json({ ...payload, message: messages.join(' ') });
  } catch (error: any) {
    if (error instanceof LibraryError || error instanceof LibraryReminderError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/library/settings]', error);
    return NextResponse.json({ error: 'Could not save the library rules.' }, { status: 500 });
  }
}
