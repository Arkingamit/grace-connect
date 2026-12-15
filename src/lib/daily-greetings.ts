import connectToDatabase from '@/lib/db';
import { getChurchClock } from '@/lib/church-time';
import Notification from '@/models/Notification';
import User from '@/models/User';
import { sendPushToUsers } from '@/lib/push-utils';

const MORNING_HOUR = 8;

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function personName(user: { name?: string; firstName?: string; lastName?: string }) {
  const full = user.name?.trim() || `${user.firstName || ''} ${user.lastName || ''}`.trim();
  return full || 'A member';
}

function listNames(names: string[]) {
  if (names.length <= 3) return names.join(', ');
  return `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
}

/**
 * Once each church morning, tell the campus pastor and anyone authorized for
 * Greetings who has a birthday or anniversary that day.
 */
export async function runDailyGreetings() {
  const clock = getChurchClock();
  if (clock.hours < MORNING_HOUR) {
    return { skipped: true, reason: 'before morning' };
  }

  await connectToDatabase();

  const month = pad(clock.month);
  const day = pad(clock.day);
  const dayKey = `${clock.year}-${month}-${day}`;
  const suffix = `-${month}-${day}`;

  const users = await User.find({
    status: 'approved',
    $or: [
      { birthday: { $regex: `${suffix}$` } },
      { marriageDate: { $regex: `${suffix}$` } },
    ],
  }).select('_id firstName lastName name birthday marriageDate campusId');

  if (users.length === 0) {
    return { skipped: false, users: 0, notifications: 0 };
  }

  const existing = await Notification.find({
    sourceId: { $regex: `^greeting-(user|staff):${dayKey}` },
  }).select('userId sourceId').lean();
  const sent = new Set(existing.map((item) => `${item.userId}:${item.sourceId}`));

  const notifications: {
    userId: string;
    title: string;
    message: string;
    type: 'greeting';
    sourceId: string;
    url: string;
    isRead: boolean;
    targetCampuses: string[];
    targetGroups: string[];
  }[] = [];
  const pushes: Promise<void>[] = [];

  const queue = (userIds: string[], sourceId: string, title: string, message: string, url: string) => {
    const fresh = userIds.filter((id) => !sent.has(`${id}:${sourceId}`));
    if (fresh.length === 0) return;
    for (const userId of fresh) {
      sent.add(`${userId}:${sourceId}`);
      notifications.push({
        userId,
        title,
        message,
        type: 'greeting',
        sourceId,
        url,
        isRead: false,
        targetCampuses: [],
        targetGroups: [],
      });
    }
    pushes.push(sendPushToUsers({ title, body: message, type: 'greeting', sourceId, url }, fresh));
  };

  const campusEvents: Record<string, { birthdays: string[]; anniversaries: string[] }> = {};

  for (const user of users) {
    const campusId = user.campusId || '';
    if (!campusEvents[campusId]) campusEvents[campusId] = { birthdays: [], anniversaries: [] };
    const userId = user._id.toString();
    const name = personName(user);

    if (user.birthday?.endsWith(suffix)) {
      campusEvents[campusId].birthdays.push(name);
      queue(
        [userId],
        `greeting-user:${dayKey}:${userId}:birthday`,
        'Happy Birthday! 🎉',
        `Happy Birthday, ${user.firstName || name}! Wishing you a wonderful day from Grace Church.`,
        '/notifications',
      );
    }

    if (user.marriageDate?.endsWith(suffix)) {
      campusEvents[campusId].anniversaries.push(name);
      queue(
        [userId],
        `greeting-user:${dayKey}:${userId}:anniversary`,
        'Happy Anniversary! 💑',
        `Happy Anniversary, ${user.firstName || name}! Wishing you and your spouse many more blessed years together.`,
        '/notifications',
      );
    }
  }

  for (const [campusId, events] of Object.entries(campusEvents)) {
    const total = events.birthdays.length + events.anniversaries.length;
    if (total === 0) continue;

    const criteria: Record<string, unknown>[] = [
      { permissions: 'greetings:global' },
    ];
    if (campusId && campusId !== 'global') {
      criteria.push(
        { role: 'campus_leader', campusId },
        { permissions: `greetings:${campusId}` },
      );
    } else {
      criteria.push({ role: 'campus_leader' });
    }

    const recipients = await User.find({
      status: 'approved',
      $or: criteria,
    }).select('_id').lean();
    const recipientIds = [...new Set(recipients.map((person) => String(person._id)))];
    if (recipientIds.length === 0) continue;

    const parts: string[] = [];
    if (events.birthdays.length > 0) parts.push(`Birthday: ${listNames(events.birthdays)}`);
    if (events.anniversaries.length > 0) parts.push(`Anniversary: ${listNames(events.anniversaries)}`);
    const title = total === 1 ? 'A greeting for today' : `${total} greetings today`;
    const message = `${parts.join('. ')}. Open Greetings to send a message.`;

    queue(recipientIds, `greeting-staff:${dayKey}:${campusId || 'none'}`, title, message, '/admin/greetings');
  }

  if (notifications.length > 0) {
    await Notification.insertMany(notifications);
  }
  await Promise.allSettled(pushes);

  return { skipped: false, users: users.length, notifications: notifications.length };
}
