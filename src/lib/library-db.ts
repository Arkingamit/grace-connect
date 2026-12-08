import mongoose from 'mongoose';
import { type Db, type Collection, type Document } from 'mongodb';
import connectToDatabase from '@/lib/db';

/**
 * Library data lives in the same database as MONGODB_URI.
 * Collection names are prefixed so library readers are not mixed
 * with church members in the users collection.
 */
let database: Db | null = null;
let connecting: Promise<Db> | null = null;
let indexesReady = false;

const COLLECTION_NAMES: Record<string, string> = {
  users: 'library_users',
  books: 'library_books',
  loans: 'library_loans',
  counters: 'library_counters',
  settings: 'library_settings',
};

export function libraryCollectionName(name: string): string {
  return COLLECTION_NAMES[name] || `library_${name}`;
}

export async function connectLibraryDb(): Promise<Db> {
  if (database) return database;
  if (!connecting) {
    connecting = (async () => {
      await connectToDatabase();
      const next = mongoose.connection.db;
      if (!next) throw new Error('Database is not ready');
      database = next;
      if (!indexesReady) {
        await ensureLibraryIndexes(next);
        indexesReady = true;
      }
      return next;
    })().catch((error) => {
      connecting = null;
      database = null;
      throw error;
    });
  }
  return connecting;
}

async function ensureLibraryIndexes(db: Db): Promise<void> {
  const users = db.collection(libraryCollectionName('users'));
  const userIndexes = await users.indexes();
  for (const index of userIndexes) {
    const key = index.key || {};
    const linksAReader = key.mobile === 1 || key.email === 1 || key.member_id === 1;
    if (index.unique && linksAReader && !index.partialFilterExpression && index.name) {
      await users.dropIndex(index.name);
    }
  }
  await users.createIndex({ mobile: 1 }, { unique: true, partialFilterExpression: { mobile: { $type: 'string' } } });
  await users.createIndex({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
  await users.createIndex({ member_id: 1 }, { unique: true, partialFilterExpression: { member_id: { $type: 'string' } } });
  await db.collection(libraryCollectionName('books')).createIndex({ id: 1 }, { unique: true });
  await db.collection(libraryCollectionName('books')).createIndex({ in_catalog: 1, section: 1, sort_order: 1 });
  await db.collection(libraryCollectionName('loans')).createIndex({ id: 1 }, { unique: true });
  await db.collection(libraryCollectionName('loans')).createIndex({ user_id: 1, status: 1 });
  await db.collection(libraryCollectionName('loans')).createIndex({ book_id: 1, status: 1 });
  await db.collection(libraryCollectionName('settings')).createIndex({ key: 1 }, { unique: true });
}

export function libraryCollection<T extends Document = Document>(name: string): Collection<T> {
  if (!database) throw new Error('Library database is not ready');
  return database.collection<T>(libraryCollectionName(name));
}

export function plainDoc<T extends Document>(doc: T | null): (Omit<T, '_id'> & Record<string, unknown>) | null {
  if (!doc) return null;
  const copy = { ...doc } as Record<string, unknown>;
  delete copy._id;
  return copy as Omit<T, '_id'> & Record<string, unknown>;
}

export async function libraryNextId(name: string): Promise<number> {
  const col = libraryCollection('counters');
  const doc = await col.findOneAndUpdate(
    { _id: name } as any,
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  const seq = (doc as any)?.seq ?? (doc as any)?.value?.seq;
  if (!seq) throw new Error(`Could not create an id for ${name}`);
  return Number(seq);
}

export async function libraryGetSetting(key: string, fallback = ''): Promise<string> {
  const row = await libraryCollection('settings').findOne({ key });
  return row ? String((row as any).value ?? fallback) : fallback;
}

export async function librarySetSetting(key: string, value: string | number): Promise<void> {
  await libraryCollection('settings').updateOne(
    { key },
    { $set: { key, value: String(value) } },
    { upsert: true },
  );
}

export function isLibraryConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI);
}
