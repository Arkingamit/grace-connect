'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { AdminStepFooter } from '@/components/admin/admin-step-flow';
import { ChevronLeft, ChevronRight, Gift, Heart, MessageCircle, Search, Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

interface GreetingUser {
  _id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  events: string[];
  birthday?: string;
  marriageDate?: string;
}

type OccasionKind = 'birthday' | 'anniversary';

interface Occasion {
  kind: OccasionKind;
  year?: number;
}

interface DayCursor {
  year: number;
  month: number;
  day: number;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BIRTHDAY_CIRCLE = '#FFF3C4';
const ANNIVERSARY_CIRCLE = '#FFD6E0';

function todayCursor(): DayCursor {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

function monthKey(month: number, day: number) {
  return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseDate(value?: string): { year: number; month: number; day: number } | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function yearsSince(year: number | undefined, viewYear: number) {
  if (!year || year < 1900 || year > viewYear) return null;
  const age = viewYear - year;
  return age > 0 ? age : null;
}

function occasionsOn(user: GreetingUser, month: number, day: number): Occasion[] {
  const found: Occasion[] = [];
  const birthday = parseDate(user.birthday);
  const anniversary = parseDate(user.marriageDate);
  if (birthday && birthday.month === month && birthday.day === day) {
    found.push({ kind: 'birthday', year: birthday.year });
  }
  if (anniversary && anniversary.month === month && anniversary.day === day) {
    found.push({ kind: 'anniversary', year: anniversary.year });
  }
  return found;
}

function allOccasions(user: GreetingUser): Occasion[] {
  const found: Occasion[] = [];
  const birthday = parseDate(user.birthday);
  const anniversary = parseDate(user.marriageDate);
  if (birthday) found.push({ kind: 'birthday', year: birthday.year });
  if (anniversary) found.push({ kind: 'anniversary', year: anniversary.year });
  return found;
}

function occasionLine(occasions: Occasion[], viewYear: number) {
  return occasions.map((occasion) => {
    const years = yearsSince(occasion.year, viewYear);
    if (occasion.kind === 'birthday') return years ? `Birthday · turns ${years}` : 'Birthday';
    if (!years) return 'Anniversary';
    return years === 1 ? 'Anniversary · 1 year' : `Anniversary · ${years} years`;
  }).join(' · ');
}

function monthDayLabel(value?: string) {
  const parsed = parseDate(value);
  if (!parsed) return '';
  return `${parsed.day} ${MONTHS_SHORT[parsed.month - 1]}`;
}

function greetingCopy(name: string, kinds: OccasionKind[], onToday: boolean) {
  const when = onToday ? ' today' : '';
  const who = name ? `Hi ${name}, ` : 'Hi, ';
  const birthday = kinds.includes('birthday');
  const anniversary = kinds.includes('anniversary');
  if (birthday && anniversary) return `${who}wishing you a very Happy Birthday and a Happy Anniversary${when} from Grace Church!`;
  if (birthday) return `${who}wishing you a very Happy Birthday${when} from Grace Church!`;
  if (anniversary) return `${who}wishing you a Happy Anniversary${when} from Grace Church!`;
  return `${who}sending you warm greetings from Grace Church!`;
}

export default function GreetingsPage() {
  const { toast } = useToast();
  const today = useMemo(() => todayCursor(), []);
  const [users, setUsers] = useState<GreetingUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<Date>(() => {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    return date;
  });
  const [month, setMonth] = useState<Date>(() => {
    const date = new Date();
    date.setDate(1);
    date.setHours(12, 0, 0, 0);
    return date;
  });
  const [search, setSearch] = useState('');
  const [person, setPerson] = useState<GreetingUser | null>(null);
  const [kinds, setKinds] = useState<OccasionKind[]>([]);
  const [step, setStep] = useState<'channel' | 'message'>('message');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/greetings?filter=all');
        if (!res.ok) throw new Error('Failed to load');
        const data = await res.json();
        if (!cancelled) setUsers(Array.isArray(data.greetings) ? data.greetings : []);
      } catch {
        if (!cancelled) {
          toast({ title: 'Error', description: 'Failed to load greetings.', variant: 'destructive' });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const byDay = useMemo(() => {
    const map = new Map<string, GreetingUser[]>();
    users.forEach((user) => {
      const keys = new Set<string>();
      const birthday = parseDate(user.birthday);
      const anniversary = parseDate(user.marriageDate);
      if (birthday) keys.add(monthKey(birthday.month, birthday.day));
      if (anniversary) keys.add(monthKey(anniversary.month, anniversary.day));
      keys.forEach((key) => {
        const list = map.get(key) || [];
        list.push(user);
        map.set(key, list);
      });
    });
    return map;
  }, [users]);

  const markedDays = useMemo(() => {
    const birthday: Date[] = [];
    const anniversary: Date[] = [];
    const both: Date[] = [];
    const year = month.getFullYear();
    const view = month.getMonth();
    byDay.forEach((people, key) => {
      const [mm, dd] = key.split('-').map(Number);
      const hasBirthday = people.some((user) => occasionsOn(user, mm, dd).some((item) => item.kind === 'birthday'));
      const hasAnniversary = people.some((user) => occasionsOn(user, mm, dd).some((item) => item.kind === 'anniversary'));
      if (!hasBirthday && !hasAnniversary) return;
      [-1, 0, 1].forEach((offset) => {
        const probe = new Date(year, view + offset, 1, 12);
        if (probe.getMonth() + 1 !== mm) return;
        const date = new Date(probe.getFullYear(), probe.getMonth(), dd, 12);
        if (date.getMonth() + 1 !== mm) return;
        if (hasBirthday && hasAnniversary) both.push(date);
        else if (hasBirthday) birthday.push(date);
        else anniversary.push(date);
      });
    });
    return { birthday, anniversary, both };
  }, [byDay, month]);

  const viewMonth = month.getMonth() + 1;
  const selectedMonth = selectedDay.getMonth() + 1;
  const selectedDate = selectedDay.getDate();
  const selectedYear = selectedDay.getFullYear();

  const monthCounts = useMemo(() => {
    let birthdays = 0;
    let anniversaries = 0;
    users.forEach((user) => {
      const birthday = parseDate(user.birthday);
      const anniversary = parseDate(user.marriageDate);
      if (birthday?.month === viewMonth) birthdays += 1;
      if (anniversary?.month === viewMonth) anniversaries += 1;
    });
    return { birthdays, anniversaries };
  }, [users, viewMonth]);

  const todayPeople = byDay.get(monthKey(today.month, today.day)) || [];
  const monthRows = useMemo(() => {
    const rows: { user: GreetingUser; day: number; kinds: OccasionKind[] }[] = [];
    users.forEach((user) => {
      const birthday = parseDate(user.birthday);
      const anniversary = parseDate(user.marriageDate);
      const kindsByDay = new Map<number, OccasionKind[]>();
      if (birthday?.month === viewMonth) {
        const kinds = kindsByDay.get(birthday.day) || [];
        kinds.push('birthday');
        kindsByDay.set(birthday.day, kinds);
      }
      if (anniversary?.month === viewMonth) {
        const kinds = kindsByDay.get(anniversary.day) || [];
        kinds.push('anniversary');
        kindsByDay.set(anniversary.day, kinds);
      }
      kindsByDay.forEach((kinds, day) => rows.push({ user, day, kinds }));
    });
    rows.sort((a, b) => a.day - b.day || (a.user.name || '').localeCompare(b.user.name || ''));
    return rows;
  }, [users, viewMonth]);

  const query = search.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!query) return [];
    return users.filter((user) => {
      const haystack = [user.name, user.firstName, user.lastName, user.email, user.phone, user.whatsapp]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [users, query]);

  const openPerson = (user: GreetingUser, occasionKinds: OccasionKind[]) => {
    const nextKinds = occasionKinds.length ? occasionKinds : allOccasions(user).map((item) => item.kind);
    const onToday = nextKinds.some((kind) => occasionsOn(user, today.month, today.day).some((item) => item.kind === kind));
    setPerson(user);
    setKinds(nextKinds);
    setDraft(greetingCopy(user.firstName || user.name, nextKinds, onToday));
    setStep(user.whatsapp ? 'channel' : 'message');
  };

  const sendMessage = async () => {
    if (!person || !draft.trim()) return;
    try {
      setSending(true);
      const res = await fetch('/api/admin/greetings/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: person._id, message: draft.trim() }),
      });
      if (!res.ok) throw new Error('Failed to send');
      toast({ title: 'Sent', description: `Message sent to ${person.firstName || person.name}.` });
      setPerson(null);
    } catch {
      toast({ title: 'Error', description: 'Failed to send message.', variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  const openWhatsApp = () => {
    if (!person?.whatsapp) return;
    const number = person.whatsapp.replace(/\D/g, '');
    if (!number) return;
    const onToday = kinds.some((kind) => occasionsOn(person, today.month, today.day).some((item) => item.kind === kind));
    const text = encodeURIComponent(greetingCopy(person.firstName || person.name, kinds, onToday));
    window.open(`https://wa.me/${number}?text=${text}`, '_blank');
  };

  return (
    <div className="mx-auto max-w-xl space-y-4 pb-12 text-[#3A2D27]">
      <div>
        {person ? (
          <button
            type="button"
            onClick={() => (step === 'message' && person.whatsapp ? setStep('channel') : setPerson(null))}
            className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[#7A6150]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            {step === 'message' && person.whatsapp ? person.firstName || person.name : 'Greetings'}
          </button>
        ) : null}
        <h1 className="text-2xl font-bold tracking-tight">
          {person ? (step === 'message' ? 'Message' : person.name) : 'Greetings'}
        </h1>
        <p className="mt-0.5 text-xs text-[#7A6150]">
          {person
            ? occasionLine(kinds.map((kind) => {
              const source = kind === 'birthday' ? parseDate(person.birthday) : parseDate(person.marriageDate);
              return { kind, year: source?.year };
            }), selectedYear)
            : loading
              ? 'Loading…'
              : `${todayPeople.length} today · ${MONTHS[viewMonth - 1]} · ${monthCounts.birthdays} birthdays · ${monthCounts.anniversaries} anniversaries`}
        </p>
      </div>

      {person ? (
        <div className="space-y-3">
          {step === 'channel' ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-[#3A2D27]">Choose a button to send the greeting</p>
              <button
                type="button"
                onClick={() => setStep('message')}
                className="flex w-full items-center gap-3 rounded-2xl bg-[#8B2323] px-4 py-3.5 text-left text-white shadow-sm hover:bg-[#721515]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <Send className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">Message in the app</span>
                  <span className="block text-[11px] leading-snug text-white/80">Opens a note they receive in Grace Connect</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-white/80" />
              </button>
              {person.whatsapp ? (
                <button
                  type="button"
                  onClick={openWhatsApp}
                  className="flex w-full items-center gap-3 rounded-2xl bg-[#25D366] px-4 py-3.5 text-left text-white shadow-sm hover:bg-[#1DA851]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15">
                    <MessageCircle className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">Message on WhatsApp</span>
                    <span className="block truncate text-[11px] leading-snug text-white/90">{person.whatsapp}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-white/80" />
                </button>
              ) : null}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-[#7A6150]">In-app · {person.firstName || person.name}</p>
              <Textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                className="min-h-[120px] resize-none rounded-xl border-[#E5D5C5] bg-[#FAF7F2]"
              />
              <AdminStepFooter
                stepIndex={person.whatsapp ? 1 : 0}
                isLast
                ready={draft.trim().length > 0}
                busy={sending}
                onBack={() => setStep('channel')}
                onNext={sendMessage}
                lastLabel="Send message"
                busyLabel="Sending..."
              />
            </div>
          )}
        </div>
      ) : (
        <div className="relative w-full max-w-lg mx-auto">
          <div className="overflow-hidden rounded-[2rem] bg-gradient-to-b from-[#8B2323] to-[#5C1111] px-3 pb-16 pt-5 text-white shadow-lg sm:px-4">
            <Calendar
              mode="single"
              month={month}
              onMonthChange={setMonth}
              selected={selectedDay}
              onSelect={(day) => {
                if (!day) return;
                const next = new Date(day);
                next.setHours(12, 0, 0, 0);
                setSelectedDay(next);
                setMonth(new Date(next.getFullYear(), next.getMonth(), 1, 12));
              }}
              showOutsideDays
              modifiers={{
                hasBirthday: markedDays.birthday,
                hasAnniversary: markedDays.anniversary,
                hasBoth: markedDays.both,
              }}
              modifiersClassNames={{
                hasBirthday: '!bg-[#FFF3C4] !text-[#8B2323] hover:!bg-[#FFE9A0] hover:!text-[#8B2323] font-semibold',
                hasAnniversary: '!bg-[#FFD6E0] !text-[#8B2323] hover:!bg-[#FFC2D0] hover:!text-[#8B2323] font-semibold',
                hasBoth: '!bg-[#FFF3C4] !text-[#8B2323] ring-2 ring-[#FB7185] font-semibold',
              }}
              className="w-full bg-transparent p-0 text-white"
              classNames={{
                months: 'flex flex-col space-y-3 w-full',
                month: 'space-y-3 w-full',
                caption: 'flex justify-center pt-1 relative items-center mb-2',
                caption_label: 'text-base font-semibold tracking-wide text-white',
                nav: 'space-x-1 flex items-center',
                nav_button:
                  'h-8 w-8 bg-white/10 hover:bg-white/20 text-white border-0 rounded-full inline-flex items-center justify-center opacity-90 hover:opacity-100',
                nav_button_previous: 'absolute left-1',
                nav_button_next: 'absolute right-1',
                table: 'w-full border-collapse',
                head_row: 'flex w-full',
                head_cell: 'text-white/70 rounded-md flex-1 font-medium text-[11px] uppercase tracking-wider',
                row: 'flex w-full mt-1.5',
                cell: 'flex-1 text-center text-sm p-0 relative focus-within:relative focus-within:z-20',
                day: cn(
                  'h-10 w-full max-w-[2.75rem] mx-auto p-0 font-medium rounded-full text-white/90',
                  'hover:bg-white/15 aria-selected:opacity-100 relative'
                ),
                day_selected:
                  'bg-[#F5C6C6] text-[#8B2323] hover:bg-[#F0B4B4] hover:text-[#8B2323] focus:bg-[#F5C6C6] focus:text-[#8B2323] font-bold shadow-md',
                day_today: 'ring-1 ring-white/50',
                day_outside: 'text-white/35 opacity-70',
                day_disabled: 'text-white/25 opacity-50',
                day_hidden: 'invisible',
              }}
            />
            <div className="mt-3 flex items-center justify-center gap-x-3 border-t border-white/15 pb-2 pt-2.5 text-[10px] text-white/90">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="h-3 w-3 rounded-full shadow-sm ring-1 ring-black/10" style={{ backgroundColor: BIRTHDAY_CIRCLE }} />
                Birthday
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="h-3 w-3 rounded-full shadow-sm ring-1 ring-black/10" style={{ backgroundColor: ANNIVERSARY_CIRCLE }} />
                Anniversary
              </span>
            </div>
          </div>

          <div className="relative -mt-12 mx-2 min-h-[220px] rounded-[1.75rem] border border-[#E5D5C5] bg-white p-4 shadow-xl sm:mx-3 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-serif text-lg font-bold text-[#1A202C]">{query ? 'Members' : MONTHS[viewMonth - 1]}</h3>
                <p className="mt-0.5 text-[11px] text-[#7A6150]">
                  {loading
                    ? 'Loading…'
                    : query
                      ? (matches.length === 1 ? '1 member' : `${matches.length} members`)
                      : [monthCounts.birthdays ? `${monthCounts.birthdays} ${monthCounts.birthdays === 1 ? 'birthday' : 'birthdays'}` : '', monthCounts.anniversaries ? `${monthCounts.anniversaries} ${monthCounts.anniversaries === 1 ? 'anniversary' : 'anniversaries'}` : '']
                        .filter(Boolean)
                        .join(' · ') || 'No birthdays or anniversaries'}
                </p>
              </div>
            </div>
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6150]" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find a member"
                className="h-10 rounded-xl border-[#E5D5C5] bg-[#FAF7F2] pl-9"
              />
            </div>
            {loading ? (
              <p className="py-8 text-center text-sm text-[#7A6150]">Loading…</p>
            ) : (query ? matches : monthRows).length === 0 ? (
              <div className="py-8 text-center">
                <Gift className="mx-auto mb-3 h-10 w-10 text-[#8B2323]/20" />
                <p className="font-semibold text-[#1A202C]">{query ? 'No members match' : 'Nothing this month'}</p>
                <p className="mt-1 text-sm text-[#7A6150]">
                  {query ? 'Try another name.' : 'Browse another month.'}
                </p>
              </div>
            ) : query ? (
              <div>
                {matches.map((user) => {
                  const dayOccasions = allOccasions(user);
                  const detail = [
                    user.birthday ? `Birthday ${monthDayLabel(user.birthday)}` : '',
                    user.marriageDate ? `Anniversary ${monthDayLabel(user.marriageDate)}` : '',
                  ].filter(Boolean).join(' · ');
                  const anniversaryOnly = dayOccasions.every((item) => item.kind === 'anniversary');
                  return (
                    <button
                      key={user._id}
                      type="button"
                      onClick={() => openPerson(user, dayOccasions.map((item) => item.kind))}
                      className="flex w-full items-center gap-3 border-b border-[#E5D5C5] py-3 text-left last:border-b-0"
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${anniversaryOnly ? 'bg-[#FFD6E0] text-[#8B2323]' : 'bg-[#FFF3C4] text-[#8B2323]'}`}>
                        {anniversaryOnly ? <Heart className="h-3.5 w-3.5" /> : <Gift className="h-3.5 w-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{user.name}</span>
                        <span className="block truncate text-xs text-[#7A6150]">{detail}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#BCA99A]" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div>
                {monthRows.map((row) => {
                  const anniversaryOnly = row.kinds.every((kind) => kind === 'anniversary');
                  const onSelectedDay = selectedMonth === viewMonth && selectedDate === row.day;
                  return (
                    <button
                      key={`${row.user._id}-${row.day}`}
                      type="button"
                      onClick={() => openPerson(row.user, row.kinds)}
                      className={cn(
                        'flex w-full items-center gap-3 border-b border-[#E5D5C5] py-3 text-left last:border-b-0',
                        onSelectedDay && 'bg-[#FAF7F2]'
                      )}
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${anniversaryOnly ? 'bg-[#FFD6E0] text-[#8B2323]' : 'bg-[#FFF3C4] text-[#8B2323]'}`}>
                        {anniversaryOnly ? <Heart className="h-3.5 w-3.5" /> : <Gift className="h-3.5 w-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{row.user.name}</span>
                        <span className="block truncate text-xs text-[#7A6150]">
                          {row.day} {MONTHS_SHORT[viewMonth - 1]} · {occasionLine(row.kinds.map((kind) => {
                            const source = kind === 'birthday' ? parseDate(row.user.birthday) : parseDate(row.user.marriageDate);
                            return { kind, year: source?.year };
                          }), selectedYear)}
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#BCA99A]" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
