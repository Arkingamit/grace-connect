import Notification from '@/models/Notification';
import User from '@/models/User';
import { sendPushToUsers } from '@/lib/push-utils';

type NewMember = {
  _id: { toString(): string };
  name?: string;
  firstName?: string;
  lastName?: string;
  campusId?: string;
};

/** People who can accept a registration for this campus. */
export async function notifyMemberRequestReviewers(member: NewMember) {
  const campusId = member.campusId || '';
  const criteria: Record<string, unknown>[] = [
    { role: { $in: ['admin', 'super_admin'] } },
    { permissions: 'members:global' },
  ];
  if (campusId && campusId !== 'global') {
    criteria.push(
      { role: 'campus_leader', campusId },
      { permissions: `members:${campusId}` },
    );
  } else {
    criteria.push({ role: 'campus_leader' });
  }

  const reviewers = await User.find({
    status: 'approved',
    _id: { $ne: String(member._id) },
    $or: criteria,
  }).select('_id').lean();

  const reviewerIds = reviewers.map((user) => String(user._id));
  if (reviewerIds.length === 0) return;

  const name = member.name || `${member.firstName || ''} ${member.lastName || ''}`.trim() || 'A new member';
  const title = 'New member to accept';
  const message = `${name} registered and is waiting for approval.`;
  const sourceId = String(member._id);

  await Notification.insertMany(reviewerIds.map((userId) => ({
    userId,
    title,
    message,
    type: 'member_request',
    sourceId,
    url: '/notifications',
    isRead: false,
    targetCampuses: [],
    targetGroups: [],
  })));

  await sendPushToUsers({
    title,
    body: message,
    type: 'member_request',
    sourceId,
    url: '/notifications',
  }, reviewerIds);
}

/** Drop the accept-request notice for every reviewer once the request is no longer pending. */
export async function clearMemberRequestNotifications(memberId: string) {
  await Notification.deleteMany({ type: 'member_request', sourceId: memberId });
}
