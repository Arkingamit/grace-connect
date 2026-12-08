'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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
};

type StatKey = 'readers' | 'waiting' | 'issued' | 'overdue';

type LoanFilter = 'all' | 'reserved' | 'issued' | 'overdue' | 'returned' | 'cancelled';

type Desk = {
  readers: number;
  waiting: number;
  issued: number;
  overdue: number;
  members: Reader[];
  openLoans: Loan[];
  loans: Loan[];
  loansLimited?: boolean;
  recent: Loan[];
  loanDays?: number;
  maxLoans?: number;
  syncedAt?: string;
};

function formatWhen(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

function Fact({ label, value, emphasis = false }: { label: string; value?: string; emphasis?: boolean }) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A59D94]">{label}</p>
      <p className={`mt-0.5 break-all text-sm ${emphasis ? 'font-semibold text-[#8B2323]' : 'text-[#3A2D27]'}`}>{value}</p>
    </div>
  );
}

function loanBadge(loan: Loan) {
  const overdue = loan.status === 'issued' && Boolean(loan.due_at) && loan.due_at! < new Date().toISOString();
  if (overdue) return { label: 'Overdue', className: 'bg-[#8B2323] text-white' };
  if (loan.status === 'issued') return { label: 'Issued', className: 'bg-[#F6EBE3] text-[#8B2323]' };
  if (loan.status === 'reserved') return { label: 'Waiting', className: 'bg-[#F3E6C8] text-[#8A5A12]' };
  if (loan.status === 'returned') return { label: 'Returned', className: 'bg-[#E7F2EA] text-[#1D6B45]' };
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
  onBorrowList,
}: {
  loans: Loan[];
  empty: string;
  busy: boolean;
  onIssue: (id: number) => void;
  onCancel: (id: number) => void;
  onReturn: (id: number) => void;
  onBorrowList?: (loan: Loan) => void;
}) {
  if (loans.length === 0) return <p className="text-sm text-[#7A6150]">{empty}</p>;
  return (
    <div className="space-y-3">
      {loans.map((loan) => {
        const badge = loanBadge(loan);
        const phone = loan.member_mobile ? formatMobile(loan.member_mobile) : '';
        const overdue = badge.label === 'Overdue';
        return (
          <article key={loan.id} className="rounded-2xl bg-[#FAF7F2] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold leading-snug">{loan.member_name || 'Reader'}</h3>
                {onBorrowList ? (
                  <button
                    type="button"
                    className="mt-1 text-sm font-semibold text-[#8B2323]"
                    onClick={() => onBorrowList(loan)}
                  >
                    Borrow list
                  </button>
                ) : null}
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Fact label="Email" value={loan.member_email} />
              <Fact label="Mobile" value={phone} />
            </div>
            <div className="mt-3 rounded-xl bg-white px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A59D94]">Book</p>
              <div className="mt-1 flex items-start justify-between gap-3">
                <p className="font-semibold leading-snug">{loan.book_name}</p>
                {loan.book_code ? (
                  <span className="shrink-0 rounded-full bg-[#F6EBE3] px-2.5 py-0.5 text-xs font-semibold text-[#8B2323]">
                    {loan.book_code}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {loan.status === 'reserved' ? (
                <Fact label="Booked" value={formatWhen(loan.booked_at)} />
              ) : (
                <Fact label="Issued" value={formatWhen(loan.issued_at)} />
              )}
              <Fact label="Due" value={formatWhen(loan.due_at)} emphasis={overdue} />
            </div>
            {loan.status === 'reserved' || loan.status === 'issued' ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {loan.status === 'reserved' && (
                  <>
                    <Button size="sm" disabled={busy} className="rounded-full bg-[#8B2323] hover:bg-[#721515]" onClick={() => onIssue(loan.id)}>
                      Issue
                    </Button>
                    <Button size="sm" variant="outline" disabled={busy} className="rounded-full" onClick={() => onCancel(loan.id)}>
                      Cancel
                    </Button>
                  </>
                )}
                {loan.status === 'issued' && (
                  <Button size="sm" disabled={busy} className="rounded-full bg-[#8B2323] hover:bg-[#721515]" onClick={() => onReturn(loan.id)}>
                    Mark returned
                  </Button>
                )}
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

export default function LibraryDeskPage() {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [error, setError] = useState('');
  const [contact, setContact] = useState('');
  const [userId, setUserId] = useState('');
  const [code, setCode] = useState('');
  const [ignoreSheet, setIgnoreSheet] = useState(false);
  const [busy, setBusy] = useState('');
  const [openStat, setOpenStat] = useState<StatKey | null>(null);
  const [loanFilter, setLoanFilter] = useState<LoanFilter>('all');
  const [loanQuery, setLoanQuery] = useState('');
  const [ruleDays, setRuleDays] = useState('14');
  const [ruleBooks, setRuleBooks] = useState('3');
  const [borrowReader, setBorrowReader] = useState<{ id: number; name: string; email: string; mobile: string } | null>(null);
  const [borrowLoans, setBorrowLoans] = useState<Loan[]>([]);
  const [borrowLoading, setBorrowLoading] = useState(false);
  const borrowRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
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
    setUserId((current) => current || String(json.members?.find((member: Reader) => member.active)?.id || ''));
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
  const nowIso = new Date().toISOString();
  const waitingLoans = openLoans.filter((loan) => loan.status === 'reserved');
  const issuedLoans = openLoans.filter((loan) => loan.status === 'issued');
  const overdueLoans = issuedLoans.filter((loan) => loan.due_at && loan.due_at < nowIso);
  const filteredLoans = (desk?.loans || []).filter((loan) => {
    const overdue = loan.status === 'issued' && Boolean(loan.due_at) && loan.due_at! < nowIso;
    if (loanFilter === 'overdue' && !overdue) return false;
    if (loanFilter === 'reserved' && loan.status !== 'reserved') return false;
    if (loanFilter === 'issued' && loan.status !== 'issued') return false;
    if (loanFilter === 'returned' && loan.status !== 'returned') return false;
    if (loanFilter === 'cancelled' && loan.status !== 'cancelled') return false;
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
  };

  return (
    <div className="space-y-5 text-[#3A2D27]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Library desk</h1>
          <p className="mt-1 text-sm text-[#7A6150]">
            Link a member with the email or mobile number on their Grace Connect profile.
          </p>
        </div>
        <a href="/api/admin/library/report">
          <Button className="rounded-full bg-[#8B2323] hover:bg-[#721515]">Download Excel report</Button>
        </a>
      </div>

      {error ? (
        <p className="rounded-2xl border border-[#E5D5C5] bg-white p-4 text-sm text-[#7A6150]">{error}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {(Object.keys(statLists) as StatKey[]).map((key) => {
              const item = statLists[key];
              const selected = openStat === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setOpenStat((current) => (current === key ? null : key))}
                  className={`rounded-2xl bg-[#8B2323] px-4 py-5 text-left text-white transition hover:bg-[#721515] ${
                    selected ? 'ring-2 ring-[#E3A244] ring-offset-2' : ''
                  }`}
                >
                  <p className="text-3xl font-bold">{item.count}</p>
                  <p className="text-sm">{item.title}</p>
                </button>
              );
            })}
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
                  <div className="space-y-3">
                    {activeReaders.map((reader) => {
                      const books = openLoans.filter((loan) => loan.user_id === reader.id);
                      const phone = reader.mobile ? formatMobile(reader.mobile) : '';
                      return (
                        <article key={reader.id} className="rounded-2xl bg-[#FAF7F2] p-4">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-base font-bold leading-snug">{reader.name}</h3>
                            <button
                              type="button"
                              className="shrink-0 rounded-full bg-[#8B2323] px-3 py-1.5 text-xs font-semibold text-white"
                              onClick={() => void openBorrowList(reader.id)}
                            >
                              Borrow list
                            </button>
                          </div>
                          {reader.campus ? <p className="mt-0.5 text-sm text-[#7A6150]">{reader.campus}</p> : null}
                          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <Fact label="Email" value={reader.email} />
                            <Fact label="Mobile" value={phone} />
                          </div>
                          <div className="mt-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#A59D94]">Books</p>
                            {books.length === 0 ? (
                              <p className="mt-1 text-sm text-[#7A6150]">No books out</p>
                            ) : (
                              <ul className="mt-2 space-y-2">
                                {books.map((loan) => (
                                  <li key={loan.id} className="flex items-start justify-between gap-3 rounded-xl bg-white px-3 py-2.5">
                                    <div className="min-w-0">
                                      <p className="font-semibold leading-snug">{loan.book_name}</p>
                                      <p className="text-xs text-[#7A6150]">
                                        {loan.status === 'reserved' ? 'Waiting for pickup' : `Due ${formatWhen(loan.due_at)}`}
                                      </p>
                                    </div>
                                    {loan.book_code ? (
                                      <span className="shrink-0 rounded-full bg-[#F6EBE3] px-2.5 py-0.5 text-xs font-semibold text-[#8B2323]">
                                        {loan.book_code}
                                      </span>
                                    ) : null}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )
              ) : (
                <LoanDetailList
                  loans={openStat === 'waiting' ? waitingLoans : openStat === 'overdue' ? overdueLoans : issuedLoans}
                  empty={
                    openStat === 'waiting'
                      ? 'No books are waiting for pickup.'
                      : openStat === 'overdue'
                        ? 'No books are overdue.'
                        : 'No books are issued right now.'
                  }
                  busy={busy !== ''}
                  onIssue={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'issue' }, 'Issued')}
                  onCancel={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'cancel' }, 'Cancelled')}
                  onReturn={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'return' }, 'Returned')}
                  onBorrowList={(loan) => void openBorrowList(loan.user_id)}
                />
              )}
            </section>
          )}
          <p className="text-xs text-[#7A6150]">
            Shelf list {desk?.syncedAt ? `updated ${new Date(desk.syncedAt).toLocaleString()}` : 'not loaded yet'}.
          </p>

          <form
            className="space-y-3 rounded-2xl border border-[#E5D5C5] bg-white p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void post('/api/admin/library/settings', { loanDays: Number(ruleDays), maxLoans: Number(ruleBooks) }, 'Rules saved');
            }}
          >
            <h2 className="text-lg font-bold">Loan rules</h2>
            <p className="text-sm text-[#7A6150]">These apply to new bookings and newly issued books.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Days before a book is due</Label>
                <Input
                  type="number"
                  min={1}
                  max={90}
                  value={ruleDays}
                  onChange={(event) => setRuleDays(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Books a reader may hold</Label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={ruleBooks}
                  onChange={(event) => setRuleBooks(event.target.value)}
                  required
                />
              </div>
            </div>
            <Button type="submit" disabled={busy !== ''} className="rounded-full bg-[#8B2323] hover:bg-[#721515]">
              Save rules
            </Button>
          </form>

          <div className="grid gap-4 lg:grid-cols-2">
            <form
              className="space-y-3 rounded-2xl border border-[#E5D5C5] bg-white p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void post('/api/admin/library/readers', { contact }, 'Member linked').then((ok) => {
                  if (ok) setContact('');
                });
              }}
            >
              <h2 className="text-lg font-bold">Link a member</h2>
              <div className="space-y-1.5">
                <Label>Email or mobile number</Label>
                <Input
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                  placeholder="name@email.com or 98765 43210"
                  required
                />
              </div>
              <Button type="submit" disabled={busy !== ''} className="rounded-full bg-[#8B2323] hover:bg-[#721515]">
                Link member
              </Button>
            </form>

            <form
              className="relative z-10 min-w-0 space-y-3 rounded-2xl border border-[#E5D5C5] bg-white p-4"
              onSubmit={(event) => {
                event.preventDefault();
                void post('/api/admin/library/issue', { userId: Number(userId), code, ignoreSheet }, 'Book issued').then((ok) => {
                  if (ok) {
                    setCode('');
                    setIgnoreSheet(false);
                  }
                });
              }}
            >
              <h2 className="text-lg font-bold">Issue a book now</h2>
              {activeReaders.length === 0 ? (
                <p className="text-sm text-[#7A6150]">Link a member before issuing a book.</p>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label>Reader</Label>
                    <ReaderPicker readers={activeReaders} value={userId} onChange={setUserId} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Book code</Label>
                    <Input value={code} onChange={(event) => setCode(event.target.value)} placeholder="AP1001" required />
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={ignoreSheet} onChange={(event) => setIgnoreSheet(event.target.checked)} />
                    Issue even if the public list says unavailable
                  </label>
                  <Button type="submit" disabled={busy !== ''} className="rounded-full bg-[#8B2323] hover:bg-[#721515]">
                    Issue book
                  </Button>
                </>
              )}
            </form>
          </div>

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
                  onCancel={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'cancel' }, 'Cancelled')}
                  onReturn={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'return' }, 'Returned')}
                />
              )}
            </section>
          )}

          <section className="space-y-3 rounded-2xl border border-[#E5D5C5] bg-white p-4">
            <h2 className="text-lg font-bold">Loans</h2>
            <div className="flex flex-wrap gap-2">
              {([
                ['all', 'All'],
                ['reserved', 'Waiting'],
                ['issued', 'Issued'],
                ['overdue', 'Overdue'],
                ['returned', 'Returned'],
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
              onCancel={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'cancel' }, 'Cancelled')}
              onReturn={(id) => void post(`/api/admin/library/loans/${id}`, { action: 'return' }, 'Returned')}
              onBorrowList={(loan) => void openBorrowList(loan.user_id)}
            />
          </section>
        </>
      )}
    </div>
  );
}
