export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  const { runLibraryReminders } = await import('@/lib/library-reminders');
  const tick = () => {
    void runLibraryReminders().catch((error) => console.error('[library-reminders]', error));
  };
  setTimeout(tick, 20_000);
  setInterval(tick, 15 * 60 * 1000);
}
