import Announcement from '@/models/Announcement';
import Notification from '@/models/Notification';

/** Ids of announcements and alerts that already exist, so a new member starts with a clear inbox. */
export async function preRegistrationDismissedIds(registeredAt?: Date): Promise<string[]> {
  const before = registeredAt ? { createdAt: { $lte: registeredAt } } : {};
  const [announcements, notifications] = await Promise.all([
    Announcement.find(before, { _id: 1 }).lean(),
    Notification.find(before, { _id: 1, sourceId: 1 }).lean(),
  ]);

  return Array.from(new Set([
    ...announcements.map((announcement) => `ann-${String(announcement._id)}`),
    ...notifications.flatMap((notification) => {
      const ids = [String(notification._id)];
      const sourceId = (notification as { sourceId?: string }).sourceId;
      if (sourceId) {
        ids.push(String(sourceId), `ann-${sourceId}`, `worship-${sourceId}`, `prayer-${sourceId}`);
      }
      return ids;
    }),
  ]));
}
