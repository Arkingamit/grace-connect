import { NextResponse } from 'next/server';
import { runDailyGreetings } from '@/lib/daily-greetings';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (
    process.env.CRON_SECRET &&
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runDailyGreetings();
    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error('Error in daily greetings cron:', error);
    const details = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: 'Internal Server Error', details }, { status: 500 });
  }
}
