/** True only when the item was published after this member registered. */
export function isPublishedAfterRegistration(publishedAt: unknown, registeredAt: unknown): boolean {
  const registered = registeredAt instanceof Date ? registeredAt : new Date(String(registeredAt ?? ''));
  if (Number.isNaN(registered.getTime())) return false;
  const published = publishedAt instanceof Date ? publishedAt : new Date(String(publishedAt ?? ''));
  if (Number.isNaN(published.getTime())) return false;
  return published.getTime() > registered.getTime();
}
