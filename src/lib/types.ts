export type UserRole = 'member' | 'group_leader' | 'campus_leader' | 'admin' | 'super_admin' | 'it_team';
export type MemberStatus = 'pending' | 'approved' | 'rejected';

// Group scope: 'global' means visible everywhere; a campusId means campus-specific
export interface Group {
  id?: string;
  name: string;
  scope: 'global' | string; // 'global' or a campusId
  /** Linked Core (global) group id when this is a campus FASL group */
  coreGroupId?: string | null;
}

export interface Campus {
  id: string;
  _id?: string;
  name: string;
  pastor: string;
  address?: string;
  city?: string;
  zipCode?: string;
  phone?: string;
  email?: string;
  serviceTimes?: { day: string; times: string[] }[];
  latitude?: number;
  longitude?: number;
  prayerBroadcastLevel?: 'all_campuses' | 'campus_only' | 'group_only';
}

export type FormFieldType = 'text' | 'textarea' | 'radio' | 'checkbox' | 'select' | 'date' | 'number' | 'email' | 'phone' | 'time' | 'linear_scale';

export interface FormFieldOption {
  id: string;
  label: string;
}

export interface FormField {
  id: string;
  type: FormFieldType;
  label: string;
  required: boolean;
  description?: string;
  options?: FormFieldOption[];
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
  scaleLabels?: Record<number, string>;
}

export interface EventScheduleDay {
  date: string;
  startTime: string;
  endTime: string;
  label?: string; // e.g. "Day 1 - Opening Ceremony"
}

export interface Event {
  id: string;
  _id?: string;
  title: string;
  description: string;
  date: string;
  time: string;
  endTime: string;
  location: string;
  category: string;
  capacity: number;
  registered: number;
  image: string | null;
  recurring: boolean;
  recurrencePattern?: 'weekly' | 'biweekly' | 'monthly' | 'custom' | 'custom_monthly';
  recurrenceDay?: string;
  recurrenceWeekOfMonth?: string; // '1st', '2nd', '3rd', '4th', 'last'
  recurrenceEndDate?: string;
  recurrenceNote?: string;
  seriesId?: string;
  isSeriesTemplate?: boolean;
  nextOccurrence?: string;
  lastTriggered?: string;
  mapUrl?: string;
  host: string;
  targetCampuses: string[];
  targetGroups: string[];
  excludeCampuses?: string[];
  excludeGroups?: string[];
  createdAt: string;
  googlePhotosUrl?: string;
  formFields?: FormField[];
  isMultiDay?: boolean;
  endDate?: string;
  schedule?: EventScheduleDay[];
  reminders?: string[]; // Deprecated
  customReminders?: { daysBefore: number; hoursBefore: number; minutesBefore: number; }[];
  attendanceConfig?: {
    enabled: boolean;
    radius: number;
    latitude: number;
    longitude: number;
    openMinutesBefore: number;
    closeMinutesAfter: number;
  };
  allowResponseEdits?: boolean;
  showOnHighlight?: boolean;
  highlightDurationHours?: number;
  highlightExpiresAt?: string | null;
}

export interface EventRegistration {
  id: string;
  _id?: string;
  eventId: string;
  userId?: string;
  userName: string;
  userEmail: string;
  registeredAt: string;
  responses: Record<string, string | string[]>;
}

export interface Announcement {
  id: string;
  _id?: string;
  title: string;
  content: string;
  isPinned: boolean;
  reminderDate?: string;
  reminderTime?: string;
  image?: string;
  reactions: number;
  targetCampuses: string[];
  targetGroups: string[];
  excludeCampuses?: string[];
  excludeGroups?: string[];
  createdAt: string;
  isRecurring?: boolean;
  recurrencePattern?: 'weekly' | 'biweekly' | 'monthly' | 'custom' | 'custom_monthly';
  recurrenceDay?: string; // e.g. 'Sunday', 'Monday', or '1st Sunday'
  recurrenceWeekOfMonth?: string;
  recurrenceEndDate?: string; // optional end date for recurring
  recurrenceNote?: string; // e.g. 'Every Sunday at 10 AM'
  nextOccurrence?: string;
  lastTriggered?: string;
  endDate?: string;
  endTime?: string;
  customReminders?: { daysBefore: number; hoursBefore: number; minutesBefore: number; }[];
  showOnHighlight?: boolean;
  highlightDurationHours?: number;
  highlightExpiresAt?: string | null;
}

