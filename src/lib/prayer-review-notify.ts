import Notification from '@/models/Notification';
import User from '@/models/User';
import Campus from '@/models/Campus';
import { sendPushToUsers } from '@/lib/push-utils';

type SubmittedPrayer = {
  _id: { toString(): string };
  title?: string;
  campusId?: string;
  authorName?: string;
  authorId?: string | { toString(): string };
};

/** People who can accept a community prayer for this campus. */
export async function notifyPrayerReviewers(prayer: SubmittedPrayer) {
  const campusId = prayer.campusId || '';
  const criteria: Record<string, unknown>[] = [
    { role: { $in: ['admin', 'super_admin'] } },
    { permissions: 'prayers:global' },
  ];

  if (campusId && campusId !== 'global') {
    criteria.push(
      { role: 'campus_leader', campusId },
      { permissions: `prayers:${campusId}` },
    );
  } else {
    criteria.push({ role: 'campus_leader' });
  }

  const reviewers = await User.find({
    status: 'approved',
    ...(prayer.authorId ? { _id: { $ne: String(prayer.authorId) } } : {}),
    $or: criteria,
  }).select('_id').lean();

  const reviewerIds = reviewers.map((user) => String(user._id));
  if (reviewerIds.length === 0) return;

  let campusName = '';
  if (campusId && campusId !== 'global') {
    const campusDoc = await Campus.findById(campusId, { name: 1 }).lean();
    if (campusDoc) campusName = (campusDoc as { name?: string }).name || '';
  }

  const rawTitle = prayer.title || 'A prayer request';
  const shortTitle = rawTitle.length > 35 ? `${rawTitle.slice(0, 32)}...` : rawTitle;
  const authorName = prayer.authorName || 'A member';
  const title = 'New prayer to review';
  const message = `"${shortTitle}" from ${authorName} is waiting for approval${campusName ? ` (${campusName})` : ''}.`;
  const sourceId = String(prayer._id);

  await Notification.insertMany(reviewerIds.map((userId) => ({
    userId,
    title,
    message,
    type: 'prayer_review',
    sourceId,
    url: '/notifications',
    isRead: false,
    targetCampuses: [],
    targetGroups: [],
  })));

  await sendPushToUsers({
    title,
    body: message,
    type: 'prayer_review',
    sourceId,
    url: '/notifications',
  }, reviewerIds);
}

export async function clearPrayerReviewNotifications(prayerId: string) {
  await Notification.deleteMany({ type: 'prayer_review', sourceId: prayerId });
}
