type CampusLike = { id?: string; _id?: unknown };
type StreamLike = { campusId?: string; isLive?: boolean; videoId?: string; updatedAt?: string | Date };

export function campusRecordId(campus: CampusLike) {
  return String(campus.id || campus._id || '');
}

export function isPlayableLiveVideo(videoId?: string) {
  return /^[a-zA-Z0-9_-]{11}$/.test(String(videoId || ''));
}

/** Streams whose campus still exists. Leftover rows for deleted campuses are ignored. */
export function streamsForKnownCampuses<T extends StreamLike>(streams: T[], campuses: CampusLike[]) {
  const ids = new Set(campuses.map(campusRecordId).filter(Boolean));
  return streams.filter((stream) => ids.has(String(stream.campusId || '')));
}

export function preferredLiveCampusId(
  streams: StreamLike[],
  campuses: CampusLike[],
  user?: { campusId?: string; homeCampusId?: string },
) {
  const known = streamsForKnownCampuses(streams, campuses);
  const live = known.filter((stream) => stream.isLive && isPlayableLiveVideo(stream.videoId));
  if (live.length > 0) {
    live.sort((a, b) => {
      const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return timeB - timeA;
    });
    return String(live[0].campusId);
  }

  const ids = campuses.map(campusRecordId).filter(Boolean);
  const home = user?.campusId === 'global' && user.homeCampusId ? user.homeCampusId : user?.campusId;
  if (home && ids.includes(String(home))) return String(home);
  return ids[0] || '';
}
