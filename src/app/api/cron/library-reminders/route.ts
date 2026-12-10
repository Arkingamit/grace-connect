import { NextResponse } from 'next/server';
import { runLibraryReminders } from '@/lib/library-reminders';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runLibraryReminders();
    return NextResponse.json(result);
  } catch (error) {
    console.error('[library-reminders]', error);
    return NextResponse.json({ error: 'Could not send library reminders.' }, { status: 500 });
  }
}
