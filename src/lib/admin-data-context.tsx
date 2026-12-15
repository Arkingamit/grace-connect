"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';

import {
  UserRole,
  Group,
  Campus,
  FormFieldType,
  FormFieldOption,
  FormField,
  EventScheduleDay,
  Event,
  EventRegistration,
  Announcement,
  WorshipVideo,
  Sermon,
  SystemSettings,
  SermonSeries,
  FlipCardItem,
  FlipCardConfig,
  GalleryAlbum,
  PrayerRequest,
  LiveStream,
  UserProfile,
} from '@/lib/types';
import { isPublicSermon } from '@/lib/highlight-utils';

export type {
  UserRole,
  Group,
  Campus,
  FormFieldType,
  FormFieldOption,
  FormField,
  EventScheduleDay,
  Event,
  EventRegistration,
  Announcement,
  WorshipVideo,
  Sermon,
  SystemSettings,
  SermonSeries,
  FlipCardItem,
  FlipCardConfig,
  GalleryAlbum,
  PrayerRequest,
  LiveStream,
  UserProfile,
};

import { useEvents } from './hooks/use-events';
import { useAnnouncements } from './hooks/use-announcements';
import { useGallery } from './hooks/use-gallery';
import { useSermons } from './hooks/use-sermons';
import { usePrayers } from './hooks/use-prayers';
import { useCampuses } from './hooks/use-campuses';
import { useUsers } from './hooks/use-users';
import { useMedia } from './hooks/use-media';
import { useSystem } from './hooks/use-system';
import { mapId } from './hooks/utils';

// ── Permissions ────────────────────────────────────────────────────────
export const ROLE_LABELS: Record<UserRole, string> = {
  member: 'Member',
  group_leader: 'FASL Leader',
  campus_leader: 'Campus Pastor',
  admin: 'Admin',
  super_admin: 'IT Team',
  it_team: 'IT Team',
};

/** Core Team Leader = group_leader with campusId === 'global' (cross-campus for their groups) */
export function isCoreTeamLeader(role: UserRole | string, campusId?: string): boolean {
  return role === 'group_leader' && campusId === 'global';
}

/** FASL Leader = group_leader assigned to a specific campus */
export function isFasLeader(role: UserRole | string, campusId?: string): boolean {
  return role === 'group_leader' && campusId !== 'global';
}

/**
 * Returns the context-aware display label for a role.
 * group_leader + campusId === 'global' → 'Core Team Leader'
 * group_leader + specific campus       → 'FASL Leader'
 * All other roles use the standard ROLE_LABELS entry.
 */
export function getRoleLabel(role: UserRole, campusId?: string): string {
  if (role === 'group_leader') {
    return isCoreTeamLeader(role, campusId) ? 'Core Team Leader' : 'FASL Leader';
  }
  return ROLE_LABELS[role] || 'Member';
}

export const ROLE_HIERARCHY: Record<UserRole, number> = {
  member: 0,
  group_leader: 1,
  campus_leader: 2,
  admin: 3,
  super_admin: 4,
  it_team: 4,
};

export function hasPermission(user: UserProfile, module: string): boolean {
  if (ROLE_HIERARCHY[user.role] >= ROLE_HIERARCHY.admin) return true;
  if (!user.permissions) return false;
  return user.permissions.some(p => p.startsWith(`${module}:`));
}

export function canAccessAdmin(user: UserProfile): boolean {
  if (ROLE_HIERARCHY[user.role] >= ROLE_HIERARCHY.group_leader) return true;
  return user.permissions ? user.permissions.length > 0 : false;
}

export function canPublish(role: UserRole): boolean {
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY.group_leader;
}

export function canPublishAllCampuses(role: UserRole): boolean {
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY.admin;
}

export function canViewUsers(role: UserRole): boolean {
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY.group_leader;
}

export function canManageUsers(role: UserRole): boolean {
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY.campus_leader;
}

/** FASL / Core can edit members inside their group (and campus) scope */
export function canEditScopedMembers(role: UserRole): boolean {
  return role === 'group_leader' || canManageUsers(role);
}

