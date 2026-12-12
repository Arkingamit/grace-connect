import crypto from 'crypto';
import mongoose from 'mongoose';
import Campus from '@/models/Campus';
import User from '@/models/User';
import {
  connectLibraryDb,
  isLibraryConfigured,
  libraryCollection,
  libraryGetSetting,
  libraryNextId,
  librarySetSetting,
  plainDoc,
} from '@/lib/library-db';
import { getLibraryReminders } from '@/lib/library-reminders';

const OPEN = ['reserved', 'issued'] as const;
const OCCUPIED = ['reserved', 'issued', 'lost'] as const;
const STARTER_CODE = '1234';
const DEFAULT_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vRT45VhFCJw-IFOnXwaQX_7OLpgnyiJ9-Wr8MgPWNE7v-a6JZQhkHqPaTdNab4wdw/pub?output=csv';

export class LibraryError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type LibraryReader = {
  id: number;
  name: string;
  mobile: string;
  email: string;
  memberId: string;
  role: string;
  active: number;
};

export type ShelfBook = {
  id: string;
  section: string;
  name: string;
  author?: string;
  publication?: string;
  code?: string;
  copies: number;
  sheet_available: number;
  state: 'available' | 'mine' | 'unavailable' | 'held';
  label: string;
  free: number;
  loanId?: number;
  loanStatus?: 'reserved' | 'issued';
};

