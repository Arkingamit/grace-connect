import Notification, { type INotification } from '@/models/Notification';
import { sendPushToTargeted } from '@/lib/push-utils';
import { getNotificationDeepLink } from '@/lib/notification-links';

export function wantsMemberNotification(input: unknown): boolean {
  return Boolean(
    input &&
    typeof input === 'object' &&
    (input as { sendNotification?: unknown }).sendNotification === true
  );
}

export function takeSendNotificationFlag(body: Record<string, unknown>): boolean {
  const send = wantsMemberNotification(body);
  delete body.sendNotification;
  return send;
}

type NotifyMembersInput = {
  title: string;
  message: string;
  type: INotification['type'];
  sourceId?: string;
  url?: string;
  targetCampuses?: string[];
  targetGroups?: string[];
  excludeCampuses?: string[];
  excludeGroups?: string[];
};

export function audienceFrom(item: {
  targetCampuses?: string[] | null;
  targetGroups?: string[] | null;
  excludeCampuses?: string[] | null;
  excludeGroups?: string[] | null;
}) {
  return {
    targetCampuses: item.targetCampuses?.length ? item.targetCampuses : ['all'],
    targetGroups: item.targetGroups || [],
    excludeCampuses: item.excludeCampuses || [],
    excludeGroups: item.excludeGroups || [],
  };
}

export async function notifyMembers({
  title,
  message,
  type,
  sourceId,
  url,
  targetCampuses,
  targetGroups,
  excludeCampuses,
  excludeGroups,
}: NotifyMembersInput) {
  const campuses = targetCampuses?.length ? targetCampuses : ['all'];
  const groups = targetGroups || [];
  const excludedCampuses = excludeCampuses || [];
  const excludedGroups = excludeGroups || [];
  const deepLink = url || getNotificationDeepLink(type, sourceId);

  await Notification.create({
    title,
    message,
    type,
    sourceId,
    url: deepLink,
    targetCampuses: campuses,
    targetGroups: groups,
    excludeCampuses: excludedCampuses,
    excludeGroups: excludedGroups,
  });

  await sendPushToTargeted(
    { title, body: message, type, sourceId, url: deepLink },
    campuses,
    groups,
    { excludeCampuses: excludedCampuses, excludeGroups: excludedGroups }
  );
}

type LiveNotifySource = {
  _id?: { toString(): string };
  title?: string;
  campusId?: string;
  videoId?: string;
  notifyWhenLive?: boolean;
  lastLiveNotifiedVideoId?: string;
};

export async function notifyLiveIfNeeded(
  stream: LiveNotifySource,
  wasLive: boolean,
  isNowLive: boolean
): Promise<string | null> {
  if (!isNowLive || wasLive) return null;

  const videoId = stream.videoId || '';
  if (videoId && videoId === stream.lastLiveNotifiedVideoId) return null;

  await notifyMembers({
    title: `We're live: ${stream.title || 'Join us now'}`,
    message: 'The live broadcast has started. Tap to watch.',
    type: 'live_now',
    sourceId: stream._id?.toString(),
    targetCampuses: stream.campusId ? [stream.campusId] : ['all'],
    targetGroups: [],
  });

  return videoId || 'live';
}