/** Campuses + system settings: Admin / IT Team */
export function canManageCampusesAndGroups(role: UserRole): boolean {
  return role === 'super_admin' || role === 'admin';
}

/** Live auto-check frequency (interval + window): IT Team only */
export function canManageLiveFrequency(role: UserRole): boolean {
  return role === 'super_admin';
}

/** Create/manage groups + appoint FASL / Core leaders: Campus Leader and above */
export function canManageGroups(role: UserRole): boolean {
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY.campus_leader;
}

export function canAppointRole(appointerRole: UserRole, targetRole: UserRole): boolean {
  if (appointerRole === 'super_admin') return true;
  if (appointerRole === 'admin' && ROLE_HIERARCHY[targetRole] <= ROLE_HIERARCHY.campus_leader) return true;
  if (appointerRole === 'campus_leader' && (targetRole === 'group_leader' || targetRole === 'member')) return true;
  return false;
}

export function getAssignableRoles(role: UserRole): UserRole[] {
  if (role === 'super_admin') return ['member', 'group_leader', 'campus_leader', 'admin', 'super_admin'];
  if (role === 'admin') return ['member', 'group_leader', 'campus_leader'];
  if (role === 'campus_leader') return ['member', 'group_leader'];
  return [];
}

/** Get group names visible for a given campus (global + campus-specific) */
export function getGroupsForCampus(groupScopes: Group[], campusId: string): string[] {
  if (campusId === 'global') {
    return groupScopes.map(g => g.name);
  }
  return groupScopes
    .filter(g => g.scope === 'global' || g.scope === campusId)
    .map(g => g.name);
}

/**
 * Returns the campuses a user is allowed to target based on their role and permissions.
 */
export function getAllowedCampuses(user: UserProfile, campuses: Campus[], moduleName?: string): Campus[] {
  if (user.role === 'admin' || user.role === 'super_admin' || isCoreTeamLeader(user.role, user.campusId)) {
    return campuses;
  }
  if (moduleName && user.permissions) {
    if (user.permissions.includes(`${moduleName}:global`)) {
      return campuses;
    }
    const modulePrefix = `${moduleName}:`;
    const allowedCampusPerms = user.permissions
      .filter(p => p.startsWith(modulePrefix) && p !== `${moduleName}:global`)
      .map(p => p.split(':')[1]);
      
    if (allowedCampusPerms.length > 0) {
      return campuses.filter(c => allowedCampusPerms.includes(c.id));
    }
  }
  return campuses.filter(c => c.id === user.campusId);
}

/**
 * Returns the group names a user is allowed to target.
 */
export function getAllowedGroups(
  user: UserProfile,
  groupScopes: Group[],
  moduleName?: string
): string[] {
  if (user.role === 'admin' || user.role === 'super_admin') {
    return groupScopes.map(g => g.name);
  }
  if (user.role === 'campus_leader') {
    return groupScopes
      .filter((group) => group.scope === user.campusId)
      .map((group) => group.name);
  }
  // group_leader: only their own groups
  return user.groups || [];
}

/**
 * Whether the user has global (all-campus) scope for a module.
 */
export function hasGlobalScope(user: UserProfile, moduleName?: string): boolean {
  if (user.role === 'admin' || user.role === 'super_admin' || isCoreTeamLeader(user.role, user.campusId)) {
    return true;
  }
  if (moduleName && user.permissions?.includes(`${moduleName}:global`)) {
    return true;
  }
  return false;
}

// ── Default Groups (kept client-side for now) ──────────────────────────
const defaultGroups: string[] = [
  'Young Adults', 'Families', 'Men', 'Women',
  'Seniors', 'New Members', 'Couples', 'Youth',
];

const defaultGroupScopes: Group[] = defaultGroups.map(name => ({ name, scope: 'global' }));

const defaultCurrentUser: UserProfile = {
  id: '1', name: 'Super Admin', email: 'superadmin@grace.org',
  role: 'super_admin', campusId: 'main', groups: [],
};

// ── Context ────────────────────────────────────────────────────────────
interface AdminDataContextType {
  // Loading
  isLoading: boolean;