export interface WorshipVideo {
  id: string;
  _id?: string;
  title: string;
  videoId: string;
  isFeatured?: boolean;
  categories?: string[];
  artist?: string;
  album?: string;
  duration?: string;
  showOnHighlight?: boolean;
  highlightDurationHours?: number;
  highlightExpiresAt?: string | null;
}

export interface Sermon {
  id: string;
  _id?: string;
  seriesId?: string | null;
  title: string;
  pastor: string;
  date: string;
  duration: string;
  videoId: string;
  description: string;
  materials?: { title: string; url: string; type?: string }[];
  views: number;
  likes: number;
  isFeatured?: boolean;
  sortOrder?: number;
  category?: string;
  targetCampuses?: string[];
  targetGroups?: string[];
  excludeCampuses?: string[];
  excludeGroups?: string[];
  /** When true, guests and unregistered visitors can watch this sermon. */
  visibleToGuests?: boolean;
  /** When false, signed-in members do not see this sermon. Defaults to visible. */
  visibleToMembers?: boolean;
  showOnHighlight?: boolean;
  highlightDurationHours?: number;
  highlightExpiresAt?: string | null;
}

export interface SystemSettings {
  id?: string;
  _id?: string;
  /** @deprecated Prefer platform-specific min versions */
  minAppVersion: string;
  minAppVersionAndroid?: string;
  minAppVersionIos?: string;
  latestAppVersionAndroid?: string;
  latestAppVersionIos?: string;
  androidStoreUrl?: string;
  iosStoreUrl?: string;
  forceUpdateMessage?: string;
  statsMembers?: number;
  statsGroups?: number;
  statsYears?: number;
}

export interface SermonSeries {
  id: string;
  _id?: string;
  title: string;
  description: string;
  category: string;
  /** When true, guests can see this series and its sermons. */
  visibleToGuests?: boolean;
}

export interface FlipCardItem {
  id: string;
  type: 'event' | 'announcement' | 'prayer' | 'sermon' | 'worship_video' | 'note' | 'custom' | 'gallery';
  itemId?: string;
  title?: string;
  description?: string;
  buttonText?: string;
  buttonLink?: string;
  /** Audience targeting (same pattern as events / announcements) */
  targetCampuses?: string[];
  targetGroups?: string[];
  excludeCampuses?: string[];
  excludeGroups?: string[];
  /** 0 = Forever; otherwise hours until expiry */
  highlightDurationHours?: number;
  highlightExpiresAt?: string | null;
}

export interface FlipCardConfig {
  isActive: boolean;
  items: FlipCardItem[];
}

