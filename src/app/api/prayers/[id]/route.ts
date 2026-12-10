import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/db';
import PrayerRequest from '@/models/PrayerRequest';
import { verifySession } from '@/lib/auth-utils';
import { prayerRequestSchema } from '@/lib/validations';
import { FIELD_LIMITS, PRAYER_FIELD_LIMITS } from '@/lib/field-limits';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ error: 'Prayer request not found.' }, { status: 404 });
    }

    const session = await verifySession();
    if (!session.isAuth || !session.userId) {
      return NextResponse.json({ error: 'Sign in to edit your prayer request.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = prayerRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || 'Check the prayer request and try again.' },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const prayer = await PrayerRequest.findById(id);
    if (!prayer) {
      return NextResponse.json({ error: 'Prayer request not found.' }, { status: 404 });
    }
    if (String(prayer.authorId || '') !== String(session.userId)) {
      return NextResponse.json({ error: 'You can only edit your own prayer request.' }, { status: 403 });
    }
    if (prayer.status !== 'pending') {
      return NextResponse.json(
        { error: 'A leader has already reviewed this request, so it can no longer be edited.' },
        { status: 409 },
      );
    }

    const data = parsed.data;
    prayer.title = data.title.slice(0, PRAYER_FIELD_LIMITS.title);
    prayer.content = data.content.slice(0, PRAYER_FIELD_LIMITS.content);
    if (typeof data.isAnonymous === 'boolean') {
      prayer.isAnonymous = data.isAnonymous;
      prayer.authorName = data.isAnonymous
        ? 'Anonymous'
        : String(prayer.submitterName || prayer.authorName || 'Member').slice(0, FIELD_LIMITS.name);
    }
    if (data.category) prayer.category = data.category.slice(0, 40);
    await prayer.save();

    return NextResponse.json({
      id: prayer._id.toString(),
      title: prayer.title,
      content: prayer.content,
      isAnonymous: prayer.isAnonymous,
      category: prayer.category,
      status: prayer.status,
      createdAt: prayer.createdAt,
    });
  } catch (error) {
    console.error('[prayers/edit]', error);
    return NextResponse.json({ error: 'Could not save the prayer request.' }, { status: 500 });
  }
}
