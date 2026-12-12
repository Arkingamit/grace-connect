import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import { DailyVerse } from '@/models/DailyVerse';
import { serverCache, CACHE_TTL } from '@/lib/cache';
import { churchDayOfYear, getChurchClock } from '@/lib/church-time';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const clock = getChurchClock();
    const cacheKey = `daily-verse:${clock.year}-${clock.month}-${clock.day}`;
    const cached = serverCache.get(cacheKey);
    if (cached) {
      return NextResponse.json(cached, { headers: { 'Cache-Control': 'no-store' } });
    }

    await connectToDatabase();
    
    // Get total count of verses
    const totalVerses = await DailyVerse.countDocuments();
    
    if (totalVerses === 0) {
      // Fallback if no verses uploaded
      const fallback = {
        text: "The Lord is my shepherd; I shall not want.",
        reference: "Psalm 23:1"
      };
      serverCache.set(cacheKey, fallback, CACHE_TTL.DAILY_VERSE, ['daily-verse']);
      return NextResponse.json(fallback, { headers: { 'Cache-Control': 'no-store' } });
    }

    const currentDayOfYear = churchDayOfYear();
    
    // If they uploaded 365 verses, it loops perfectly. 
    // If they uploaded 10 verses, it loops every 10 days.
    let targetDay = currentDayOfYear % totalVerses;
    if (targetDay === 0) targetDay = totalVerses; // 1-indexed

    const verse = await DailyVerse.findOne({ dayOfYear: targetDay }).lean();

    if (!verse) {
      // Fallback to the first verse just in case
      const firstVerse = await DailyVerse.findOne({ dayOfYear: 1 }).lean();
      if (firstVerse) {
        serverCache.set(cacheKey, firstVerse, CACHE_TTL.DAILY_VERSE, ['daily-verse']);
        return NextResponse.json(firstVerse, { headers: { 'Cache-Control': 'no-store' } });
      }

      const fallback = {
        text: "The Lord is my shepherd; I shall not want.",
        reference: "Psalm 23:1"
      };
      serverCache.set(cacheKey, fallback, CACHE_TTL.DAILY_VERSE, ['daily-verse']);
      return NextResponse.json(fallback, { headers: { 'Cache-Control': 'no-store' } });
    }

    serverCache.set(cacheKey, verse, CACHE_TTL.DAILY_VERSE, ['daily-verse']);
    return NextResponse.json(verse, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Error fetching daily verse:', error);
    return NextResponse.json({ 
      text: "The Lord is my shepherd; I shall not want.",
      reference: "Psalm 23:1"
    });
  }
}
