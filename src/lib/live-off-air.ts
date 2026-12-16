import { isChurchDayMatch, isChurchPastCheckWindow, isChurchWithinCheckWindow } from '@/lib/church-time';
import { getAutoCheckers } from '@/lib/live-auto-checkers';
import { LiveStream } from '@/models/Media';
import { checkYouTubeLive } from '@/lib/youtube-live';

type StreamRow = {
  _id?: unknown;
  isLive?: boolean;
  liveSource?: string;
  videoId?: string;
  youtubeChannelId?: string;
  autoCheckers?: unknown[];
};

function checkerChannel(stream: StreamRow) {
  const checker = getAutoCheckers(stream).find((item) => item.enabled && item.youtubeChannelId);
  return checker?.youtubeChannelId || stream.youtubeChannelId || '';
}

/** Sunday's check window is closed on other days, so a finished auto live would stay on screen. */
function scheduleIsWatching(stream: StreamRow, now: Date) {
  return getAutoCheckers(stream).some((checker) => {
    if (!checker.enabled || !checker.youtubeChannelId) return false;
    if (!isChurchDayMatch(now, checker)) return false;
    const windowMinutes = Number(checker.checkWindowMinutes) > 0 ? Number(checker.checkWindowMinutes) : 30;
    const time = checker.time || '10:00';
    return isChurchWithinCheckWindow(now, time, windowMinutes) || isChurchPastCheckWindow(now, time, windowMinutes);
  });
}

export async function silenceOffScheduleLiveStreams<T extends StreamRow>(streams: T[]): Promise<T[]> {
  const now = new Date();
  const stuck = streams.filter(
    (stream) => stream.isLive && stream.liveSource === 'auto' && stream._id && !scheduleIsWatching(stream, now),
  );
  if (stuck.length === 0) return streams;

  const silenced = new Set<string>();
  for (const stream of stuck) {
    const channelId = checkerChannel(stream);
    if (!channelId) continue;
    const result = await checkYouTubeLive(channelId);
    if (result.uncertain || result.isLive) continue;
    await LiveStream.updateOne(
      { _id: stream._id },
      {
        $set: {
          isLive: false,
          videoId: '',
          liveEndedAt: now,
          liveSourceCheckerId: '',
        },
      },
    );
    silenced.add(String(stream._id));
  }

  if (silenced.size === 0) return streams;
  return streams.map((stream) => {
    if (!silenced.has(String(stream._id))) return stream;
    return { ...stream, isLive: false, videoId: '', liveEndedAt: now, liveSourceCheckerId: '' };
  });
}
