import mongoose from 'mongoose';
import { getChurchClock, type ChurchClock } from '@/lib/church-time';
import {
  connectLibraryDb,
  libraryCollection,
  libraryGetSetting,
  librarySetSetting,
  plainDoc,
} from '@/lib/library-db';
export class LibraryReminderError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type ReminderWhen = 'before' | 'on' | 'after';

export type LibraryReminderRule = {
  id: string;
  when: ReminderWhen;
  days: number;
};

export type LibraryReminders = {
  time: string;
  rules: LibraryReminderRule[];
};

const SETTING_KEY = 'return_reminders';
const MAX_RULES = 12;

function pad(value: number) {
  return String(value).padStart(2, '0');
}

export function churchDayKey(date: Date): string {
  const clock = getChurchClock(date);
  return `${clock.year}-${pad(clock.month)}-${pad(clock.day)}`;
}

export function shiftDayKey(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

export function describeReminder(rule: LibraryReminderRule): string {
  if (rule.when === 'on') return 'On the day the book is due';
  const noun = rule.days === 1 ? 'day' : 'days';
  if (rule.when === 'before') return `${rule.days} ${noun} before the book is due`;
  return `${rule.days} ${noun} after it is overdue`;
}

function emptyReminders(): LibraryReminders {
  return { time: '09:00', rules: [] };
}

function parseTime(value: unknown): string | null {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${pad(hours)}:${pad(minutes)}`;
}

function clockMinutes(clock: ChurchClock) {
  return clock.hours * 60 + clock.minutes;
}

export async function getLibraryReminders(): Promise<LibraryReminders> {
  await connectLibraryDb();
  const raw = await libraryGetSetting(SETTING_KEY, '');
  if (!raw) return emptyReminders();
  try {
    const parsed = JSON.parse(raw) as Partial<LibraryReminders>;
    const time = parseTime(parsed.time) || '09:00';
    const rules = Array.isArray(parsed.rules) ? parsed.rules.flatMap((rule): LibraryReminderRule[] => {
      const when = rule?.when;
      const days = Number(rule?.days);
      const id = String(rule?.id || '');
      if ((when !== 'before' && when !== 'on' && when !== 'after') || !/^[A-Za-z0-9_-]{6,40}$/.test(id)) return [];
      if (when === 'on') return [{ id, when, days: 0 }];
      if (!Number.isInteger(days) || days < 1 || days > 180) return [];
      return [{ id, when, days }];
    }) : [];
    return { time, rules };
  } catch {
    return emptyReminders();
  }
}

export async function updateLibraryReminders(input: unknown): Promise<LibraryReminders> {
  await connectLibraryDb();
  const body = (input || {}) as { time?: unknown; rules?: unknown };
  const time = parseTime(body.time);
  if (!time) throw new LibraryReminderError('Choose a time between 00:00 and 23:59.');
  if (!Array.isArray(body.rules)) throw new LibraryReminderError('Add the reminders to save.');
  if (body.rules.length > MAX_RULES) throw new LibraryReminderError(`You can set up to ${MAX_RULES} reminders.`);

  const seen = new Set<string>();
  const rules: LibraryReminderRule[] = [];
  body.rules.forEach((rule, index) => {
    const when = (rule as { when?: string })?.when;
    if (when !== 'before' && when !== 'on' && when !== 'after') {
      throw new LibraryReminderError('Each reminder is before the due date, on the due date, or after it is overdue.');
    }
    const days = when === 'on' ? 0 : Number((rule as { days?: unknown }).days);
    if (when !== 'on' && (!Number.isInteger(days) || days < 1 || days > 180)) {
      throw new LibraryReminderError('Choose from 1 to 180 days.');
    }
    const key = `${when}:${days}`;
    if (seen.has(key)) throw new LibraryReminderError('That reminder is already set.');
    seen.add(key);
    const given = String((rule as { id?: string })?.id || '');
    const id = /^[A-Za-z0-9_-]{6,40}$/.test(given) ? given : `r${Date.now().toString(36)}${index}`;
    rules.push({ id, when, days });
  });

  const saved = { time, rules };
  await librarySetSetting(SETTING_KEY, JSON.stringify(saved));
  return saved;
}

function triggerDay(dueAt: string, rule: LibraryReminderRule): string | null {
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) return null;
  const dueKey = churchDayKey(due);
  if (rule.when === 'on') return dueKey;
  if (rule.when === 'before') return shiftDayKey(dueKey, -rule.days);
  return shiftDayKey(dueKey, rule.days);
}

function reminderCopy(book: string, rule: LibraryReminderRule) {
  const title = book.trim() || 'Your library book';
  if (rule.when === 'before') {
    const noun = rule.days === 1 ? 'day' : 'days';
    return {
      title: 'Library book due soon',
      message: `${title} is due in ${rule.days} ${noun}. Please return it to the library.`,
    };
  }
  if (rule.when === 'on') {
    return {
      title: 'Library book due today',
      message: `${title} is due today. Please return it to the library.`,
    };
  }
  const noun = rule.days === 1 ? 'day' : 'days';
  return {
    title: 'Library book overdue',
    message: `${title} is ${rule.days} ${noun} overdue. Please return it to the library.`,
  };
}

export async function runLibraryReminders(now = new Date()) {
  const reminders = await getLibraryReminders();
  if (!reminders.rules.length) return { sent: 0, skipped: true as const };

  const sendAt = parseTime(reminders.time);
  if (!sendAt) return { sent: 0, skipped: true as const };
  const [hours, minutes] = sendAt.split(':').map(Number);
  const clock = getChurchClock(now);
  if (clockMinutes(clock) < hours * 60 + minutes) return { sent: 0, waiting: true as const };

  const today = churchDayKey(now);
  const loans = (await libraryCollection('loans').find({ status: 'issued' }).toArray())
    .map((doc) => plainDoc(doc))
    .filter(Boolean) as any[];
  if (!loans.length) return { sent: 0 };

  const readerIds = [...new Set(loans.map((loan) => loan.user_id))];
  const readers = await libraryCollection('users').find({ id: { $in: readerIds } }).toArray();
  const memberByReader = new Map(readers.map((reader: any) => [reader.id, String(reader.member_id || '')]));

  let sent = 0;
  for (const loan of loans) {
    if (!loan.due_at) continue;
    const memberId = memberByReader.get(loan.user_id) || '';
    for (const rule of reminders.rules) {
      if (triggerDay(String(loan.due_at), rule) !== today) continue;
      const claim = await libraryCollection('loans').updateOne(
        { id: loan.id, status: 'issued', reminders_sent: { $nin: [rule.id] } },
        { $addToSet: { reminders_sent: rule.id } },
      );
      if (claim.modifiedCount !== 1) continue;
      if (!mongoose.isValidObjectId(memberId)) continue;

      const copy = reminderCopy(String(loan.book_name || ''), rule);
      try {
        const [{ default: Notification }, { sendPushToUsers }] = await Promise.all([
          import('@/models/Notification'),
          import('@/lib/push-utils'),
        ]);
        await Notification.create({
          userId: memberId,
          title: copy.title,
          message: copy.message,
          type: 'library_reminder',
          url: '/library/my-books',
          sourceId: String(loan.id),
          targetCampuses: [],
          targetGroups: [],
        });
        await sendPushToUsers(
          { title: copy.title, body: copy.message, type: 'library_reminder', url: '/library/my-books', sourceId: String(loan.id) },
          [memberId],
        );
        sent += 1;
      } catch (error) {
        await libraryCollection('loans').updateOne({ id: loan.id }, { $pull: { reminders_sent: rule.id } } as any);
        console.error('[library-reminders] send failed', error);
      }
    }
  }

  return { sent };
}