  // Data
  campuses: Campus[];
  groups: string[];
  groupScopes: Group[];
  events: Event[];
  eventRegistrations: EventRegistration[];
  announcements: Announcement[];
  users: UserProfile[];
  worshipVideos: WorshipVideo[];
  sermons: Sermon[];
  sermonSeries: SermonSeries[];
  currentUser: UserProfile;
  galleryAlbumUrl: string;
  galleryAlbums: GalleryAlbum[];
  liveStreams: LiveStream[];
  prayerRequests: PrayerRequest[];
  broadcasts: any[];
  flipCardConfig: FlipCardConfig;
  systemSettings: SystemSettings | null;

  // Setters
  setCurrentUser: (user: UserProfile) => void;
  setGalleryAlbumUrl: (url: string) => void;

  // Live Streams CRUD
  updateLiveStream: (campusId: string, updates: Partial<LiveStream>) => void;
  refreshLiveStreams: () => Promise<void>;

  // Gallery CRUD
  addGalleryAlbum: (album: Omit<GalleryAlbum, 'id'>) => Promise<boolean>;
  updateGalleryAlbum: (id: string, album: Partial<GalleryAlbum>) => Promise<boolean>;
  deleteGalleryAlbum: (id: string) => void;
  reorderGalleryAlbums: (albums: GalleryAlbum[]) => void;

  // Events CRUD
  addEvent: (event: Omit<Event, 'id' | 'createdAt'>) => void;
  updateEvent: (id: string, event: Partial<Event>, updateSeries?: boolean) => void;
  deleteEvent: (id: string, deleteSeries?: boolean) => void;
  addEventRegistration: (reg: Omit<EventRegistration, 'id' | 'registeredAt'>) => void;
  updateEventRegistration: (id: string, reg: Partial<EventRegistration>) => void;
  getEventRegistrations: (eventId: string) => EventRegistration[];

  // Announcements CRUD
  addAnnouncement: (a: Omit<Announcement, 'id' | 'createdAt'>) => void;
  updateAnnouncement: (id: string, a: Partial<Announcement>) => void;
  deleteAnnouncement: (id: string) => void;

  // Users CRUD
  addUser: (user: Omit<UserProfile, 'id'>) => void;
  updateUser: (id: string, updates: Partial<UserProfile>) => void;
  deleteUser: (id: string) => void;

  // Worship Videos CRUD
  addWorshipVideo: (video: Omit<WorshipVideo, 'id'>) => void;
  updateWorshipVideo: (id: string, video: Partial<WorshipVideo>) => void;
  deleteWorshipVideo: (id: string) => void;

  // Sermons CRUD
  addSermon: (sermon: Omit<Sermon, 'id' | 'views' | 'likes'>) => void;
  updateSermon: (id: string, sermon: Partial<Sermon>) => void;
  deleteSermon: (id: string) => void;
  reorderSermons: (sermons: Sermon[]) => void;

  // Sermon Series CRUD
  addSermonSeries: (series: Omit<SermonSeries, 'id'>) => void;
  updateSermonSeries: (id: string, series: Partial<SermonSeries>) => void;
  deleteSermonSeries: (id: string) => void;

  // Campuses & Groups CRUD
  addCampus: (campus: Omit<Campus, 'id'>) => Promise<{ success: boolean; error?: string }>;
  updateCampus: (id: string, updates: Partial<Campus>) => Promise<{ success: boolean; error?: string }>;
  deleteCampus: (id: string) => void;
  addGroup: (name: string, scope?: string, leaderId?: string, coreGroupId?: string, replicateOnCampuses?: boolean) => Promise<{ success: boolean; error?: string; group?: any; leader?: any; campusGroups?: { id: string; name: string; scope: string; coreGroupId: string }[]; campusGroupErrors?: string[] } | void>;
  updateGroup: (id: string, updates: { name?: string; scope?: string }) => Promise<{ success: boolean; error?: string; group?: any }>;
  deleteGroup: (name: string, scope: string, id?: string, deleteLinked?: boolean) => Promise<{ success: boolean; error?: string; deletedCount?: number } | void>;
  updateGroupScope: (name: string, scope: string) => void;
  updateFlipCardConfig: (config: FlipCardConfig) => void;

