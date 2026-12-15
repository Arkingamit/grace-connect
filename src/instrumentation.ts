export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  const { runLibraryReminders } = await import('@/lib/library-reminders');
  const { runDailyGreetings } = await import('@/lib/daily-greetings');
  const tick = () => {
    void runLibraryReminders().catch((error) => console.error('[library-reminders]', error));
    void runDailyGreetings().catch((error) => console.error('[daily-greetings]', error));
  };
  setTimeout(tick, 20_000);
  setInterval(tick, 15 * 60 * 1000);

  const checkLive = () => {
    const port = process.env.PORT || 4000;
    const headers: Record<string, string> = {};
    if (process.env.CRON_SECRET) headers.authorization = `Bearer ${process.env.CRON_SECRET}`;
    void fetch(`http://127.0.0.1:${port}/api/cron/check-live`, { headers, cache: 'no-store' })
      .catch((error) => console.error('[check-live]', error));
  };
  setTimeout(checkLive, 25_000);
  setInterval(checkLive, 60_000);
}
