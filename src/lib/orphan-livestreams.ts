import type { Types } from 'mongoose';
import Campus from '@/models/Campus';
import { LiveStream } from '@/models/Media';

type StreamRow = {
  _id?: Types.ObjectId | string;
  campusId?: string;
  isLive?: boolean;
  isAutoEnabled?: boolean;
  youtubeChannelId?: string;
  autoCheckers?: { enabled?: boolean; youtubeChannelId?: string }[];
};

function checkerStillArmed(stream: StreamRow) {
  if (stream.isAutoEnabled || stream.youtubeChannelId) return true;
  return (stream.autoCheckers || []).some((checker) => checker.enabled && checker.youtubeChannelId);
}

/** Turn off livestream rows whose campus was deleted, so a 24/7 channel cannot stay "live". */
export async function silenceOrphanLiveStreams<T extends StreamRow>(streams: T[]): Promise<T[]> {
  const campuses = await Campus.find({}, '_id').lean();
  const campusIds = new Set(campuses.map((campus) => String(campus._id)));
  const orphans = streams.filter((stream) => !campusIds.has(String(stream.campusId || '')) && (stream.isLive || checkerStillArmed(stream)));
  if (orphans.length === 0) return streams;

  const orphanIds = orphans.flatMap((stream) => (stream._id ? [stream._id] : []));
  await LiveStream.updateMany(
    { _id: { $in: orphanIds } },
    {
      $set: {
        isLive: false,
        videoId: '',
        isAutoEnabled: false,
        youtubeChannelId: '',
        liveSource: 'manual',
        liveSourceCheckerId: '',
        autoCheckers: [],
      },
    },
  );

  const silenced = new Set(orphanIds.map((id) => String(id)));
  return streams.map((stream) => {
    if (!silenced.has(String(stream._id))) return stream;
    return {
      ...stream,
      isLive: false,
      videoId: '',
      isAutoEnabled: false,
      youtubeChannelId: '',
      liveSource: 'manual',
      liveSourceCheckerId: '',
      autoCheckers: [],
    } as T;
  });
}