  // Prayer Requests
  approvePrayerRequest: (id: string, options?: { sendNotification?: boolean; targetGroups?: string[]; targetCampuses?: string[] }) => void;
  deletePrayerRequest: (id: string) => void;
  getPendingPrayerRequests: (campusId?: string) => PrayerRequest[];

  // Filtering
  getVisibleAnnouncements: (campusId: string, groups: string[], role?: string) => Announcement[];
  getVisibleEvents: (campusId: string, groups: string[], role?: string) => Event[];
  getVisibleGalleryAlbums: (campusId: string, groups: string[], role?: string) => GalleryAlbum[];
  getVisibleSermons: (campusId: string, groups: string[], role?: string) => Sermon[];
  getVisibleBroadcasts: (campusId: string, groups: string[], role?: string) => any[];

  /** Re-fetch member-facing lists (events, announcements, gallery, …). */
  refreshPublicData: () => Promise<void>;

  // System Settings
  updateSystemSettings: (settings: Partial<SystemSettings>) => Promise<void>;
}

const AdminDataContext = createContext<AdminDataContextType | null>(null);

export function AdminDataProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUserState] = useState<UserProfile>(defaultCurrentUser);
  const [broadcasts, setBroadcasts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Use the extracted hooks
  const { events, setEvents, eventRegistrations, setEventRegistrations, addEvent, updateEvent, deleteEvent, addEventRegistration, updateEventRegistration, getEventRegistrations } = useEvents();
  const { announcements, setAnnouncements, addAnnouncement, updateAnnouncement, deleteAnnouncement } = useAnnouncements();
  const { galleryAlbums, setGalleryAlbums, galleryAlbumUrl, setGalleryAlbumUrl, addGalleryAlbum, updateGalleryAlbum, deleteGalleryAlbum, reorderGalleryAlbums } = useGallery();
  const { sermons, setSermons, sermonSeries, setSermonSeries, addSermon, updateSermon, deleteSermon, reorderSermons, addSermonSeries, updateSermonSeries, deleteSermonSeries } = useSermons();
  const { prayerRequests, setPrayerRequests, updatePrayerStatus, deletePrayerRequest } = usePrayers();
  const { campuses, setCampuses, groups, setGroups, groupScopes, setGroupScopes, addCampus, updateCampus, deleteCampus, addGroup, deleteGroup } = useCampuses();
  const { users, setUsers, addUser, updateUser, deleteUser } = useUsers();
  const { worshipVideos, setWorshipVideos, liveStreams, setLiveStreams, addWorshipVideo, updateWorshipVideo, deleteWorshipVideo, updateLiveStream } = useMedia();
  const { systemSettings, setSystemSettings, flipCardConfig, updateFlipCardConfig } = useSystem();

  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith('/admin') || pathname?.startsWith('/notifications');

  const refreshPublicData = useCallback(async () => {
    const fetchJson = async (url: string) => {
      const res = await fetch(url, { credentials: 'include', cache: 'no-store' }).catch(() => null);
      return res;
    };
    const asList = async (res: Response | null) => {
      if (!res?.ok) return res?.status === 401 ? [] : null;
      const payload = await res.json().catch(() => null);
      return Array.isArray(payload) ? payload : [];
    };

    try {
      const [
        eventsRes,
        announcementsRes,
        campusesRes,
        galleryRes,
        sermonsRes,
        sermonSeriesRes,
        worshipVideosRes,
        liveStreamsRes,
        settingsRes,
        broadcastsRes,
      ] = await Promise.all([
        fetchJson('/api/admin/events'),
        fetchJson('/api/admin/announcements'),
        fetchJson('/api/campuses'),
        fetchJson('/api/admin/media/gallery'),
        fetchJson('/api/admin/media/sermons'),
        fetchJson('/api/admin/media/sermon-series'),
        fetchJson('/api/admin/media/worship-videos'),
        fetchJson('/api/admin/media/livestreams'),
        fetchJson('/api/system/settings'),
        fetchJson('/api/broadcasts'),
      ]);

      const rawEvents = await asList(eventsRes);
      if (rawEvents) {
        setEvents(rawEvents.map((e: any) => ({
          ...mapId(e),
          date: e.date || e.startTime?.split('T')[0] || '',
          time: e.time || e.startTime?.split('T')[1]?.substring(0, 5) || '',
          endTime: e.endTime || e.endTime?.split('T')[1]?.substring(0, 5) || '',
        })));
      }
      const rawAnnouncements = await asList(announcementsRes);
      if (rawAnnouncements) setAnnouncements(rawAnnouncements.map(mapId));
      const rawCampuses = await asList(campusesRes);
      if (rawCampuses) setCampuses(rawCampuses.map(mapId));
      const rawGallery = await asList(galleryRes);
      if (rawGallery) setGalleryAlbums(rawGallery.map(mapId));
      const rawSermons = await asList(sermonsRes);
      if (rawSermons) setSermons(rawSermons.map(mapId));
      const rawSeries = await asList(sermonSeriesRes);
      if (rawSeries) setSermonSeries(rawSeries.map(mapId));
      const rawWorship = await asList(worshipVideosRes);
      if (rawWorship) setWorshipVideos(rawWorship.map(mapId));
      const rawLive = await asList(liveStreamsRes);
      if (rawLive) setLiveStreams(rawLive.map(mapId));
      if (settingsRes?.ok) setSystemSettings(await settingsRes.json());
      const rawBroadcasts = await asList(broadcastsRes);
      if (rawBroadcasts) setBroadcasts(rawBroadcasts.map(mapId));
    } catch (err) {
      console.error('Failed to fetch public data:', err);
    }
  }, [
    setEvents, setAnnouncements, setCampuses, setGalleryAlbums, setSermons,
    setSermonSeries, setWorshipVideos, setLiveStreams, setSystemSettings, setBroadcasts,
  ]);

  // ── Fetch Initial Data ────────────────────────────────────────────────
  useEffect(() => {
    const timeout = window.setTimeout(() => setIsLoading(false), 5000);
    refreshPublicData().finally(() => {
      window.clearTimeout(timeout);
      setIsLoading(false);
    });
  }, [refreshPublicData]);

  useEffect(() => {
    let retryTimer: number | undefined;
    const onSessionDataRefresh = () => {
      void refreshPublicData();
    };
    const onSessionChanged = () => {
      void refreshPublicData();
      window.clearTimeout(retryTimer);
      // Native WebView can apply the session cookie a beat after login.
      retryTimer = window.setTimeout(() => {
        void refreshPublicData();
      }, 400);
    };
    window.addEventListener('grace-membership-updated', onSessionDataRefresh);
    window.addEventListener('grace-session-changed', onSessionChanged);
    return () => {
      window.clearTimeout(retryTimer);
      window.removeEventListener('grace-membership-updated', onSessionDataRefresh);
      window.removeEventListener('grace-session-changed', onSessionChanged);
    };
  }, [refreshPublicData]);

  useEffect(() => {
    if (!isAdminRoute) return;
    const fetchAdminData = async () => {
      try {
        const [usersRes, eventRegistrationsRes, groupsRes, prayersRes, campusesRes] = await Promise.all([
          fetch('/api/admin/users').catch(() => null),
          fetch('/api/admin/event-registrations').catch(() => null),
          fetch('/api/admin/groups').catch(() => null),
          fetch('/api/admin/prayers').catch(() => null),
          fetch('/api/admin/campuses').catch(() => null),
        ]);

        if (usersRes?.ok) {
          const rawUsers = await usersRes.json();
          setUsers(rawUsers.map((u: any) => ({
            id: u._id || u.id,
            _id: u._id || u.id,
            name: u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim(),
            firstName: u.firstName,
            middleName: u.middleName,
            lastName: u.lastName,
            email: u.email,
            role: u.role,
            campusId: u.campusId,
            homeCampusId: u.homeCampusId || '',
            groups: u.groups || [],
            gender: u.gender,
            birthday: u.birthday,
            maritalStatus: u.maritalStatus,
            marriageDate: u.marriageDate,
            phone: u.phone,
            whatsapp: u.whatsapp,
            parentAccountId: u.parentAccountId ? String(u.parentAccountId) : undefined,
            parentName: u.parentName || undefined,
            isLinkedProfile: !!u.isLinkedProfile || (typeof u.email === 'string' && (u.email.startsWith('linked_') || u.email.endsWith('@family.internal'))),
            status: u.status,
            createdBy: u.createdBy ? String(u.createdBy) : undefined,
          })));
        }
        if (campusesRes?.ok) setCampuses(rawToMapped(await campusesRes.json()));
        if (eventRegistrationsRes?.ok) setEventRegistrations(rawToMapped(await eventRegistrationsRes.json()));
        if (prayersRes?.ok) setPrayerRequests(rawToMapped(await prayersRes.json()));
        if (groupsRes?.ok) {
          const rawGroups = await groupsRes.json();
          const mappedGroups = rawToMapped(rawGroups);
          setGroupScopes(mappedGroups.map((g: any) => ({
            name: g.name,
            scope: g.scope,
            id: g.id || g._id,
            coreGroupId: g.coreGroupId ? String(g.coreGroupId) : null,
          })));
          setGroups(mappedGroups.map((g: any) => g.name));
        }
      } catch (err) {
        console.error('Failed to fetch admin data:', err);
      }
    };
    fetchAdminData();
  }, [isAdminRoute]);

  const rawToMapped = (arr: any[]) => arr.map(mapId);

  const setCurrentUser = useCallback((u: UserProfile) => setCurrentUserState(u), []);

  const approvePrayerRequest = useCallback((
    id: string,
    options?: { sendNotification?: boolean; targetGroups?: string[]; targetCampuses?: string[] }
  ) => updatePrayerStatus(id, 'approved', options), [updatePrayerStatus]);

  const getPendingPrayerRequests = useCallback((campusId?: string) => {
    return prayerRequests.filter(p => p.status === 'pending' && (!campusId || campusId === 'all' || p.campusId === campusId));
  }, [prayerRequests]);

  const updateGroupScope = useCallback(async (name: string, scope: string) => {
    const group = groupScopes.find(g => g.name === name);
    if (group && (group as any).id) {
      const id = (group as any).id;
      const res = await fetch(`/api/admin/groups/${id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope }),
      });
      if (res.ok) {
        setGroupScopes(prev => prev.map(g => g.name === name ? { ...g, scope } : g));
      }
    }
  }, [groupScopes]);

  const updateGroup = useCallback(async (id: string, updates: { name?: string; scope?: string; coreGroupId?: string | null; leaderId?: string }) => {
    const res = await fetch(`/api/admin/groups/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { success: false, error: data.error || 'Failed to update group' };
    }
    const updated = await res.json();
    setGroupScopes(prev => prev.map(g => (g as any).id === id ? { ...g, name: updated.name, scope: updated.scope, coreGroupId: updated.coreGroupId } : g));
    if (updates.name) {
      setGroups(prev => prev.map(n => {
        const oldGroup = groupScopes.find(g => (g as any).id === id);
        return oldGroup && n === oldGroup.name ? updated.name : n;
      }));
      setUsers(prev => prev.map(u => ({
        ...u,
        groups: u.groups.map(gName => {
          const oldGroup = groupScopes.find(g => (g as any).id === id);
          return oldGroup && gName === oldGroup.name ? updated.name : gName;
        })
      })));
    }
    if (updates.leaderId) {
      setUsers(prev => prev.map(u => {
        if (u.id === updates.leaderId) {
          const nextGroups = Array.from(new Set([...u.groups, updated.name]));
          let newRole = u.role;
          let newCampusId = u.campusId;
          let newHomeCampusId = u.homeCampusId;
          if (u.role === 'member') {
            newRole = 'group_leader';
            if (updated.scope === 'global') {
              newCampusId = 'global';
              if (u.campusId && u.campusId !== 'global') newHomeCampusId = u.campusId;
            } else {
              newCampusId = updated.scope;
              newHomeCampusId = '';
            }
          }
          return { ...u, groups: nextGroups, role: newRole, campusId: newCampusId, homeCampusId: newHomeCampusId };
        }
        return u;
      }));
    }
    return { success: true, group: updated };
  }, [groupScopes]);


  const updateSystemSettings = useCallback(async (s: Partial<SystemSettings>) => {
    const res = await fetch('/api/system/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(s),
    });
    if (res.ok) {
      setSystemSettings(await res.json());
      return;
    }
    throw new Error('Failed to update system settings');
  }, []);

  const checkVisibility = (item: any, campusId: string, userGroups: string[], role?: string) => {
    if (role === 'super_admin' || role === 'admin') return true;
    const campusMatch = !item.targetCampuses || item.targetCampuses.length === 0 || item.targetCampuses.includes('all') || item.targetCampuses.includes(campusId);
    if (!campusMatch) return false;
    if (item.excludeCampuses && item.excludeCampuses.includes(campusId)) return false;
    const groupMatch = !item.targetGroups || item.targetGroups.length === 0 || item.targetGroups.includes('all') || item.targetGroups.some((g: string) => userGroups.includes(g));
    if (!groupMatch) return false;
    if (item.excludeGroups && item.excludeGroups.some((g: string) => userGroups.includes(g))) return false;
    return true;
  };

  const getVisibleAnnouncements = useCallback((cId: string, grps: string[], r?: string) => announcements.filter(a => checkVisibility(a, cId, grps, r)), [announcements]);
  const getVisibleEvents = useCallback((cId: string, grps: string[], r?: string) => events.filter(e => checkVisibility(e, cId, grps, r)), [events]);
  const getVisibleGalleryAlbums = useCallback((cId: string, grps: string[], r?: string) => galleryAlbums.filter(a => checkVisibility(a, cId, grps, r)), [galleryAlbums]);
  const getVisibleSermons = useCallback((cId: string, grps: string[], r?: string) => sermons.filter(s => {
    const guest = !r || r === 'guest';
    if (guest) return isPublicSermon(s);
    if (s.visibleToMembers === false) return false;
    return checkVisibility(s, cId, grps, r);
  }), [sermons]);
  const getVisibleBroadcasts = useCallback((cId: string, grps: string[], r?: string) => broadcasts.filter(b => checkVisibility(b, cId, grps, r)), [broadcasts]);

  const refreshLiveStreams = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/media/livestreams', { cache: 'no-store' });
      if (!res.ok) return;
      const raw = await res.json();
      if (Array.isArray(raw)) setLiveStreams(raw.map(mapId));
    } catch {
      // The next poll tries again.
    }
  }, [setLiveStreams]);

  return (
    <AdminDataContext.Provider
      value={{
        isLoading,
        campuses, groups, groupScopes, events, eventRegistrations, announcements, users, worshipVideos,
        sermons, sermonSeries, currentUser, galleryAlbumUrl, galleryAlbums, liveStreams, prayerRequests, broadcasts,
        flipCardConfig, systemSettings,
        setCurrentUser, setGalleryAlbumUrl,
        updateLiveStream,
        refreshLiveStreams,
        addGalleryAlbum, updateGalleryAlbum, deleteGalleryAlbum, reorderGalleryAlbums,
        addEvent, updateEvent, deleteEvent, addEventRegistration, updateEventRegistration, getEventRegistrations,
        addAnnouncement, updateAnnouncement, deleteAnnouncement,
        addUser, updateUser, deleteUser,
        addWorshipVideo, updateWorshipVideo, deleteWorshipVideo,
        addSermon, updateSermon, deleteSermon, reorderSermons,
        addSermonSeries, updateSermonSeries, deleteSermonSeries,
        addCampus, updateCampus, deleteCampus, addGroup, updateGroup, deleteGroup, updateGroupScope, updateFlipCardConfig,
        approvePrayerRequest, deletePrayerRequest, getPendingPrayerRequests,
        getVisibleAnnouncements, getVisibleEvents, getVisibleGalleryAlbums, getVisibleSermons, getVisibleBroadcasts,
        updateSystemSettings,
        refreshPublicData,
      }}
    >
      {children}
    </AdminDataContext.Provider>
  );
}

export function useAdminData() {
  const context = useContext(AdminDataContext);
  if (!context) {
    throw new Error('useAdminData must be used within an AdminDataProvider');
  }
  return context;
}
