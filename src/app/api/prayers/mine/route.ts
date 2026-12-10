import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/db';
import PrayerRequest from '@/models/PrayerRequest';
import { verifySession } from '@/lib/auth-utils';

export async function GET() {
  try {
    const session = await verifySession();
    if (!session.isAuth || !session.userId) {
      return NextResponse.json({ error: 'Sign in to see your prayer requests.' }, { status: 401 });
    }

    await connectToDatabase();
    const authorIds: Array<string | mongoose.Types.ObjectId> = [session.userId];
    if (mongoose.isValidObjectId(session.userId)) {
      authorIds.push(new mongoose.Types.ObjectId(session.userId));
    }

    const prayers = await PrayerRequest.find({ authorId: { $in: authorIds } })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    return NextResponse.json(prayers.map((prayer: any) => ({
      id: prayer._id.toString(),
      title: prayer.title,
      content: prayer.content,
      isAnonymous: !!prayer.isAnonymous,
      category: prayer.category || 'General',
      status: prayer.status,
      createdAt: prayer.createdAt,
    })));
  } catch (error) {
    console.error('[prayers/mine]', error);
    return NextResponse.json({ error: 'Could not load your prayer requests.' }, { status: 500 });
  }
}
