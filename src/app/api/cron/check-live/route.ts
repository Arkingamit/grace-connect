import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import { LiveStream } from '@/models/Media';
import { notifyLiveIfNeeded } from '@/lib/notify-members';
import {
  formatChurchClock,
  getChurchClock,
  isChurchDayMatch,
  isChurchPastCheckWindow,
  isChurchWithinCheckWindow,
} from '@/lib/church-time';
import { checkYouTubeLive } from '@/lib/youtube-live';
import { serverCache } from '@/lib/cache';
import { getAutoCheckers, type LiveAutoChecker } from '@/lib/live-auto-checkers';
import { silenceOrphanLiveStreams } from '@/lib/orphan-livestreams';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const FOLLOW_UP_MS = 5 * 60 * 1000;

function inLiveFollowUp(config: { liveEndedAt?: Date | string }, now: Date) {
  if (!config.liveEndedAt) return false;
  const ended = new Date(config.liveEndedAt).getTime();
  if (!Number.isFinite(ended)) return false;
  return now.getTime() - ended < FOLLOW_UP_MS;
}

function hasEnabledChecker(stream: any) {
  return getAutoCheckers(stream).some((c) => c.enabled && !!c.youtubeChannelId);
}

/**
 * Vercel Cron hits this every minute. Check time is India (Asia/Kolkata).
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (
    process.env.CRON_SECRET &&
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await connectToDatabase();

    const configs = (await silenceOrphanLiveStreams(await LiveStream.find({}).lean())).filter(hasEnabledChecker);

    if (configs.length === 0) {
      return NextResponse.json({ message: 'No auto-check configs found', checked: 0 });
    }

    const now = new Date();
    const results = await runLiveChecks(configs, now);

    const activeCheckers = configs.flatMap((config) =>
      getAutoCheckers(config)
        .filter((checker) => checker.enabled && checker.youtubeChannelId)
        .filter((checker) => {
          if (inLiveFollowUp(config, now)) return true;
          const windowMinutes = Number(checker.checkWindowMinutes) > 0 ? Number(checker.checkWindowMinutes) : 30;
          return isChurchDayMatch(now, checker) && isChurchWithinCheckWindow(now, checker.time || '10:00', windowMinutes);
        })
    );
    const minInterval = Math.min(
      ...activeCheckers.map((checker) => Math.max(15, Number(checker.checkIntervalSeconds) || 30)),
      60
    );
    if (activeCheckers.length > 0 && minInterval < 60) {
      await new Promise((resolve) => setTimeout(resolve, minInterval * 1000));
      const latest = (await LiveStream.find({}).lean()).filter(hasEnabledChecker);
      results.push(...(await runLiveChecks(latest, new Date())));
    }

    return NextResponse.json({
      checked: results.length,
      churchTime: formatChurchClock(getChurchClock(now)),
      results,
    });
  } catch (error: any) {
    console.error('Live check cron error:', error);
    return NextResponse.json({ error: 'Failed to run live check' }, { status: 500 });
  }
}

async function runLiveChecks(configs: any[], now: Date) {
  const results: any[] = [];

  for (const config of configs) {
    const checkers = getAutoCheckers(config).filter((c) => c.enabled && c.youtubeChannelId);
    if (checkers.length === 0) continue;

    let foundLive = false;
    let checked = false;
    let skippedSource = false;
    const nextCheckers = [...getAutoCheckers(config)];
    const followUp = inLiveFollowUp(config, now);
    const stillOnAir = config.isLive === true && config.liveSource === 'auto';

    if (config.liveEndedAt && !followUp && !config.isLive) {
      await LiveStream.updateOne({ _id: config._id }, { $unset: { liveEndedAt: 1 } });
      config.liveEndedAt = undefined;
    }

    for (const checker of checkers) {
      const intervalMs = Math.max(15, Number(checker.checkIntervalSeconds) || 30) * 1000;
      if (checker.lastAutoChecked) {
        const elapsed = now.getTime() - new Date(checker.lastAutoChecked).getTime();
        if (elapsed < intervalMs - 2000) {
          if (checker.id === config.liveSourceCheckerId) skippedSource = true;
          results.push({ campusId: config.campusId, checkerId: checker.id, status: 'skipped', reason: 'Too soon since last check' });
          continue;
        }
      }

      const windowMinutes = Number(checker.checkWindowMinutes) > 0 ? Number(checker.checkWindowMinutes) : 30;
      const dayMatch = isChurchDayMatch(now, checker);
      const withinWindow = dayMatch && isChurchWithinCheckWindow(now, checker.time || '10:00', windowMinutes);
      const pastWindow = dayMatch && isChurchPastCheckWindow(now, checker.time || '10:00', windowMinutes);

      if (!dayMatch && !followUp && !stillOnAir) {
        results.push({ campusId: config.campusId, checkerId: checker.id, status: 'skipped', reason: 'Not the right day' });
        continue;
      }

      if (!withinWindow && !pastWindow && !followUp && !stillOnAir) {
        results.push({ campusId: config.campusId, checkerId: checker.id, status: 'skipped', reason: 'Outside check window' });
        continue;
      }

      try {
        const liveResult = await checkYouTubeLive(checker.youtubeChannelId);
        touchChecker(nextCheckers, checker.id, now);
        if (liveResult.uncertain) {
          results.push({ campusId: config.campusId, checkerId: checker.id, status: 'uncertain' });
          continue;
        }
        checked = true;

        if (liveResult.isLive && liveResult.videoId) {
          foundLive = true;
          const updateData: any = {
            lastAutoChecked: now,
            autoCheckers: nextCheckers,
            isAutoEnabled: true,
          };

          if (withinWindow || followUp || config.liveSource === 'auto') {
            updateData.isLive = true;
            updateData.videoId = liveResult.videoId;
            updateData.liveSource = 'auto';
            updateData.liveSourceCheckerId = checker.id;
            const notifiedFor = await notifyLiveIfNeeded(
              {
                _id: config._id,
                title: config.title,
                campusId: config.campusId,
                videoId: liveResult.videoId,
                notifyWhenLive: config.notifyWhenLive,
                lastLiveNotifiedVideoId: config.lastLiveNotifiedVideoId,
              },
              !!config.isLive,
              true
            );
            if (notifiedFor) updateData.lastLiveNotifiedVideoId = notifiedFor;
          }

          await LiveStream.updateOne({ _id: config._id }, { $set: updateData, $unset: { liveEndedAt: 1 } });
          config.isLive = true;
          config.liveEndedAt = undefined;
          serverCache.invalidate('media:livestreams');
          results.push({
            campusId: config.campusId,
            checkerId: checker.id,
            status: withinWindow ? 'live' : 'still_live',
            videoId: liveResult.videoId,
          });
        } else {
          results.push({
            campusId: config.campusId,
            checkerId: checker.id,
            status: withinWindow ? 'not_live' : 'ended',
          });
        }
      } catch (err: any) {
        results.push({ campusId: config.campusId, checkerId: checker.id, status: 'error', error: err.message });
      }
    }

    const shouldWipe =
      config.isLive &&
      config.liveSource === 'auto' &&
      checked &&
      !foundLive &&
      !skippedSource;

    if (shouldWipe) {
      const endedAt = config.liveEndedAt ? new Date(config.liveEndedAt) : now;
      await LiveStream.updateOne(
        { _id: config._id },
        {
          $set: {
            isLive: false,
            videoId: '',
            liveEndedAt: endedAt,
            lastAutoChecked: now,
            autoCheckers: nextCheckers,
            liveSourceCheckerId: '',
          },
        }
      );
      config.isLive = false;
      config.liveEndedAt = endedAt;
      serverCache.invalidate('media:livestreams');
      results.push({ campusId: config.campusId, status: 'wiped', reason: 'Live ended. Watching the channel for 5 minutes.' });
    } else if (nextCheckers.some((c, i) => c.lastAutoChecked !== getAutoCheckers(config)[i]?.lastAutoChecked)) {
      await LiveStream.updateOne({ _id: config._id }, { $set: { autoCheckers: nextCheckers, lastAutoChecked: now } });
    }
  }

  return results;
}

function touchChecker(checkers: LiveAutoChecker[], id: string, now: Date) {
  const index = checkers.findIndex((c) => c.id === id);
  if (index >= 0) {
    checkers[index] = { ...checkers[index], lastAutoChecked: now.toISOString() };
  }
}
