import { NextResponse } from 'next/server';
import { requireAdmin, requireAdminWithScope, requireAuth, enforceCampusScope, enforceGroupScope } from '@/lib/api-auth';
import connectToDatabase from '@/lib/db';
import { Sermon, SermonSeries, WorshipVideo, GalleryAlbum, LiveStream } from '@/models/Media';
import { serverCache, CACHE_TTL } from '@/lib/cache';
import { fetchGooglePhotosCover } from '@/lib/google-photos';
import { audienceFrom, notifyLiveIfNeeded, notifyMembers, takeSendNotificationFlag } from '@/lib/notify-members';
import { lockLiveFrequency } from '@/lib/live-auto-checkers';
import { isPublicSermon } from '@/lib/highlight-utils';
import { applySeriesGuestVisibility, inheritSeriesGuestVisibility } from '@/lib/sermon-visibility';
import { extractYoutubeVideoId, youtubeThumbnailUrl } from '@/lib/youtube';
import { logActivityFromAdmin } from '@/lib/activity-logger';
import { silenceOrphanLiveStreams } from '@/lib/orphan-livestreams';
import { silenceOffScheduleLiveStreams } from '@/lib/live-off-air';
import { ActivityEntityType } from '@/models/ActivityLog';

export const dynamic = 'force-dynamic';

const models: any = {
  sermons: Sermon,
  'sermon-series': SermonSeries,
  'worship-videos': WorshipVideo,
  gallery: GalleryAlbum,
  livestreams: LiveStream,
};

const PUBLIC_MEDIA_TYPES = new Set(['worship-videos', 'sermons', 'sermon-series', 'gallery', 'livestreams']);

export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  const session = await requireAuth();
  if (!PUBLIC_MEDIA_TYPES.has(type) && !session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {

    // Check in-memory cache first
    const cacheKey = `media:${type}`;
    const cached = serverCache.get(cacheKey);
    let items = cached;

    if (!items) {
      await connectToDatabase();
      const Model = models[type];

      if (!Model) {
        return NextResponse.json({ error: 'Invalid media type' }, { status: 400 });
      }

      // .lean() returns plain JS objects — 30-50% faster than full Mongoose documents
      if (type === 'gallery') {
        items = await Model.find({}).sort({ createdAt: -1, _id: -1 }).lean();
      } else {
        items = await Model.find({}).sort({ sortOrder: 1, createdAt: -1 }).lean();
      }

      if (type === 'livestreams') {
        items = await silenceOrphanLiveStreams(items);
        items = await silenceOffScheduleLiveStreams(items);
      }

      // Use shorter TTL for livestreams since they're real-time
      const ttl = type === 'livestreams' ? CACHE_TTL.LIVESTREAMS : CACHE_TTL.SERMONS;
      serverCache.set(cacheKey, items, ttl, ['media']);
    }

    // Guests only receive sermons marked public (or featured / highlight).
    if (type === 'sermons' && !session) {
      items = (Array.isArray(items) ? items : []).filter((s: any) => isPublicSermon(s));
    }

    return NextResponse.json(items);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch items' }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const admin = await requireAdminWithScope();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    await connectToDatabase();
    const { type } = await params;
    const Model = models[type];

    if (!Model) {
      return NextResponse.json({ error: 'Invalid media type' }, { status: 400 });
    }

    const body = await req.json();
    takeSendNotificationFlag(body);
    if (type === 'sermons' && !body.seriesId) body.seriesId = null;
    if (type === 'sermons') await inheritSeriesGuestVisibility(body);

    // Enforce scope for models that support it
    if (type === 'gallery' || type === 'sermons') {
      body.targetCampuses = enforceCampusScope(admin.role, admin.campusId, body.targetCampuses, admin.permissions, type);
      body.targetGroups = enforceGroupScope(admin.role, admin.groups, body.targetGroups, admin.permissions, type);
    } else if (type === 'livestreams') {
      if (admin.role === 'campus_leader' || admin.role === 'group_leader') {
        body.campusId = admin.campusId;
      }
      if (admin.role !== 'super_admin') {
        lockLiveFrequency(body);
      }
    }

    // Auto-fetch and store cover image so clients can show it immediately
    if (type === 'gallery' && !body.coverImage) {
      const ytId = extractYoutubeVideoId(body.videoUrl || body.url || '');
      if (ytId) {
        body.coverImage = youtubeThumbnailUrl(ytId);
      } else if (body.url) {
        try {
          const cover = await fetchGooglePhotosCover(body.url);
          if (cover) body.coverImage = cover;
        } catch (e) {
          console.warn('Could not auto-fetch gallery cover on create:', e);
        }
      }
    }

    const item = await Model.create(body);

    if (type === 'sermon-series' && item) {
      await applySeriesGuestVisibility(item._id.toString(), !!item.visibleToGuests);
    }

    if (type === 'sermons' && item.visibleToMembers !== false) {
      await notifyMembers({
        title: `New Sermon: ${item.title}`,
        message: `A new sermon by ${item.pastor || 'our pastor'} is available.`,
        type: 'new_sermon',
        sourceId: item._id.toString(),
        ...audienceFrom(item),
      });
    } else if (type === 'worship-videos') {
      await notifyMembers({
        title: `New Worship Video: ${item.title}`,
        message: 'A new worship video has been added.',
        type: 'new_worship_video',
        sourceId: item._id.toString(),
        targetCampuses: ['all'],
        targetGroups: [],
      });
    } else if (type === 'gallery') {
      const isVideo = item.mediaType === 'videos' || Boolean(item.videoUrl);
      await notifyMembers({
        title: isVideo ? `New Video: ${item.title}` : `New Photos: ${item.title}`,
        message: item.description || (isVideo ? 'A new video has been added to the gallery.' : 'New photos have been added to the gallery.'),
        type: 'new_gallery',
        sourceId: item._id.toString(),
        ...audienceFrom(item),
      });
    }

    if (type === 'livestreams' && item.isLive) {
      const notifiedFor = await notifyLiveIfNeeded(item, false, true);
      if (notifiedFor) {
        item.lastLiveNotifiedVideoId = notifiedFor;
        await item.save();
      }
    }

    // Invalidate media cache for this type
    serverCache.invalidate(`media:${type}`);

    const entityTypeMap: Record<string, ActivityEntityType> = {
      sermons: 'sermon',
      'sermon-series': 'sermon',
      'worship-videos': 'worship_video',
      gallery: 'gallery',
      livestreams: 'sermon',
    };

    await logActivityFromAdmin(admin, {
      action: 'PUBLISH',
      entityType: entityTypeMap[type] || 'other',
      entityId: item._id.toString(),
      entityTitle: item.title || `${type} item`,
      details: {
        mediaType: type,
        category: item.category,
        pastor: item.pastor,
        targetCampuses: item.targetCampuses,
      },
    });

    return NextResponse.json(item, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create item' }, { status: 500 });
  }
}