function normalizeMobile(input: string | null | undefined): string | null {
  let digits = String(input ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return digits;
}

function normalizeEmail(input: string | null | undefined): string | null {
  const email = String(input || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function cleanName(input: string | null | undefined): string | null {
  const name = String(input || '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 80) return null;
  return name;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) return fallback;
  return number;
}

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < src.length; i += 1) {
    const char = src[i];
    if (inQuotes) {
      if (char === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field.trim());
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field.length || row.length) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
  }
  return rows;
}

function positive(value: string): number {
  if (!value || !/^\d+$/.test(value)) return 0;
  return Number(value);
}

function slug(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

function booksFromCsv(text: string) {
  const rows = parseCsv(text);
  const books: {
    id: string;
    section: string;
    name: string;
    author: string;
    publication: string;
    code: string;
    sheetAvailable: number;
    copies: number;
    sortOrder: number;
  }[] = [];
  const seen = new Map<string, number>();
  let section = '';
  let order = 0;

  for (let index = 1; index < rows.length; index += 1) {
    const fields = rows[index];
    const sectionCell = fields[1] || '';
    if (sectionCell && sectionCell.toLowerCase() !== 'section') section = sectionCell;
    const rawName = fields[4] || '';
    if (!rawName || rawName.toLowerCase() === 'name' || !section) continue;

    const unavailable =
      rawName.toLowerCase().includes('unavailable') ||
      rawName.toLowerCase().includes('not available') ||
      rawName.toLowerCase().includes('(na)');
    const name = rawName
      .replace(/\(unavailable\)|\(not available\)|\(na\)/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!name) continue;

    const author = (fields[5] || '').replace(/\s+/g, ' ').trim();
    const publication = (fields[6] || '').replace(/\s+/g, ' ').trim();
    const code = (fields[7] || '').replace(/\s+/g, ' ').trim();
    const copies = positive(fields[10]) || positive(fields[8]) || 1;
    const base = code
      ? code.toUpperCase()
      : [slug(section), slug(name), slug(author)].filter(Boolean).join('--') || `row-${index}`;
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    order += 1;
    books.push({
      id: count === 1 ? base : `${base}#${count}`,
      section,
      name,
      author,
      publication,
      code,
      sheetAvailable: unavailable ? 0 : 1,
      copies,
      sortOrder: order,
    });
  }
  return books;
}

async function loanDays(): Promise<number> {
  return clampInt(await libraryGetSetting('loan_days', '14'), 14, 1, 90);
}

async function maxLoans(): Promise<number> {
  return clampInt(await libraryGetSetting('max_active_loans', '3'), 3, 1, 20);
}

export async function updateLibraryRules(days: unknown, max: unknown) {
  await connectLibraryDb();
  const loan = Number(days);
  const books = Number(max);
  if (!Number.isInteger(loan) || loan < 1 || loan > 90) {
    throw new LibraryError('Loan length must be from 1 to 90 days.');
  }
  if (!Number.isInteger(books) || books < 1 || books > 20) {
    throw new LibraryError('A reader may hold from 1 to 20 books.');
  }
  await librarySetSetting('loan_days', loan);
  await librarySetSetting('max_active_loans', books);
  return { loanDays: loan, maxLoans: books };
}

let syncing = false;

export async function syncLibraryCatalog(): Promise<{ bookCount: number; sectionCount: number } | { skipped: true }> {
  if (syncing) return { skipped: true };
  syncing = true;
  try {
    await connectLibraryDb();
    const url = process.env.GOOGLE_SHEETS_CSV_URL || DEFAULT_SHEET_URL;
    const response = await fetch(url, {
      headers: { 'User-Agent': 'GraceConnectLibrary/1.0' },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`Shelf list responded with status ${response.status}`);
    const books = booksFromCsv(await response.text());
    if (!books.length) throw new Error('Shelf list did not contain any books');
    const now = new Date().toISOString();
    await libraryCollection('books').updateMany({}, { $set: { in_catalog: 0 } });
    const ops = books.map((book) => ({
      updateOne: {
        filter: { id: book.id },
        update: {
          $set: {
            id: book.id,
            section: book.section,
            name: book.name,
            author: book.author,
            publication: book.publication,
            code: book.code,
            sheet_available: book.sheetAvailable,
            copies: book.copies,
            sort_order: book.sortOrder,
            in_catalog: 1,
            synced_at: now,
          },
        },
        upsert: true,
      },
    }));
    if (ops.length) await libraryCollection('books').bulkWrite(ops, { ordered: false });
    await librarySetSetting('synced_at', now);
    await librarySetSetting('sync_error', '');
    return {
      bookCount: books.length,
      sectionCount: new Set(books.map((book) => book.section)).size,
    };
  } catch (error: any) {
    try {
      await librarySetSetting('sync_error', error?.message || 'Could not refresh the shelf list');
    } catch {
      /* ignore */
    }
    throw error;
  } finally {
    syncing = false;
  }
}

async function maybeRefreshCatalog(): Promise<void> {
  const syncedAt = await libraryGetSetting('synced_at', '');
  const ageMs = syncedAt ? Date.now() - new Date(syncedAt).getTime() : Number.POSITIVE_INFINITY;
  if (ageMs < 6 * 60 * 60 * 1000) return;
  try {
    await syncLibraryCatalog();
  } catch (error) {
    console.warn('[library] catalog sync skipped:', error);
  }
}

export async function shelfFor(user: LibraryReader | null): Promise<{
  books: ShelfBook[];
  sections: string[];
  available: number;
  loanDays: number;
  maxLoans: number;
  syncedAt: string;
}> {
  await connectLibraryDb();
  await maybeRefreshCatalog();

  const books = (await libraryCollection('books').find({ in_catalog: 1 }).toArray())
    .map((doc) => plainDoc(doc))
    .filter(Boolean) as any[];
  books.sort(
    (a, b) =>
      String(a.section).localeCompare(String(b.section), undefined, { sensitivity: 'base' }) ||
      Number(a.sort_order) - Number(b.sort_order) ||
      String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' }),
  );

  const holds = (
    await libraryCollection('loans')
      .find({ status: { $in: [...OCCUPIED] } }, { projection: { id: 1, book_id: 1, user_id: 1, status: 1 } })
      .toArray()
  )
    .map((doc) => plainDoc(doc))
    .filter(Boolean) as any[];

  const byBook = new Map<string, any[]>();
  for (const hold of holds) {
    if (!byBook.has(hold.book_id)) byBook.set(hold.book_id, []);
    byBook.get(hold.book_id)!.push(hold);
  }

  const decorated: ShelfBook[] = books.map((book) => {
    const list = byBook.get(book.id) || [];
    const used = list.length;
    const mine = user
      ? list.find((hold) => hold.user_id === user.id && (hold.status === 'reserved' || hold.status === 'issued'))
      : null;
    const free = Math.max(0, Number(book.copies) - used);
    let state: ShelfBook['state'] = 'available';
    let label = 'Available';
    if (mine?.status === 'reserved') {
      state = 'mine';
      label = 'Waiting for approval';
    } else if (mine?.status === 'issued') {
      state = 'mine';
      label = 'Issued to you';
    } else if (!book.sheet_available) {
      state = 'unavailable';
      label = 'Unavailable';
    } else if (free <= 0) {
      state = 'held';
      label = list.every((hold) => hold.status === 'lost')
        ? 'Lost'
        : list.some((hold) => hold.status === 'issued')
          ? 'On loan'
          : 'Booked';
    } else if (Number(book.copies) > 1) {
      label = `${free} of ${book.copies} available`;
    }
    return {
      id: book.id,
      section: book.section,
      name: book.name,
      author: book.author || '',
      publication: book.publication || '',
      code: book.code || '',
      copies: Number(book.copies) || 1,
      sheet_available: Number(book.sheet_available) ? 1 : 0,
      state,
      label,
      free,
      ...(mine ? { loanId: Number(mine.id), loanStatus: mine.status as 'reserved' | 'issued' } : {}),
    };
  });

  return {
    books: decorated,
    sections: [...new Set(decorated.map((book) => book.section))],
    available: decorated.filter((book) => book.state === 'available').length,
    loanDays: await loanDays(),
    maxLoans: await maxLoans(),
    syncedAt: await libraryGetSetting('synced_at', ''),
  };
}

function toReader(row: any): LibraryReader {
  return {
    id: Number(row.id),
    name: String(row.name || ''),
    mobile: String(row.mobile || ''),
    email: String(row.email || ''),
    memberId: String(row.member_id || ''),
    role: String(row.role || 'member'),
    active: Number(row.active) ? 1 : 0,
  };
}

async function findChurchMember(email: string) {
  return User.findOne({ status: 'approved', email })
    .select('name firstName lastName email phone whatsapp')
    .lean() as Promise<any>;
}

export const LIBRARY_REGISTRATION_MESSAGE =
  'Ask your campus library staff to register you before you can borrow a book.';

type ReaderLookup = {
  memberId?: string | null;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
};

export async function findLibraryReader(input: ReaderLookup): Promise<LibraryReader | null> {
  await connectLibraryDb();
  const memberId = String(input.memberId || '').trim();
  const email = normalizeEmail(input.email);
  const mobile = normalizeMobile(input.phone);
  if (!memberId && !email && !mobile) return null;

  const match: Record<string, unknown>[] = [];
  if (memberId) match.push({ member_id: memberId });
  if (email) match.push({ email });
  if (mobile) match.push({ mobile });
  const existing = plainDoc(await libraryCollection('users').findOne({ $or: match })) as any;
  if (!existing) return null;
  if (!existing.active) {
    throw new LibraryError('Your library account is inactive. Ask the librarian for help.', 403);
  }
  const patch: Record<string, string> = {};
  if (memberId && existing.member_id !== memberId) patch.member_id = memberId;
  if (email && existing.email !== email) patch.email = email;
  if (mobile && existing.mobile !== mobile) patch.mobile = mobile;
  const name = cleanName(input.name);
  if (name && name !== existing.name) patch.name = name;
  if (Object.keys(patch).length) {
    try {
      await libraryCollection('users').updateOne({ id: existing.id }, { $set: patch });
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
    }
  }
  return toReader({ ...existing, ...patch });
}

export async function ensureLibraryReader(input: {
  memberId?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
}): Promise<LibraryReader> {
  const found = await findLibraryReader(input);
  if (found) return found;

  const memberId = String(input.memberId || '').trim();
  const email = normalizeEmail(input.email);
  const mobile = normalizeMobile(input.phone);
  if (!memberId && !email && !mobile) {
    throw new LibraryError(
      'Add an email or a valid Indian mobile number on the member profile to use the library.',
      400,
    );
  }
  const match: Record<string, unknown>[] = [];
  if (memberId) match.push({ member_id: memberId });
  if (email) match.push({ email });
  if (mobile) match.push({ mobile });

  const name = cleanName(input.name) || 'Grace Member';
  const user: Record<string, unknown> = {
    id: await libraryNextId('users'),
    name,
    role: 'member',
    pin_hash: hashPin(STARTER_CODE),
    active: 1,
    must_set_pin: 0,
    created_at: new Date().toISOString(),
    source: 'grace_connect',
  };
  if (memberId) user.member_id = memberId;
  if (email) user.email = email;
  if (mobile) user.mobile = mobile;
  try {
    await libraryCollection('users').insertOne(user);
  } catch (error: any) {
    if (error?.code === 11000) {
      const again = plainDoc(await libraryCollection('users').findOne({ $or: match })) as any;
      if (again?.active) return toReader(again);
    }
    throw error;
  }
  return toReader(user);
}

async function holdingCount(userId: number): Promise<number> {
  return libraryCollection('loans').countDocuments({
    user_id: userId,
    status: { $in: [...OPEN] },
  });
}

export async function borrowBook(user: LibraryReader, bookId: string) {
  await connectLibraryDb();
  const book = plainDoc(
    await libraryCollection('books').findOne({ id: bookId, in_catalog: 1 }),
  ) as any;
  if (!book) throw new LibraryError('That book is not on the shelf list.');

  const used = await libraryCollection('loans').countDocuments({
    book_id: bookId,
    status: { $in: [...OCCUPIED] },
  });
  const mine = await libraryCollection('loans').countDocuments({
    book_id: bookId,
    user_id: user.id,
    status: { $in: [...OPEN] },
  });
  const mineAll = await holdingCount(user.id);
  const limit = await maxLoans();

  if (mine) throw new LibraryError('You already have this book booked.');
  if (mineAll >= limit) {
    const noun = limit === 1 ? 'book' : 'books';
    throw new LibraryError(`You can hold up to ${limit} ${noun} at a time.`);
  }
  if (!book.sheet_available || used >= Number(book.copies)) {
    throw new LibraryError('That book is not available.');
  }

  const now = new Date().toISOString();
  const record = {
    id: await libraryNextId('loans'),
    user_id: user.id,
    book_id: book.id,
    book_name: book.name,
    book_author: book.author || '',
    publication: book.publication || '',
    section: book.section || '',
    book_code: book.code || '',
    status: 'reserved',
    booked_at: now,
    issued_at: null,
    due_at: null,
    returned_at: null,
    cancelled_at: null,
    source: 'grace_connect',
  };
  await libraryCollection('loans').insertOne(record);
  return { bookName: book.name, loanId: record.id };
}

export async function cancelMyBooking(user: LibraryReader, loanId: number) {
  await connectLibraryDb();
  const loan = plainDoc(await libraryCollection('loans').findOne({ id: loanId })) as any;
  if (!loan) throw new LibraryError('That booking was not found.');
  if (loan.user_id !== user.id) throw new LibraryError('That booking is not yours.');
  const result = await libraryCollection('loans').updateOne(
    { id: loanId, user_id: user.id, status: 'reserved' },
    { $set: { status: 'cancelled', cancelled_at: new Date().toISOString() } },
  );
  if (result.modifiedCount !== 1) {
    throw new LibraryError('Only a booking that is still waiting can be cancelled.');
  }
  return loan;
}

export async function myLibraryLoans(userId: number) {
  await connectLibraryDb();
  const loans = (
    await libraryCollection('loans').find({ user_id: userId }).sort({ booked_at: -1 }).toArray()
  )
    .map((doc) => plainDoc(doc))
    .filter(Boolean) as any[];

  const now = new Date().toISOString();
  const decorate = (loan: any) => {
    let label = 'Cancelled';
    if (loan.status === 'reserved') label = 'Waiting for approval';
    else if (loan.status === 'issued' && loan.due_at && loan.due_at < now) label = 'Overdue';
    else if (loan.status === 'issued') label = 'Issued';
    else if (loan.status === 'returned') label = 'Returned';
    else if (loan.status === 'lost') label = 'Lost';
    return { ...loan, label };
  };

  return {
    active: loans.filter((loan) => OPEN.includes(loan.status)).map(decorate),
    history: loans
      .filter((loan) => loan.status === 'returned' || loan.status === 'cancelled' || loan.status === 'lost')
      .slice(0, 50)
      .map(decorate),
    loanDays: await loanDays(),
    maxLoans: await maxLoans(),
  };
}

function addDays(iso: string, days: number): string {
  const date = new Date(iso);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

async function loansWithMembers(filter: Record<string, unknown>, sort: (a: any, b: any) => number) {
  const loans = (await libraryCollection('loans').find(filter).toArray())
    .map((doc) => plainDoc(doc))
    .filter(Boolean) as any[];
  const ids = [...new Set(loans.map((loan) => loan.user_id))];
  const people = await libraryCollection('users').find({ id: { $in: ids } }).toArray();
  const byId = new Map(people.map((person: any) => [person.id, person]));
  return loans
    .map((loan) => ({
      ...loan,
      member_name: byId.get(loan.user_id)?.name || '',
      member_email: byId.get(loan.user_id)?.email || '',
      member_mobile: byId.get(loan.user_id)?.mobile || '',
    }))
    .sort(sort);
}

export async function libraryReaders() {
  await connectLibraryDb();
  const readers = (await libraryCollection('users').find({
    $or: [{ role: 'member' }, { member_id: { $type: 'string' } }],
  }).toArray())
    .map((doc) => plainDoc(doc))
    .filter(Boolean) as any[];
  const open = await libraryCollection('loans')
    .find({ status: { $in: [...OPEN] } }, { projection: { user_id: 1 } })
    .toArray();
  const holding = new Map<number, number>();
  for (const loan of open) holding.set(loan.user_id, (holding.get(loan.user_id) || 0) + 1);
  const sorted = readers
    .map((reader) => ({
      id: Number(reader.id),
      name: String(reader.name),
      mobile: String(reader.mobile || ''),
      email: String(reader.email || ''),
      memberId: String(reader.member_id || ''),
      active: Number(reader.active) ? 1 : 0,
      mustSetPin: Number(reader.must_set_pin) ? 1 : 0,
      holding: holding.get(Number(reader.id)) || 0,
      createdAt: reader.created_at || '',
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return withCampus(sorted);
}

async function withCampus<T extends { memberId: string }>(readers: T[]): Promise<(T & { campus: string })[]> {
  const memberIds = readers.map((reader) => reader.memberId).filter((id) => mongoose.isValidObjectId(id));
  if (!memberIds.length) return readers.map((reader) => ({ ...reader, campus: '' }));
  const people = await User.find({ _id: { $in: memberIds } }).select('campusId').lean() as any[];
  const campusIds = [...new Set(people.map((person) => String(person.campusId || '')).filter((id) => mongoose.isValidObjectId(id)))];
  const campuses = campusIds.length
    ? await Campus.find({ _id: { $in: campusIds } }).select('name').lean() as any[]
    : [];
  const campusName = new Map(campuses.map((campus) => [String(campus._id), String(campus.name || '')]));
  const byMember = new Map(people.map((person) => [String(person._id), campusName.get(String(person.campusId || '')) || '']));
  return readers.map((reader) => ({ ...reader, campus: byMember.get(reader.memberId) || '' }));
}

export async function libraryDesk() {
  await connectLibraryDb();
  const now = new Date().toISOString();
  const [readers, waiting, issued, overdue, lost, members, recent, days, limit, syncedAt, reminders] = await Promise.all([
    libraryCollection('users').countDocuments({
      active: 1,
      $or: [{ role: 'member' }, { member_id: { $type: 'string' } }],
    }),
    libraryCollection('loans').countDocuments({ status: 'reserved' }),
    libraryCollection('loans').countDocuments({ status: 'issued' }),
    libraryCollection('loans').countDocuments({ status: 'issued', due_at: { $lt: now } }),
    libraryCollection('loans').countDocuments({ status: 'lost' }),
    libraryReaders(),
    loansWithMembers({}, (a, b) => String(b.booked_at).localeCompare(String(a.booked_at))),
    loanDays(),
    maxLoans(),
    libraryGetSetting('synced_at', ''),
    getLibraryReminders(),
  ]);
  return {
    readers,
    waiting,
    issued,
    overdue,
    lost,
    members,
    openLoans: recent.filter((loan) => loan.status === 'reserved' || loan.status === 'issued'),
    loans: recent.slice(0, 300),
    loansLimited: recent.length >= 300,
    recent: recent.slice(0, 8),
    loanDays: days,
    maxLoans: limit,
    syncedAt,
    reminders,
  };
}

export async function linkLibraryMember(contact: string) {
  await connectLibraryDb();
  const email = normalizeEmail(contact);
  if (!email) {
    throw new LibraryError('Enter the member’s email address.');
  }
  const member = await findChurchMember(email);
  if (!member) {
    throw new LibraryError('No approved member has that email address.');
  }
  const reader = await ensureLibraryReader({
    memberId: String(member._id),
    name: member.name || `${member.firstName || ''} ${member.lastName || ''}`.trim(),
    email: member.email,
    phone: member.phone || member.whatsapp,
  });
  return { ...reader, message: `${reader.name} is added as ${email}.` };
}

export async function libraryReaderBorrowList(id: number) {
  await connectLibraryDb();
  const reader = plainDoc(await libraryCollection('users').findOne({ id })) as any;
  if (!reader) throw new LibraryError('That reader was not found.');
  const loans = await myLibraryLoans(id);
  return {
    reader: {
      id: Number(reader.id),
      name: String(reader.name || ''),
      email: String(reader.email || ''),
      mobile: String(reader.mobile || ''),
    },
    ...loans,
  };
}

export async function setLibraryReaderActive(id: number, active: boolean) {
  await connectLibraryDb();
  const member = await libraryCollection('users').findOne({ id, role: 'member' });
  if (!member) throw new LibraryError('That reader was not found.');
  await libraryCollection('users').updateOne({ id }, { $set: { active: active ? 1 : 0 } });
}

export async function issueLibraryByCode(input: { userId: number; code: string; ignoreSheet?: boolean }) {
  await connectLibraryDb();
  const cleaned = String(input.code || '').trim();
  if (!cleaned) throw new LibraryError('Enter the book code, such as AP1001.');
  const member = plainDoc(
    await libraryCollection('users').findOne({ id: input.userId, role: 'member' }),
  ) as any;
  if (!member || !member.active) throw new LibraryError('Choose an active reader.');
  const matches = (await libraryCollection('books').find({ in_catalog: 1, code: { $nin: [null, ''] } }).toArray())
    .map((doc) => plainDoc(doc))
    .filter(Boolean)
    .filter((book: any) => String(book.code).toUpperCase() === cleaned.toUpperCase()) as any[];
  if (!matches.length) throw new LibraryError('No book with that code is on the shelf list.');
  if (matches.length > 1) {
    throw new LibraryError(`That code is used by more than one book (${matches.map((book) => book.section).join(', ')}).`);
  }
  const book = matches[0];
  const used = await libraryCollection('loans').countDocuments({ book_id: book.id, status: { $in: [...OCCUPIED] } });
  const mine = await libraryCollection('loans').countDocuments({
    book_id: book.id,
    user_id: member.id,
    status: { $in: [...OPEN] },
  });
  const limit = await maxLoans();
  if (mine) throw new LibraryError('That reader already has this book.');
  if (await holdingCount(member.id) >= limit) {
    const noun = limit === 1 ? 'book' : 'books';
    throw new LibraryError(`That reader already holds the limit of ${limit} ${noun}.`);
  }
  if (used >= Number(book.copies)) throw new LibraryError('Every copy of that book is already booked or out.');
  if (!book.sheet_available && !input.ignoreSheet) {
    throw new LibraryError('The public shelf list marks this book unavailable.');
  }
  const now = new Date().toISOString();
  const record = {
    id: await libraryNextId('loans'),
    user_id: member.id,
    book_id: book.id,
    book_name: book.name,
    book_author: book.author || '',
    publication: book.publication || '',
    section: book.section || '',
    book_code: book.code || '',
    status: 'issued',
    booked_at: now,
    issued_at: now,
    due_at: addDays(now, await loanDays()),
    returned_at: null,
    cancelled_at: null,
    source: 'grace_connect_desk',
  };
  await libraryCollection('loans').insertOne(record);
  return { reader: member.name, book: book.name, code: book.code || cleaned };
}

export async function issueReservedLibraryLoan(id: number) {
  await connectLibraryDb();
  const existing = plainDoc(await libraryCollection('loans').findOne({ id })) as any;
  if (!existing) throw new LibraryError('That booking was not found.');
  const now = new Date().toISOString();
  const due = addDays(now, await loanDays());
  const result = await libraryCollection('loans').updateOne(
    { id, status: 'reserved' },
    { $set: { status: 'issued', issued_at: now, due_at: due } },
  );
  if (result.modifiedCount !== 1) throw new LibraryError('That booking is no longer waiting to be issued.');
  return existing;
}

export async function returnLibraryLoan(id: number) {
  await connectLibraryDb();
  const result = await libraryCollection('loans').updateOne(
    { id, status: 'issued' },
    { $set: { status: 'returned', returned_at: new Date().toISOString() } },
  );
  if (result.modifiedCount !== 1) throw new LibraryError('That book is not currently issued.');
}

export async function loseLibraryLoan(id: number) {
  await connectLibraryDb();
  const result = await libraryCollection('loans').updateOne(
    { id, status: 'issued' },
    { $set: { status: 'lost', lost_at: new Date().toISOString() } },
  );
  if (result.modifiedCount !== 1) throw new LibraryError('Only a book that is currently issued can be marked lost.');
}

function cleanCancelReason(reason: string) {
  return String(reason || '').replace(/\s+/g, ' ').trim();
}

async function notifyBorrowerBookCancelled(loan: any, reason: string) {
  const reader = plainDoc(await libraryCollection('users').findOne({ id: loan.user_id })) as any;
  const memberId = String(reader?.member_id || '');
  if (!mongoose.isValidObjectId(memberId)) return;
  const book = String(loan.book_name || 'Your library book').trim();
  const title = 'Library book cancelled';
  const message = `${book} has been cancelled. ${reason}`;
  const [{ default: Notification }, { sendPushToUsers }] = await Promise.all([
    import('@/models/Notification'),
    import('@/lib/push-utils'),
  ]);
  await Notification.create({
    userId: memberId,
    title,
    message,
    type: 'library_cancelled',
    url: '/library/my-books',
    sourceId: String(loan.id),
    targetCampuses: [],
    targetGroups: [],
  });
  await sendPushToUsers(
    { title, body: message, type: 'library_cancelled', url: '/library/my-books', sourceId: String(loan.id) },
    [memberId],
  );
}

export async function cancelLibraryLoan(id: number, reason: string) {
  await connectLibraryDb();
  const cleanReason = cleanCancelReason(reason);
  if (cleanReason.length < 3) throw new LibraryError('Choose a reason or write a short message.');
  if (cleanReason.length > 240) throw new LibraryError('Keep the reason under 240 characters.');
  const existing = plainDoc(await libraryCollection('loans').findOne({ id })) as any;
  if (!existing) throw new LibraryError('That booking was not found.');
  const result = await libraryCollection('loans').updateOne(
    { id, status: 'reserved' },
    { $set: { status: 'cancelled', cancelled_at: new Date().toISOString(), cancel_reason: cleanReason } },
  );
  if (result.modifiedCount !== 1) throw new LibraryError('Only a booking that is still waiting can be cancelled.');
  try {
    await notifyBorrowerBookCancelled(existing, cleanReason);
  } catch (error) {
    console.error('[library] cancel notice failed', error);
  }
}

export async function libraryReportRows() {
  await connectLibraryDb();
  const loans = await loansWithMembers({}, (a, b) => String(a.booked_at).localeCompare(String(b.booked_at)));
  return loans.map((loan) => ({
    'Book Title': loan.book_name || '',
    Author: loan.book_author || '',
    Section: loan.section || '',
    'Book Code': loan.book_code || '',
    'Submitted By': loan.member_name || '',
    Email: loan.member_email || '',
    'Phone Number Shown': loan.member_mobile || '',
    Status: loan.status || '',
    Booked: loan.booked_at || '',
    Issued: loan.issued_at || '',
    Due: loan.due_at || '',
    Returned: loan.returned_at || '',
    Lost: loan.lost_at || '',
    Reason: loan.cancel_reason || '',
  }));
}

export { isLibraryConfigured, normalizeMobile as normalizeLibraryMobile };
