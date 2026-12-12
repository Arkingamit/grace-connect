import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import User from '@/models/User';
import { requireLibraryStaff } from '@/lib/library-access';
import { isLibraryConfigured, LibraryError, linkLibraryMember } from '@/lib/library';

export async function GET(req: Request) {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  const query = new URL(req.url).searchParams.get('q')?.trim() || '';
  if (query.length < 2) return NextResponse.json({ members: [] });
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(escaped, 'i');
  await connectToDatabase();
  const people = await User.find({
    status: 'approved',
    email: { $not: /@family\.internal$/i },
    $or: [{ name: pattern }, { email: pattern }, { firstName: pattern }, { lastName: pattern }],
  })
    .select('name firstName lastName email')
    .limit(8)
    .lean() as any[];
  return NextResponse.json({
    members: people
      .map((person) => ({
        id: String(person._id),
        name: String(person.name || `${person.firstName || ''} ${person.lastName || ''}`).trim(),
        email: String(person.email || ''),
      }))
      .filter((person) => person.email && !person.email.startsWith('linked_')),
  });
}

export async function POST(req: Request) {
  const staff = await requireLibraryStaff();
  if (!staff) return NextResponse.json({ error: 'Library staff access is required.' }, { status: 403 });
  if (!isLibraryConfigured()) {
    return NextResponse.json({ error: 'Library is not configured yet.' }, { status: 503 });
  }
  const body = await req.json().catch(() => ({}));
  try {
    const reader = await linkLibraryMember(String(body.email || ''));
    return NextResponse.json({
      reader,
      message: reader.message,
    });
  } catch (error: any) {
    if (error instanceof LibraryError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[admin/library/readers]', error);
    return NextResponse.json({ error: 'Could not create the reader.' }, { status: 500 });
  }
}