export interface GalleryAlbum {
  id: string;
  _id?: string;
  title: string;
  description: string;
  url: string;
  category?: string;
  coverImage?: string;
  mediaType?: 'both' | 'photos' | 'videos';
  videoUrl?: string;
  duration?: string;
  viewCount?: string;
  date?: string;
  sortOrder?: number;
  targetCampuses?: string[];
  targetGroups?: string[];
  excludeCampuses?: string[];
  excludeGroups?: string[];
  showOnHighlight?: boolean;
  highlightDurationHours?: number;
  highlightExpiresAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export function getAlbumTimestamp(album: { createdAt?: string | Date; _id?: string; id?: string }): number {
  if (album.createdAt) {
    const t = new Date(album.createdAt).getTime();
    if (!isNaN(t) && t > 0) return t;
  }
  const idStr = album._id || album.id;
  if (idStr && typeof idStr === 'string' && idStr.length >= 8) {
    const hex = idStr.substring(0, 8);
    if (/^[0-9a-fA-F]{8}$/.test(hex)) {
      const t = parseInt(hex, 16) * 1000;
      if (!isNaN(t) && t > 0) return t;
    }
  }
  return 0;
}

export interface PrayerRequest {
  id: string;
  _id?: string;
  title: string;
  content: string;
  authorName: string;
  submitterName?: string;
  submitterEmail?: string;
  submitterPhone?: string;
  campusId: string;
  isAnonymous: boolean;
  privacy: 'public' | 'members' | 'staff';
  category: string;
  prayedCount: number;
  comments: number;
  status: 'pending' | 'approved' | 'rejected';
  targetCampuses?: string[];
  targetGroups?: string[];
  isBroadcast?: boolean;
  createdAt: string;
}

export interface LiveAutoChecker {
  id: string;
  name?: string;
  enabled: boolean;
  youtubeChannelId: string;
  recurrencePattern?: 'weekly' | 'custom' | 'custom_monthly';
  recurrenceDay?: string;
  recurrenceWeekOfMonth?: string;
  time?: string;
  checkIntervalSeconds?: number;
  checkWindowMinutes?: number;
  lastAutoChecked?: string;
}

export interface LiveStream {
  id?: string;
  _id?: string;
  campusId: string;
  videoId: string;
  isLive: boolean;
  title: string;
  description: string;
  isAutoEnabled?: boolean;
  youtubeChannelId?: string;
  recurrencePattern?: 'weekly' | 'custom' | 'custom_monthly';
  recurrenceDay?: string;
  recurrenceWeekOfMonth?: string;
  time?: string;
  checkIntervalSeconds?: number;
  checkWindowMinutes?: number;
  autoCheckers?: LiveAutoChecker[];
  liveSource?: 'manual' | 'auto';
  liveSourceCheckerId?: string;
  notifyWhenLive?: boolean;
  lastLiveNotifiedVideoId?: string;
}

export interface UserProfile {
  id: string;
  _id?: string;
  name: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  email: string;
  role: UserRole;
  campusId: string;
  /** Campus a Core leader belongs to for audience targeting. */
  homeCampusId?: string;
  groups: string[];
  gender?: 'male' | 'female';
  birthday?: string;
  maritalStatus?: 'single' | 'married';
  marriageDate?: string;
  phone?: string;
  whatsapp?: string;
  status?: string;
  createdBy?: string;
  parentAccountId?: string;
  parentName?: string;
  isLinkedProfile?: boolean;
  permissions?: string[];
  avatar?: string;
}

export interface ChurchMember {
  id: string;
  _id?: string;
  name?: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  gender?: 'male' | 'female';
  birthday?: string;
  maritalStatus?: 'single' | 'married';
  marriageDate?: string;
  campusId?: string;
  homeCampusId?: string;
  email: string;
  phone?: string;
  whatsapp?: string;
  password?: string;
  createdAt: string;
  status: MemberStatus;
  groups: string[];
  leaderGroups?: string[];
  qrCode?: string;
  avatar?: string;
  familyMemberId?: string;
  parentAccountId?: string;
  isLinkedProfile?: boolean;
  role?: string;
  createdBy?: string;
  permissions?: string[];
  rejectionReason?: string;
  rejectionNote?: string;
  rejectedAt?: string;
  dismissedNotificationIds?: string[];
}

export interface AuthSession {
  memberId: string;
  email: string;
  name: string;
  role: string;
  status?: MemberStatus | string;
  permissions?: string[];
  avatar?: string;
  campusId?: string;
  homeCampusId?: string;
  groups?: string[];
  createdAt?: string;
  dismissedNotificationIds?: string[];
}
