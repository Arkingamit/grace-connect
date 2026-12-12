'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpenCheck, ChevronDown, Download, Settings2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { AdminStepFooter, AdminStepHeader, AdminStepOption, adminStepDialogClass } from '@/components/admin/admin-step-flow';

const CANCEL_PRESETS = [
  { id: 'unavailable', label: 'Not available', message: 'This book is not available right now.' },
  { id: 'on_loan', label: 'Already with another reader', message: 'This copy is already with another reader.' },
  { id: 'damaged', label: 'Damaged', message: 'This copy is damaged and cannot be issued.' },
  { id: 'limit', label: 'Borrowing limit reached', message: 'You already hold the maximum number of books.' },
];

function formatMobile(mobile: string) {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (digits.length !== 10) return mobile;
  return `${digits.slice(0, 5)} ${digits.slice(5)}`;
}

function ReaderPicker({
  readers,
  value,
  onChange,
}: {
  readers: Reader[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = readers.find((reader) => String(reader.id) === value);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-[#E5D5C5] bg-[#FAF7F2] px-3 text-left text-sm text-[#3A2D27]"
      >
        <span className="min-w-0 truncate">
          {selected ? `${selected.name}${readerContact(selected) ? ` · ${readerContact(selected)}` : ''}` : 'Choose a reader'}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[#7A6150] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-auto rounded-xl border border-[#E5D5C5] bg-white py-1 shadow-lg"
        >
          {readers.map((reader) => {
            const active = String(reader.id) === value;
            return (
              <li key={reader.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onChange(String(reader.id));
                    setOpen(false);
                  }}
                  className={`flex w-full px-3 py-2.5 text-left text-sm ${
                    active ? 'bg-[#8B2323] text-white' : 'text-[#3A2D27] hover:bg-[#F6EBE3]'
                  }`}
                >
                  <span className="min-w-0 truncate">
                    {reader.name}{readerContact(reader) ? ` · ${readerContact(reader)}` : ''}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

type Reader = {
  id: number;
  name: string;
  mobile: string;
  email?: string;
  campus?: string;
  active: number;
  mustSetPin: number;
  holding: number;
};

function readerContact(reader: { email?: string; mobile?: string }) {
  const phone = reader.mobile ? formatMobile(reader.mobile) : '';
  return [reader.email, phone].filter(Boolean).join(' · ');
}

type Loan = {
  id: number;
  user_id: number;
  member_name: string;
  member_email?: string;
  member_mobile: string;
  book_name: string;
  book_code: string;
  status: string;
  booked_at?: string;
  issued_at?: string;
  due_at?: string;
  lost_at?: string;
  cancel_reason?: string;
};

type StatKey = 'readers' | 'waiting' | 'issued' | 'overdue' | 'lost';

type LoanFilter = 'all' | 'reserved' | 'issued' | 'overdue' | 'returned' | 'cancelled' | 'lost';

type ReminderRule = { id: string; when: 'before' | 'on' | 'after'; days: number };

function reminderLabel(rule: ReminderRule) {
  if (rule.when === 'on') return 'On the day the book is due';
  const noun = rule.days === 1 ? 'day' : 'days';
  if (rule.when === 'before') return `${rule.days} ${noun} before the book is due`;
  return `${rule.days} ${noun} after it is overdue`;
}

type Desk = {
  readers: number;
  waiting: number;
  issued: number;
  overdue: number;
  lost?: number;
  members: Reader[];
  openLoans: Loan[];
  loans: Loan[];
  loansLimited?: boolean;
  recent: Loan[];
  loanDays?: number;
  maxLoans?: number;
  syncedAt?: string;
  reminders?: { time?: string; rules?: ReminderRule[] };
};

function formatWhen(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

function loanBadge(loan: Loan) {
  const overdue = loan.status === 'issued' && Boolean(loan.due_at) && loan.due_at! < new Date().toISOString();
  if (overdue) return { label: 'Overdue', className: 'bg-[#8B2323] text-white' };
  if (loan.status === 'issued') return { label: 'Issued', className: 'bg-[#F6EBE3] text-[#8B2323]' };
  if (loan.status === 'reserved') return { label: 'Waiting', className: 'bg-[#F3E6C8] text-[#8A5A12]' };
  if (loan.status === 'returned') return { label: 'Returned', className: 'bg-[#E7F2EA] text-[#1D6B45]' };
  if (loan.status === 'lost') return { label: 'Lost', className: 'bg-[#3A2D27] text-white' };
  if (loan.status === 'cancelled') return { label: 'Cancelled', className: 'bg-[#F3EEEA] text-[#7A6150]' };
  return { label: loan.status, className: 'bg-[#F3EEEA] text-[#7A6150]' };
}

function LoanDetailList({
  loans,
  empty,
  busy,
  onIssue,
  onCancel,
  onReturn,
  onLost,
  onBorrowList,
}: {
  loans: Loan[];
  empty: string;
  busy: boolean;
  onIssue: (id: number) => void;
  onCancel: (loan: Loan) => void;
  onReturn: (id: number) => void;
  onLost?: (loan: Loan) => void;
  onBorrowList?: (loan: Loan) => void;
}) {
  if (loans.length === 0) return <p className="text-sm text-[#7A6150]">{empty}</p>;
  return (
    <div role="region" aria-label="Loans table, scroll horizontally for more columns" tabIndex={0} className="w-full overflow-x-auto rounded-xl border border-[#E5D5C5]">
      <table className="w-full min-w-[850px] text-left text-sm">
        <thead className="bg-[#FAF7F2] text-xs font-semibold text-[#7A6150]">
          <tr>
            <th scope="col" className="px-3 py-3">Book</th>
            <th scope="col" className="px-3 py-3">Reader</th>
            <th scope="col" className="px-3 py-3">Status</th>
            <th scope="col" className="px-3 py-3">Booked / issued</th>
            <th scope="col" className="px-3 py-3">Due</th>
            <th scope="col" className="px-3 py-3">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E5D5C5]/70">
          {loans.map((loan) => {
            const badge = loanBadge(loan);
            const contact = readerContact({ email: loan.member_email, mobile: loan.member_mobile });
            const activity = loan.status === 'reserved'
              ? formatWhen(loan.booked_at) && `Booked ${formatWhen(loan.booked_at)}`
              : loan.status === 'lost'
                ? formatWhen(loan.lost_at) && `Lost ${formatWhen(loan.lost_at)}`
                : formatWhen(loan.issued_at) && `Issued ${formatWhen(loan.issued_at)}`;
            return (
              <tr key={loan.id} className="align-top hover:bg-[#FAF7F2]/70">
                <td className="max-w-[240px] px-3 py-3">
                  <p className="font-semibold">{loan.book_name}</p>
                  {loan.book_code && <p className="mt-1 text-xs text-[#7A6150]">{loan.book_code}</p>}
                </td>
                <td className="max-w-[220px] px-3 py-3">
                  <p className="font-medium">{loan.member_name || 'Reader'}</p>
                  {contact && <p className="mt-1 break-words text-xs text-[#7A6150]">{contact}</p>}
                </td>
                <td className="px-3 py-3">
                  <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
                  {loan.status === 'cancelled' && loan.cancel_reason ? (
                    <p className="mt-1 max-w-[180px] text-xs text-[#7A6150]">{loan.cancel_reason}</p>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-xs text-[#7A6150]">{activity || '—'}</td>
                <td className={`whitespace-nowrap px-3 py-3 text-xs ${badge.label === 'Overdue' ? 'font-semibold text-[#8B2323]' : 'text-[#7A6150]'}`}>
                  {formatWhen(loan.due_at) || '—'}
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap gap-2">
                    {onBorrowList && (
                      <Button size="sm" variant="outline" className="h-8 whitespace-nowrap rounded-full" onClick={() => onBorrowList(loan)}>Borrow list</Button>
                    )}
                    {loan.status === 'reserved' && (
                      <>
                        <Button size="sm" disabled={busy} className="h-8 rounded-full bg-[#8B2323] hover:bg-[#721515]" onClick={() => onIssue(loan.id)}>Issue</Button>
                        <Button size="sm" variant="outline" disabled={busy} className="h-8 rounded-full" onClick={() => onCancel(loan)}>Cancel</Button>
                      </>
                    )}
                    {loan.status === 'issued' && (
                      <>
                        <Button size="sm" disabled={busy} className="h-8 whitespace-nowrap rounded-full bg-[#8B2323] hover:bg-[#721515]" onClick={() => onReturn(loan.id)}>Mark returned</Button>
                        {onLost && (
                          <Button size="sm" variant="outline" disabled={busy} className="h-8 whitespace-nowrap rounded-full" onClick={() => onLost(loan)}>Mark lost</Button>
                        )}
                      </>
                    )}
                    {!onBorrowList && loan.status !== 'reserved' && loan.status !== 'issued' && <span className="text-[#7A6150]">—</span>}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function LibraryDeskPage() {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [error, setError] = useState('');
  const [contact, setContact] = useState('');
  const [memberHits, setMemberHits] = useState<{ id: string; name: string; email: string }[]>([]);
  const [memberSearch, setMemberSearch] = useState<'idle' | 'loading' | 'done'>('idle');
  const [pickedMember, setPickedMember] = useState<{ id: string; name: string; email: string } | null>(null);
  const [userId, setUserId] = useState('');
  const [code, setCode] = useState('');
  const [ignoreSheet, setIgnoreSheet] = useState(false);
  const [busy, setBusy] = useState('');
  const [openStat, setOpenStat] = useState<StatKey | null>(null);
  const [loanFilter, setLoanFilter] = useState<LoanFilter>('all');
  const [loanQuery, setLoanQuery] = useState('');
  const [readerQuery, setReaderQuery] = useState('');
  const [ruleDays, setRuleDays] = useState('14');
  const [ruleBooks, setRuleBooks] = useState('3');
  const [action, setAction] = useState<'link' | 'issue' | 'rules' | null>(null);
  const [actionStep, setActionStep] = useState(0);
  const [reminders, setReminders] = useState<ReminderRule[]>([]);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderStep, setReminderStep] = useState(0);
  const [reminderWhen, setReminderWhen] = useState<'before' | 'on' | 'after' | ''>('');
  const [reminderDays, setReminderDays] = useState('7');
  const [borrowReader, setBorrowReader] = useState<{ id: number; name: string; email: string; mobile: string } | null>(null);
  const [borrowLoans, setBorrowLoans] = useState<Loan[]>([]);
  const [borrowLoading, setBorrowLoading] = useState(false);
  const [lostLoan, setLostLoan] = useState<Loan | null>(null);
  const [cancelLoan, setCancelLoan] = useState<Loan | null>(null);
  const [cancelStep, setCancelStep] = useState(0);
  const [cancelPreset, setCancelPreset] = useState('');
  const [cancelNote, setCancelNote] = useState('');
  const borrowRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const returnToSettings = useRef(false);
  const backToSettings = () => {
    if (!returnToSettings.current) return;
    returnToSettings.current = false;
    setSettingsOpen(true);
  };

  useEffect(() => {
    if (action !== 'link') return;
    const query = contact.trim();
    if (query.length < 2 || (pickedMember && pickedMember.email === query)) {
      setMemberHits([]);
      setMemberSearch('idle');
      return;
    }
    setMemberSearch('loading');
    const controller = new AbortController();
    const handle = setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(`/api/admin/library/readers?q=${encodeURIComponent(query)}`, { signal: controller.signal });
          const json = await res.json().catch(() => ({}));
          if (res.ok) setMemberHits(Array.isArray(json.members) ? json.members : []);
          setMemberSearch('done');
        } catch (error) {
          if ((error as Error).name === 'AbortError') return;
          setMemberHits([]);
          setMemberSearch('done');
        }
      })();
    }, 200);
    return () => {
      clearTimeout(handle);
      controller.abort();
    };
  }, [action, contact, pickedMember]);

  const openAction = (next: 'link' | 'issue' | 'rules') => {
    setActionStep(0);
    if (next === 'issue') {
      const readers = (desk?.members || []).filter((reader) => reader.active);
      setUserId((current) => readers.some((reader) => String(reader.id) === current) ? current : String(readers[0]?.id || ''));
      setCode('');
      setIgnoreSheet(false);
    }
    if (next === 'rules') {
      setRuleDays(String(desk?.loanDays ?? 14));
      setRuleBooks(String(desk?.maxLoans ?? 3));
    }
    setAction(next);
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/library');
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'Could not load the desk.');
        setDesk(null);
        return;
      }
      setError('');
      setDesk(json);
      setRuleDays(String(json.loanDays ?? 14));
      setRuleBooks(String(json.maxLoans ?? 3));
      setReminderTime(json.reminders?.time || '09:00');
      setReminders(Array.isArray(json.reminders?.rules) ? json.reminders.rules : []);
      setUserId((current) => current || String(json.members?.find((member: Reader) => member.active)?.id || ''));
    } catch {
      setError('Could not load the desk. Check your connection and try again.');
      setDesk(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (openStat) detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [openStat]);

  const openBorrowList = async (id: number) => {
    setBorrowLoading(true);
    setBorrowLoans([]);
    try {
      const res = await fetch(`/api/admin/library/readers/${id}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Could not load this borrow list.');
        setBorrowReader(null);
        return;
      }
      const reader = json.reader || {};
      setBorrowReader({
        id: Number(reader.id),
        name: String(reader.name || 'Reader'),
        email: String(reader.email || ''),
        mobile: String(reader.mobile || ''),
      });
      const rows = [...(json.active || []), ...(json.history || [])];
      setBorrowLoans(rows.map((loan: Loan) => ({
        ...loan,
        user_id: Number(reader.id),
        member_name: String(reader.name || ''),
        member_email: String(reader.email || ''),
        member_mobile: String(reader.mobile || ''),
      })));
      requestAnimationFrame(() => borrowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    } catch {
      toast.error('Could not load this borrow list.');
      setBorrowReader(null);
    } finally {
      setBorrowLoading(false);
    }
  };

  const openCancel = (loan: Loan) => {
    setCancelLoan(loan);
    setCancelStep(0);
    setCancelPreset('');
    setCancelNote('');
  };

  const post = async (url: string, body: unknown, success: string) => {
    setBusy(url);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'That did not work.');
        return false;
      }
      toast.success(json.message || success);
      await load();
      if (borrowReader) await openBorrowList(borrowReader.id);
      return true;
    } catch {
      toast.error('That did not work.');
      return false;
    } finally {
      setBusy('');
    }
  };

  const activeReaders = (desk?.members || []).filter((reader) => reader.active);
  const openLoans = desk?.openLoans || [];
  const readerNeedle = readerQuery.trim().toLowerCase();
  const visibleReaders = activeReaders.filter((reader) => {
    if (!readerNeedle) return true;
    const books = openLoans.filter((loan) => loan.user_id === reader.id);
    return [
      reader.name,
      reader.email,
      reader.mobile,
      reader.mobile ? formatMobile(reader.mobile) : '',
      reader.campus,
      ...books.flatMap((loan) => [loan.book_name, loan.book_code]),
    ].join(' ').toLowerCase().includes(readerNeedle);
  });
  const nowIso = new Date().toISOString();
  const waitingLoans = openLoans.filter((loan) => loan.status === 'reserved');
  const issuedLoans = openLoans.filter((loan) => loan.status === 'issued');
  const overdueLoans = issuedLoans.filter((loan) => loan.due_at && loan.due_at < nowIso);
  const lostLoans = (desk?.loans || []).filter((loan) => loan.status === 'lost');
  const filteredLoans = (desk?.loans || []).filter((loan) => {
    const overdue = loan.status === 'issued' && Boolean(loan.due_at) && loan.due_at! < nowIso;
    if (loanFilter === 'overdue' && !overdue) return false;
    if (loanFilter === 'reserved' && loan.status !== 'reserved') return false;
    if (loanFilter === 'issued' && loan.status !== 'issued') return false;
    if (loanFilter === 'returned' && loan.status !== 'returned') return false;
    if (loanFilter === 'cancelled' && loan.status !== 'cancelled') return false;
    if (loanFilter === 'lost' && loan.status !== 'lost') return false;
    const needle = loanQuery.trim().toLowerCase();
    if (!needle) return true;
    return [loan.member_name, loan.member_email, loan.member_mobile, loan.book_name, loan.book_code]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  }).sort((a, b) => {
    if (loanFilter === 'issued' || loanFilter === 'overdue') {
      return String(a.due_at || '').localeCompare(String(b.due_at || ''));
    }
    return String(b.booked_at || '').localeCompare(String(a.booked_at || ''));
  });
  const statLists: Record<StatKey, { title: string; count: number }> = {
    readers: { title: 'Active readers', count: desk?.readers ?? 0 },
    waiting: { title: 'Waiting for pickup', count: desk?.waiting ?? 0 },
    issued: { title: 'Issued now', count: desk?.issued ?? 0 },
    overdue: { title: 'Overdue', count: desk?.overdue ?? 0 },
    lost: { title: 'Lost', count: desk?.lost ?? 0 },
  };

  return (
    <div className="space-y-4 text-[#3A2D27]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Library desk</h1>
          <p className="mt-1 text-xs text-[#7A6150]">Manage readers, loans and returns.</p>
        </div>
        <div className="flex items-center gap-2">
          {desk && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 rounded-full"
              aria-label="Library settings"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings2 className="h-4 w-4" />
            </Button>
          )}
          <Button asChild variant="outline" size="sm" className="rounded-full">
            <a href="/api/admin/library/report"><Download className="mr-2 h-4 w-4" />Excel report</a>
          </Button>
        </div>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5D5C5] bg-white p-4 text-sm text-[#7A6150]">
          <p>{error}</p>
          <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
        </div>
      ) : !desk ? (
        <div className="rounded-2xl border border-[#E5D5C5] bg-white px-4 py-10" role="status" aria-live="polite">
          <div className="mx-auto flex max-w-sm flex-col items-center gap-4">
            <div className="relative flex h-14 w-14 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-2 border-[#F3EAE1]" />
              <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-[#8B2323]" />
              <BookOpenCheck className="h-6 w-6 text-[#8B2323]" />
            </div>
            <p className="text-sm font-medium text-[#7A6150]">Loading library desk…</p>
            <div className="grid w-full grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-14 animate-pulse rounded-xl bg-[#F3EAE1]"
                  style={{ animationDelay: `${item * 150}ms` }}
                />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {(Object.keys(statLists) as StatKey[]).map((key) => {
              const item = statLists[key];
              const selected = openStat === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-expanded={selected}
                  onClick={() => setOpenStat((current) => (current === key ? null : key))}
                  className={`rounded-xl border px-4 py-3 text-left transition ${
                    selected ? 'border-[#8B2323] bg-[#8B2323] text-white' : 'border-[#E5D5C5] bg-white hover:bg-[#FBE8E8]'
                  }`}
                >
                  <p className="text-2xl font-bold leading-tight">{item.count}</p>
                  <p className="text-xs">{item.title}</p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E5D5C5] bg-white p-3">
            <Button size="sm" className="rounded-full bg-[#8B2323] hover:bg-[#721515]" onClick={() => openAction('issue')}>
              <BookOpenCheck className="mr-2 h-4 w-4" /> Issue book
            </Button>
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => openAction('link')}>
              <UserPlus className="mr-2 h-4 w-4" /> Add members
            </Button>
            <span className="text-xs text-[#7A6150] sm:ml-auto">
              Shelf {desk?.syncedAt ? `updated ${new Date(desk.syncedAt).toLocaleString()}` : 'not loaded yet'}
            </span>
          </div>

          {openStat && (
            <section ref={detailRef} className="space-y-3 rounded-2xl border border-[#E5D5C5] bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold">{statLists[openStat].title}</h2>
                <button
                  type="button"
                  className="rounded-full border border-[#E5D5C5] px-3 py-1 text-sm text-[#7A6150]"
                  onClick={() => setOpenStat(null)}
                >
                  Close
                </button>
              </div>
              {openStat === 'readers' ? (
                activeReaders.length === 0 ? (
                  <p className="text-sm text-[#7A6150]">No active readers.</p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="reader-search">Search</Label>
                      <Input
                        id="reader-search"
                        value={readerQuery}
                        onChange={(event) => setReaderQuery(event.target.value)}
                        placeholder="Name, email, or mobile"
                      />
                    </div>
                    {visibleReaders.length === 0 ? (
                      <p className="text-sm text-[#7A6150]">No readers match that search.</p>
                    ) : (
                      <div role="region" aria-label="Active readers table, scroll horizontally for more columns" tabIndex={0} className="w-full overflow-x-auto rounded-xl border border-[#E5D5C5]">
                        <table className="w-full min-w-[700px] text-left text-sm">
                          <thead className="bg-[#FAF7F2] text-xs font-semibold text-[#7A6150]">
                            <tr>
                              <th scope="col" className="px-3 py-3">Reader</th>
                              <th scope="col" className="px-3 py-3">Contact</th>
                              <th scope="col" className="px-3 py-3">Books</th>
                              <th scope="col" className="px-3 py-3">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E5D5C5]/70">
                            {visibleReaders.map((reader) => {
                              const books = openLoans.filter((loan) => loan.user_id === reader.id);
                              return (
                                <tr key={reader.id} className="align-top hover:bg-[#FAF7F2]/70">
                                  <td className="px-3 py-3">
                                    <p className="font-semibold">{reader.name}</p>
                                    {reader.campus && <p className="mt-1 text-xs text-[#7A6150]">{reader.campus}</p>}
                                  </td>
                                  <td className="max-w-[220px] break-words px-3 py-3 text-xs text-[#7A6150]">{readerContact(reader) || '—'}</td>
                                  <td className="px-3 py-3">
                                    {books.length === 0 ? <span className="text-xs text-[#7A6150]">No books out</span> : (
                                      <ul className="space-y-2">
                                        {books.map((loan) => (
                                          <li key={loan.id}>
                                            <span className="font-medium">{loan.book_name}</span>
                                            <p className="text-xs text-[#7A6150]">
                                              {loan.book_code ? `${loan.book_code} · ` : ''}{loan.status === 'reserved' ? 'Waiting for pickup' : `Due ${formatWhen(loan.due_at) || '—'}`}
                                            </p>
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </td>
                                  <td className="px-3 py-3">
                                    <Button size="sm" variant="outline" className="h-8 whitespace-nowrap rounded-full" onClick={() => void openBorrowList(reader.id)}>Borrow list</Button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )
              ) : (
                <LoanDetailList
                  loans={openStat === 'waiting' ? waitingLoans : openStat === 'overdue' ? overdueLoans : openStat === 'lost' ? lostLoans : issuedLoans}
                  empty={
                    openStat === 'waiting'
                      ? 'No books are waiting for pickup.'
                      : openStat === 'overdue'
                        ? 'No books are overdue.'
                        : openStat === 'lost'
                          ? 'No books have been marked lost.'
                          : 'No books are issued right now.'
                  }
                  busy={busy !== ''}
                  onIssue={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'issue' }, 'Issued')}
                  onCancel={openCancel}
                  onReturn={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'return' }, 'Returned')}
                  onLost={setLostLoan}
                  onBorrowList={(loan) => void openBorrowList(loan.user_id)}
                />
              )}
            </section>
          )}
          <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
            <DialogContent className={adminStepDialogClass}>
              <DialogTitle className="pr-8">Library settings</DialogTitle>
              <div className="space-y-3">
                <h2 className="text-sm font-semibold">Loan rules</h2>
                <p className="text-sm text-[#7A6150]">
                  A book is due after {desk.loanDays === 1 ? '1 day' : `${desk.loanDays ?? 14} days`}. A reader may hold {desk.maxLoans === 1 ? '1 book' : `${desk.maxLoans ?? 3} books`}.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => {
                    returnToSettings.current = true;
                    setSettingsOpen(false);
                    window.setTimeout(() => openAction('rules'), 0);
                  }}
                >
                  Edit loan rules
                </Button>
              </div>
              <div className="space-y-3 border-t border-[#E5D5C5] pt-4">
                <h2 className="text-sm font-semibold">Return reminders <span className="ml-1 text-xs font-normal text-[#7A6150]">{reminders.length} configured</span></h2>
            <p className="text-sm text-[#7A6150]">
              A reminder is sent only while the book is still out. It goes out on the day you choose, at this time.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="reminder-time">Send at</Label>
                <Input
                  id="reminder-time"
                  type="time"
                  value={reminderTime}
                  onChange={(event) => setReminderTime(event.target.value)}
                  className="w-36"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={busy !== ''}
                className="rounded-full"
                onClick={() => void post('/api/admin/library/settings', { reminders: { time: reminderTime, rules: reminders } }, 'Reminder time saved')}
              >
                Save time
              </Button>
            </div>
            {reminders.length === 0 ? (
              <p className="text-sm text-[#7A6150]">No reminders yet. Add one for a week before, 15 days before, the due date, or any number of days overdue.</p>
            ) : (
              <ul className="space-y-2">
                {reminders.map((rule) => (
                  <li key={rule.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E5D5C5] px-3 py-2">
                    <span className="text-sm text-[#3A2D27]">{reminderLabel(rule)}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-8 rounded-full text-[#8B2323]"
                      disabled={busy !== ''}
                      onClick={() => void post(
                        '/api/admin/library/settings',
                        { reminders: { time: reminderTime, rules: reminders.filter((item) => item.id !== rule.id) } },
                        'Reminder removed',
                      )}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <Button
              type="button"
              className="rounded-full bg-[#8B2323] hover:bg-[#721515]"
              onClick={() => {
                returnToSettings.current = true;
                setReminderWhen('');
                setReminderDays('7');
                setReminderStep(0);
                setSettingsOpen(false);
                window.setTimeout(() => setReminderOpen(true), 0);
              }}
            >
              Add reminder
            </Button>
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={reminderOpen} onOpenChange={(open) => { setReminderOpen(open); if (!open) backToSettings(); }}>
            <DialogContent className={adminStepDialogClass}>
              <DialogTitle className="sr-only">Add a return reminder</DialogTitle>
              {reminderStep === 0 ? (
                <div className="space-y-3">
                  <AdminStepHeader
                    title="When should this reminder go out?"
                    stepIndex={0}
                    stepCount={reminderWhen === 'before' || reminderWhen === 'after' ? 2 : 1}
                  />
                  <div className="space-y-2">
                    <AdminStepOption
                      selected={reminderWhen === 'before'}
                      title="Before the due date"
                      description="A week before, 15 days before, or any number of days you choose."
                      onClick={() => setReminderWhen('before')}
                    />
                    <AdminStepOption
                      selected={reminderWhen === 'on'}
                      title="On the due date"
                      description="The day the book is due, if it has not been returned."
                      onClick={() => setReminderWhen('on')}
                    />
                    <AdminStepOption
                      selected={reminderWhen === 'after'}
                      title="After it is overdue"
                      description="Any number of days after the due date, while the book is still out."
                      onClick={() => setReminderWhen('after')}
                    />
                  </div>
                  <AdminStepFooter
                    stepIndex={0}
                    isLast={reminderWhen === 'on'}
                    ready={reminderWhen !== ''}
                    busy={busy !== ''}
                    lastLabel="Add reminder"
                    onBack={() => { setReminderOpen(false); backToSettings(); }}
                    onNext={() => {
                      if (reminderWhen === 'on') {
                        void post('/api/admin/library/settings', {
                          reminders: {
                            time: reminderTime,
                            rules: [...reminders, { id: crypto.randomUUID().replace(/-/g, '').slice(0, 12), when: 'on', days: 0 }],
                          },
                        }, 'Reminder added').then((ok) => {
                          if (ok) { setReminderOpen(false); backToSettings(); }
                        });
                        return;
                      }
                      setReminderStep(1);
                    }}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <AdminStepHeader
                    title={reminderWhen === 'before' ? 'How many days before it is due?' : 'How many days after it is overdue?'}
                    stepIndex={1}
                    stepCount={2}
                    hint="From 1 to 180 days"
                  />
                  <div className="space-y-1.5">
                    <Label htmlFor="reminder-days">Days</Label>
                    <Input
                      id="reminder-days"
                      type="number"
                      min={1}
                      max={180}
                      value={reminderDays}
                      onChange={(event) => setReminderDays(event.target.value)}
                    />
                  </div>
                  <AdminStepFooter
                    stepIndex={1}
                    isLast
                    ready={Number.isInteger(Number(reminderDays)) && Number(reminderDays) >= 1 && Number(reminderDays) <= 180}
                    busy={busy !== ''}
                    lastLabel="Add reminder"
                    onBack={() => setReminderStep(0)}
                    onNext={() => {
                      const days = Number(reminderDays);
                      void post('/api/admin/library/settings', {
                        reminders: {
                          time: reminderTime,
                          rules: [...reminders, {
                            id: crypto.randomUUID().replace(/-/g, '').slice(0, 12),
                            when: reminderWhen,
                            days,
                          }],
                        },
                      }, 'Reminder added').then((ok) => {
                        if (ok) { setReminderOpen(false); backToSettings(); }
                      });
                    }}
                  />
                </div>
              )}
            </DialogContent>
          </Dialog>

          {(borrowReader || borrowLoading) && (
            <section ref={borrowRef} className="space-y-3 rounded-2xl border border-[#E5D5C5] bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">{borrowReader ? `${borrowReader.name}’s borrow list` : 'Borrow list'}</h2>
                  {borrowReader ? (
                    <p className="text-sm text-[#7A6150]">
                      {[borrowReader.email, borrowReader.mobile ? formatMobile(borrowReader.mobile) : ''].filter(Boolean).join(' · ') || 'No email or mobile on file'}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="rounded-full border border-[#E5D5C5] px-3 py-1 text-sm text-[#7A6150]"
                  onClick={() => {
                    setBorrowReader(null);
                    setBorrowLoans([]);
                  }}
                >
                  Close
                </button>
              </div>
              {borrowLoading ? (
                <p className="text-sm text-[#7A6150]">Loading borrow list…</p>
              ) : (
                <LoanDetailList
                  loans={borrowLoans}
                  empty="This reader has not borrowed a book yet."
                  busy={busy !== ''}
                  onIssue={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'issue' }, 'Issued')}
                  onCancel={openCancel}
                  onReturn={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'return' }, 'Returned')}
                  onLost={setLostLoan}
                />
              )}
            </section>
          )}

          <section className="space-y-3 rounded-2xl border border-[#E5D5C5] bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Loans</h2>
              <span className="text-xs text-[#7A6150]">{filteredLoans.length} shown</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {([
                ['all', 'All'],
                ['reserved', 'Waiting'],
                ['issued', 'Issued'],
                ['overdue', 'Overdue'],
                ['returned', 'Returned'],
                ['lost', 'Lost'],
                ['cancelled', 'Cancelled'],
              ] as [LoanFilter, string][]).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setLoanFilter(value)}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                    loanFilter === value
                      ? 'bg-[#8B2323] text-white'
                      : 'border border-[#E5D5C5] bg-[#FAF7F2] text-[#3A2D27]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label>Search</Label>
              <Input
                value={loanQuery}
                onChange={(event) => setLoanQuery(event.target.value)}
                placeholder="Name, mobile, book, or code"
              />
            </div>
            {desk?.loansLimited ? (
              <p className="text-xs text-[#7A6150]">Showing the latest 300. The Excel report has the full history.</p>
            ) : null}
            <LoanDetailList
              loans={filteredLoans}
              empty="No loans in this list."
              busy={busy !== ''}
              onIssue={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'issue' }, 'Issued')}
              onCancel={openCancel}
              onReturn={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'return' }, 'Returned')}
              onLost={setLostLoan}
              onBorrowList={(loan) => void openBorrowList(loan.user_id)}
            />
          </section>
        </>
      )}
      <Dialog open={action !== null} onOpenChange={(open) => { if (!open) { setAction(null); backToSettings(); } }}>
        <DialogContent className={adminStepDialogClass}>
          <DialogTitle className="sr-only">
            {action === 'link' ? 'Add a member' : action === 'issue' ? 'Issue a book' : 'Edit loan rules'}
          </DialogTitle>
          {action === 'link' && (
            <div className="space-y-3">
              <AdminStepHeader title="Which member would you like to add?" stepIndex={0} stepCount={1} hint="Search by name or email" />
              <Label htmlFor="library-email">Name or email</Label>
              <Input
                id="library-email"
                autoComplete="off"
                value={contact}
                onChange={(event) => {
                  setContact(event.target.value);
                  setPickedMember(null);
                }}
                placeholder="Start typing a name or email"
              />
              {pickedMember && pickedMember.email === contact.trim() ? (
                <p className="rounded-xl bg-[#FAF7F2] px-3 py-2 text-sm text-[#3A2D27]">
                  {pickedMember.name} · {pickedMember.email}
                </p>
              ) : memberHits.length > 0 ? (
                <ul className="max-h-48 overflow-auto rounded-xl border border-[#E5D5C5] bg-white py-1">
                  {memberHits.map((member) => (
                    <li key={member.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setContact(member.email);
                          setPickedMember(member);
                          setMemberHits([]);
                        }}
                        className="flex w-full flex-col px-3 py-2 text-left hover:bg-[#F6EBE3]"
                      >
                        <span className="text-sm font-medium text-[#3A2D27]">{member.name || member.email}</span>
                        <span className="text-xs text-[#7A6150]">{member.email}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : memberSearch === 'done' && contact.trim().length >= 2 ? (
                <p className="text-xs text-[#7A6150]">No matching member.</p>
              ) : null}
              <AdminStepFooter stepIndex={0} isLast ready={/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((pickedMember?.email || contact).trim())} busy={busy !== ''} lastLabel="Add member"
                onBack={() => setAction(null)}
                onNext={() => {
                  const email = (pickedMember?.email || contact).trim();
                  void post('/api/admin/library/readers', { email }, 'Member added').then((ok) => {
                    if (ok) { setContact(''); setPickedMember(null); setMemberHits([]); setMemberSearch('idle'); setAction(null); }
                  });
                }}
              />
            </div>
          )}
          {action === 'issue' && activeReaders.length === 0 && (
            <div className="space-y-4">
              <AdminStepHeader title="Issue a book" stepIndex={0} stepCount={1} />
              <p className="text-sm text-[#7A6150]">Add a member before issuing a book.</p>
              <Button className="rounded-full bg-[#8B2323] hover:bg-[#721515]" onClick={() => openAction('link')}>Add members</Button>
            </div>
          )}
          {action === 'issue' && activeReaders.length > 0 && (() => {
            const chooseReader = activeReaders.length > 1;
            const stage = chooseReader ? actionStep : actionStep + 1;
            const count = chooseReader ? 3 : 2;
            return (
              <div className="space-y-3">
                <AdminStepHeader
                  title={stage === 0 ? 'Who is borrowing?' : stage === 1 ? 'What is the book code?' : 'Check book availability'}
                  stepIndex={actionStep}
                  stepCount={count}
                  hint={stage > 0 ? activeReaders.find((reader) => String(reader.id) === userId)?.name : undefined}
                />
                {stage === 0 && <ReaderPicker readers={activeReaders} value={userId} onChange={setUserId} />}
                {stage === 1 && <Input aria-label="Book code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="AP1001" />}
                {stage === 2 && (
                  <div className="space-y-2">
                    <p className="text-sm text-[#7A6150]">Book code: {code.trim()}</p>
                    <AdminStepOption selected={!ignoreSheet} title="Check the public shelf list" description="Only issue if the list says the book is available." onClick={() => setIgnoreSheet(false)} />
                    <AdminStepOption selected={ignoreSheet} title="Issue anyway" description="Allow issuing even if the public list says unavailable." onClick={() => setIgnoreSheet(true)} />
                  </div>
                )}
                <AdminStepFooter
                  stepIndex={actionStep} isLast={stage === 2} busy={busy !== ''}
                  ready={stage === 0 ? activeReaders.some((reader) => String(reader.id) === userId) : stage === 1 ? Boolean(code.trim()) : true}
                  lastLabel="Issue book" onBack={() => setActionStep((step) => step - 1)}
                  onNext={() => {
                    if (stage !== 2) { setActionStep((step) => step + 1); return; }
                    void post('/api/admin/library/issue', { userId: Number(userId), code: code.trim(), ignoreSheet }, 'Book issued').then((ok) => {
                      if (ok) { setCode(''); setIgnoreSheet(false); setAction(null); }
                    });
                  }}
                />
              </div>
            );
          })()}
          {action === 'rules' && (() => {
            const days = Number(ruleDays);
            const books = Number(ruleBooks);
            const daysReady = Number.isInteger(days) && days >= 1 && days <= 90;
            const booksReady = Number.isInteger(books) && books >= 1 && books <= 20;
            return (
              <div className="space-y-3">
                <AdminStepHeader
                  title={actionStep === 0 ? 'How many days before a book is due?' : actionStep === 1 ? 'How many books may a reader hold?' : 'Save these loan rules?'}
                  stepIndex={actionStep}
                  stepCount={3}
                  hint={actionStep === 0 ? 'Applies to new bookings and loans' : actionStep === 1 ? `Loan period: ${ruleDays} days` : 'Check these before saving'}
                />
                {actionStep === 0 && (
                  <Input aria-label="Days before a book is due" type="number" min={1} max={90} value={ruleDays} onChange={(event) => setRuleDays(event.target.value)} />
                )}
                {actionStep === 1 && (
                  <Input aria-label="Books a reader may hold" type="number" min={1} max={20} value={ruleBooks} onChange={(event) => setRuleBooks(event.target.value)} />
                )}
                {actionStep === 2 && (
                  <div className="space-y-2 text-sm text-[#7A6150]">
                    <p>A book is due after <span className="font-semibold text-[#3A2D27]">{days === 1 ? '1 day' : `${days} days`}</span>.</p>
                    <p>A reader may hold <span className="font-semibold text-[#3A2D27]">{books === 1 ? '1 book' : `${books} books`}</span> at a time.</p>
                  </div>
                )}
                <AdminStepFooter
                  stepIndex={actionStep}
                  isLast={actionStep === 2}
                  busy={busy !== ''}
                  ready={actionStep === 0 ? daysReady : actionStep === 1 ? booksReady : daysReady && booksReady}
                  lastLabel="Save rules"
                  onBack={() => setActionStep((step) => Math.max(0, step - 1))}
                  onNext={() => {
                    if (actionStep < 2) { setActionStep((step) => step + 1); return; }
                    void post('/api/admin/library/settings', { loanDays: days, maxLoans: books }, 'Rules saved').then((ok) => {
                      if (ok) { setAction(null); backToSettings(); }
                    });
                  }}
                />
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
      <Dialog
        open={cancelLoan !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCancelLoan(null);
            setCancelStep(0);
            setCancelPreset('');
            setCancelNote('');
          }
        }}
      >
        <DialogContent className={adminStepDialogClass}>
          {cancelLoan && (() => {
            const custom = cancelPreset === 'custom';
            const stepCount = custom ? 3 : 2;
            const preset = CANCEL_PRESETS.find((item) => item.id === cancelPreset);
            const reason = custom ? cancelNote.trim() : preset?.message || '';
            const confirmStep = stepCount - 1;
            return (
              <div className="space-y-3">
                <DialogTitle className="sr-only">Cancel this request</DialogTitle>
                <AdminStepHeader
                  title={
                    cancelStep === 0
                      ? 'Why cancel this request?'
                      : cancelStep === 1 && custom
                        ? 'What should the borrower be told?'
                        : 'Send this cancellation?'
                  }
                  stepIndex={cancelStep}
                  stepCount={stepCount}
                  hint={cancelLoan.book_name}
                />
                {cancelStep === 0 && (
                  <div className="space-y-2">
                    {CANCEL_PRESETS.map((item) => (
                      <AdminStepOption
                        key={item.id}
                        selected={cancelPreset === item.id}
                        title={item.label}
                        description={item.message}
                        onClick={() => {
                          setCancelPreset(item.id);
                          setCancelNote('');
                        }}
                      />
                    ))}
                    <AdminStepOption
                      selected={cancelPreset === 'custom'}
                      title="Write a message"
                      description="Type the reason the borrower should see."
                      onClick={() => setCancelPreset('custom')}
                    />
                  </div>
                )}
                {cancelStep === 1 && custom && (
                  <textarea
                    value={cancelNote}
                    onChange={(event) => setCancelNote(event.target.value.slice(0, 240))}
                    rows={4}
                    maxLength={240}
                    placeholder="Tell the borrower why this request was cancelled"
                    className="w-full rounded-xl border border-[#8B2323] bg-white px-3 py-2 text-sm text-[#3A2D27] outline-none ring-2 ring-[#8B2323] ring-offset-2"
                  />
                )}
                {cancelStep === confirmStep && (
                  <p className="rounded-xl bg-[#FAF7F2] px-3 py-3 text-sm leading-relaxed text-[#3A2D27]">
                    {cancelLoan.member_name || 'The borrower'} will be told: {cancelLoan.book_name} has been cancelled. {reason}
                  </p>
                )}
                <AdminStepFooter
                  stepIndex={cancelStep}
                  isLast={cancelStep === confirmStep}
                  busy={busy !== ''}
                  ready={cancelStep === 0 ? Boolean(cancelPreset) : cancelStep === 1 && custom ? cancelNote.trim().length >= 3 : Boolean(reason)}
                  lastLabel="Cancel request"
                  busyLabel="Cancelling..."
                  onBack={() => setCancelStep((step) => Math.max(0, step - 1))}
                  onNext={() => {
                    if (cancelStep < confirmStep) {
                      setCancelStep((step) => step + 1);
                      return;
                    }
                    void post(
                      `/api/admin/library/loans/${cancelLoan.id}`,
                      { action: 'cancel', reason },
                      'Cancelled',
                    ).then((ok) => {
                      if (!ok) return;
                      setCancelLoan(null);
                      setCancelStep(0);
                      setCancelPreset('');
                      setCancelNote('');
                    });
                  }}
                />
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
      <Dialog open={lostLoan !== null} onOpenChange={(open) => { if (!open) setLostLoan(null); }}>
        <DialogContent className="max-w-md">
          <DialogTitle>Mark this book lost?</DialogTitle>
          {lostLoan && (
            <div className="space-y-4">
              <p className="text-sm text-[#7A6150]">
                <span className="font-semibold text-[#3A2D27]">{lostLoan.book_name}</span>
                {lostLoan.member_name ? ` was issued to ${lostLoan.member_name}` : ' is currently issued'}.
                Marking it lost closes the loan and stops return reminders. This copy stays off the shelf, and the reader can borrow other books.
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" className="rounded-full" onClick={() => setLostLoan(null)}>Cancel</Button>
                <Button
                  type="button"
                  className="rounded-full bg-[#8B2323] hover:bg-[#721515]"
                  disabled={busy !== ''}
                  onClick={() => {
                    const loan = lostLoan;
                    void post(`/api/admin/library/loans/${loan.id}`, { action: 'lost' }, 'Marked lost').then((ok) => {
                      if (ok) setLostLoan(null);
                    });
                  }}
                >
                  Mark lost
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
