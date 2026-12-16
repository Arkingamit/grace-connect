"use client";

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { ChevronLeft, Bell, Megaphone, User as UserIcon, Check, X, ShieldAlert, Users, CheckCircle, Link2, Music, Heart, Calendar, Image as ImageIcon, BookOpen, FileText, Radio } from 'lucide-react';
import { useAdminData } from '@/lib/admin-data-context';
import { audienceCampusId } from '@/lib/audience-campus';
import { useAuth } from '@/lib/auth-context';
import { getNotificationDeepLink } from '@/lib/notification-links';
import { isPublishedAfterRegistration } from '@/lib/notification-cutoff';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { AssignGroupsPicker } from '@/components/admin/assign-groups-picker';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { RejectMemberDialog } from '@/components/ui/reject-member-dialog';

const DISMISSED_KEY = 'grace_dismissed_notifications';

function readDismissedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored = localStorage.getItem(DISMISSED_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function writeDismissedIds(ids: string[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids));
}

export default function NotificationsPage() {
  const { announcements, campuses, groupScopes, getVisibleAnnouncements } = useAdminData();
  const { session, sessionMember } = useAuth();

  const [dbNotifications, setDbNotifications] = useState<any[]>([]);
  const [pendingPrayers, setPendingPrayers] = useState<any[]>([]);
  const [pendingUsers, setPendingUsers] = useState<any[]>([]);
  const [usersById, setUsersById] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [approveDialogUser, setApproveDialogUser] = useState<any | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [access, setAccess] = useState<'member' | 'fasl' | 'core'>('member');
  const [localGroupScopes, setLocalGroupScopes] = useState<any[]>([]);
  const [approving, setApproving] = useState(false);
  const [rejectDialogUser, setRejectDialogUser] = useState<any | null>(null);
  const [rejecting, setRejecting] = useState(false);

  useEffect(() => {
    const handleSync = (e?: any) => {
      const ids: string[] = e?.detail?.dismissedIds || readDismissedIds();
      setDismissedIds(ids);
    };
    handleSync();

    const loadNotifications = () => {
      fetch('/api/notifications')
        .then(res => res.ok ? res.json() : [])
        .then(data => {
          if (Array.isArray(data)) setDbNotifications(data);
        })
        .catch(() => {});
    };
    loadNotifications();
    window.addEventListener('focus', loadNotifications);
    const timer = window.setInterval(loadNotifications, 15000);

    window.addEventListener('grace_notifications_dismissed_sync', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('focus', loadNotifications);
      window.clearInterval(timer);
      window.removeEventListener('grace_notifications_dismissed_sync', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  useEffect(() => {
    if (sessionMember?.dismissedNotificationIds?.length) {
      setDismissedIds(prev => Array.from(new Set([...prev, ...sessionMember.dismissedNotificationIds!])));
    }
  }, [sessionMember?.dismissedNotificationIds]);

  const persistDismissed = (idsToAdd: string[]) => {
    if (!idsToAdd.length) return;
    const updated = Array.from(new Set([...readDismissedIds(), ...idsToAdd]));
    writeDismissedIds(updated);
    setDismissedIds(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('grace_notifications_dismissed_sync', {
        detail: { dismissedIds: updated }
      }));
    }
  };

  const canReviewMembers =
    session?.role === 'campus_leader' ||
    session?.role === 'admin' ||
    session?.role === 'super_admin' ||
    (session?.permissions || []).some((permission) => permission.startsWith('members:'));

  useEffect(() => {
    if (!canReviewMembers) return;
    let cancelled = false;
    const loadApprovals = () => {
      Promise.all([
        fetch('/api/admin/prayers').then(res => res.ok ? res.json() : []),
        fetch('/api/admin/users').then(res => res.ok ? res.json() : []),
        fetch('/api/admin/groups').then(res => res.ok ? res.json() : []),
      ]).then(([prayers, users, groupsData]) => {
        if (cancelled) return;
        if (Array.isArray(prayers)) {
          setPendingPrayers(prayers.filter(p => p.status === 'pending'));
        }
        if (Array.isArray(users)) {
          const byId: Record<string, any> = {};
          users.forEach((u: any) => {
            const id = String(u._id || u.id || '');
            if (id) byId[id] = u;
          });
          setUsersById(byId);
          setPendingUsers(users.filter((u: any) => u.status === 'pending'));
        }
        if (Array.isArray(groupsData)) {
          setLocalGroupScopes(groupsData.map((g: any) => ({
            name: g.name,
            scope: g.scope,
            id: g.id || g._id,
            coreGroupId: g.coreGroupId ? String(g.coreGroupId) : null,
          })));
        }
      }).catch(err => console.error("Error fetching admin approvals:", err))
      .finally(() => { if (!cancelled) setLoading(false); });
    };
    setLoading(true);
    loadApprovals();
    window.addEventListener('focus', loadApprovals);
    const timer = window.setInterval(loadApprovals, 15000);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', loadApprovals);
      window.clearInterval(timer);
    };
  }, [canReviewMembers]);

  const getUserDisplayName = (u: any) => {
    const fromParts = [u.firstName, u.middleName, u.lastName].filter(Boolean).join(' ').trim();
    if (fromParts) return fromParts;
    if (u.name && !String(u.name).startsWith('linked_')) return u.name;
    return 'Unknown member';
  };

  const isLinkedPlaceholderEmail = (email?: string) =>
    !!email && (email.startsWith('linked_') || email.endsWith('@family.internal'));

  const getPendingUserMessage = (u: any) => {
    const displayName = getUserDisplayName(u);
    const parentId = u.parentAccountId ? String(u.parentAccountId) : '';
    const parent = parentId ? usersById[parentId] : null;
    const parentName = parent ? getUserDisplayName(parent) : null;
    const isLinked = u.isLinkedProfile || isLinkedPlaceholderEmail(u.email) || !!parentId;

    if (isLinked) {
      if (parentName) {
        return `${displayName} (family profile linked to ${parentName}) is requesting to join as a member.`;
      }
      return `${displayName} (family profile) is requesting to join as a member.`;
    }

    const emailPart = u.email && !isLinkedPlaceholderEmail(u.email) ? ` (${u.email})` : '';
    const roleLabel = u.role && u.role !== 'member'
      ? (u.role === 'group_leader'
          ? (u.campusId === 'global' ? 'Core Team leader' : 'FASL leader')
          : u.role.replace(/_/g, ' '))
      : 'member';
    return `${displayName}${emailPart} is requesting to join as a ${roleLabel}.`;
  };

  const handleApprovePrayer = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/prayers/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'approved' })
      });
      if (res.ok) {
        setPendingPrayers(prev => prev.filter(p => p.id !== id && p._id !== id));
        setDbNotifications(prev => prev.filter((n: any) => !(n.type === 'prayer_review' && String(n.sourceId) === String(id))));
        toast.success("Prayer request approved");
      } else {
        toast.error("Failed to approve prayer");
      }
    } catch (e) {
      toast.error("An error occurred");
    }
  };

  const handleRejectPrayer = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/prayers/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'rejected' })
      });
      if (res.ok) {
        setPendingPrayers(prev => prev.filter(p => p.id !== id && p._id !== id));
        setDbNotifications(prev => prev.filter((n: any) => !(n.type === 'prayer_review' && String(n.sourceId) === String(id))));
        toast.success("Prayer request rejected");
      } else {
        toast.error("Failed to reject prayer");
      }
    } catch (e) {
      toast.error("An error occurred");
    }
  };

  const openApproveDialog = (userId: string) => {
    const user = pendingUsers.find(u => String(u._id || u.id) === String(userId));
    if (!user) {
      toast.error('Member details not found');
      return;
    }
    setApproveDialogUser(user);
    setSelectedGroups([]);
    setAccess('member');
  };

  const toggleGroup = (group: string) => {
    setSelectedGroups(prev =>
      prev.includes(group) ? prev.filter(g => g !== group) : [...prev, group]
    );
  };

  const handleApproveUser = async () => {
    if (!approveDialogUser || selectedGroups.length === 0) return;
    const id = String(approveDialogUser._id || approveDialogUser.id);
    try {
      setApproving(true);
      const qrCode = crypto.randomUUID();
      const role = session?.role || '';
      const canAssignCore = role === 'admin' || role === 'super_admin' || role === 'it_team';
      const canAssignAccess = canAssignCore || role === 'campus_leader';
      const homeCampusId = approveDialogUser.campusId === 'global' ? approveDialogUser.homeCampusId : approveDialogUser.campusId;
      const accessUpdate = !canAssignAccess
        ? undefined
        : access === 'core'
          ? { role: 'group_leader', campusId: 'global', homeCampusId }
          : access === 'fasl'
            ? { role: 'group_leader' }
            : { role: 'member' };
      const res = await fetch(`/api/admin/users/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'approved', groups: selectedGroups, qrCode, ...accessUpdate })
      });
      if (res.ok) {
        setPendingUsers(prev => prev.filter(u => String(u.id) !== id && String(u._id) !== id));
        setApproveDialogUser(null);
        setSelectedGroups([]);
        setAccess('member');
        toast.success('Member registration approved');
      } else {
        toast.error('Failed to approve member');
      }
    } catch (e) {
      toast.error('An error occurred');
    } finally {
      setApproving(false);
    }
  };

  const handleRejectUser = async (payload: { rejectionReason: string; rejectionNote?: string }) => {
    if (!rejectDialogUser) return;
    const id = String(rejectDialogUser.id || rejectDialogUser._id || '');
    if (!id) return;
    try {
      setRejecting(true);
      const res = await fetch(`/api/admin/users/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'rejected',
          rejectionReason: payload.rejectionReason,
          rejectionNote: payload.rejectionNote || '',
        }),
      });
      if (res.ok) {
        setPendingUsers(prev => prev.filter(u => String(u.id) !== id && String(u._id) !== id));
        setRejectDialogUser(null);
        toast.success('Member registration rejected');
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || 'Failed to reject member');
      }
    } catch (e) {
      toast.error('An error occurred');
    } finally {
      setRejecting(false);
    }
  };

  const notifications = useMemo(() => {
    const isPending = session?.status === 'pending' || sessionMember?.status === 'pending';
    if (isPending) return [];

    const items: any[] = [];
    const userCreatedAt = session?.createdAt
      ? new Date(session.createdAt)
      : (sessionMember?.createdAt ? new Date(sessionMember.createdAt) : null);
    const targetAnnouncements = getVisibleAnnouncements
      ? getVisibleAnnouncements(audienceCampusId(sessionMember || session || {}), session?.groups || [], session?.role)
      : announcements;

    // Map Announcements to Notifications (never show announcements from before user registration)
    targetAnnouncements.forEach((ann) => {
      if (!isPublishedAfterRegistration(ann.createdAt, userCreatedAt)) return;
      if (dismissedIds.includes(`ann-${ann.id}`)) return;

      // Check if announcement is expired
      if (ann.endDate) {
        let expirationDateObj;
        if (ann.endTime) {
          expirationDateObj = new Date(`${ann.endDate}T${ann.endTime}`);
        } else {
          expirationDateObj = new Date(`${ann.endDate}T23:59:59`);
        }
        if (expirationDateObj < new Date()) {
          return; // Skip expired announcements
        }
      }

      items.push({
        id: `ann-${ann.id}`,
        type: 'announcement',
        title: ann.title,
        content: ann.content,
        date: new Date(ann.createdAt || Date.now()),
        icon: Megaphone,
        color: 'text-[#8B2323]',
        bgColor: 'bg-[#FBE8E8]',
        link: `/announcements?id=${encodeURIComponent(ann.id)}`,
      });
    });

    const notifiedPrayerIds = new Set(
      dbNotifications
        .filter((n: any) => n.type === 'prayer_review' && !n.isRead && n.sourceId)
        .map((n: any) => String(n.sourceId))
    );

    // Map Pending Prayers that were saved before the in-app notice existed
    pendingPrayers.forEach((pr: any) => {
      if (notifiedPrayerIds.has(String(pr._id || pr.id))) return;
      items.push({
        id: `pending-pr-${pr._id || pr.id}`,
        originalId: pr._id || pr.id,
        type: 'prayer-approval',
        title: 'Pending Prayer Request',
        content: pr.content || pr.description || 'A community member has shared a prayer request.',
        date: new Date(pr.createdAt || pr.date || Date.now()),
        icon: ShieldAlert,
        color: 'text-[#A04A00]',
        bgColor: 'bg-[#F3EAE1]',
      });
    });

    const notifiedMemberIds = new Set(
      dbNotifications
        .filter((n: any) => n.type === 'member_request' && !n.isRead && n.sourceId)
        .map((n: any) => String(n.sourceId))
    );

    // Older requests that were saved before the in-app notice existed
    pendingUsers.forEach((u: any) => {
      if (notifiedMemberIds.has(String(u._id || u.id))) return;
      items.push({
        id: `pending-user-${u._id || u.id}`,
        originalId: u._id || u.id,
        user: u,
        type: 'user-approval',
        title: 'Pending Member Registration',
        content: getPendingUserMessage(u),
        date: new Date(u.createdAt || Date.now()),
        icon: UserIcon,
        color: 'text-[#2D3748]',
        bgColor: 'bg-[#E2E8F0]',
      });
    });

    // Map DB Notifications (events, sermons, worship videos, prayers, gallery, etc.)
    dbNotifications.forEach((n: any) => {
      if (n.isRead) return;
      if (!isPublishedAfterRegistration(n.publishedAt || n.createdAt, userCreatedAt)) return;
      const deepLink = n.url || getNotificationDeepLink(n.type, n.sourceId);

      if (n.type === 'new_event' || n.type === 'event_reminder') {
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          type: 'event',
          title: n.title || 'Church Event',
          content: n.message || 'New event announcement',
          date: new Date(n.createdAt || Date.now()),
          icon: Calendar,
          color: 'text-blue-600',
          bgColor: 'bg-blue-50',
          link: deepLink,
        });
      } else if (n.type === 'new_gallery') {
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          type: 'gallery',
          title: n.title || 'Gallery Update',
          content: n.message || 'New photos/videos added to gallery.',
          date: new Date(n.createdAt || Date.now()),
          icon: ImageIcon,
          color: 'text-sky-600',
          bgColor: 'bg-sky-50',
          link: deepLink,
        });
      } else if (n.type === 'new_sermon') {
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          type: 'sermon',
          title: n.title || 'New Sermon',
          content: n.message || 'A new sermon is available to watch.',
          date: new Date(n.createdAt || Date.now()),
          icon: BookOpen,
          color: 'text-indigo-600',
          bgColor: 'bg-indigo-50',
          link: deepLink,
        });
      } else if (n.type === 'new_note') {
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          type: 'note',
          title: n.title || 'New Note',
          content: n.message || 'A new note has been published.',
          date: new Date(n.createdAt || Date.now()),
          icon: FileText,
          color: 'text-amber-700',
          bgColor: 'bg-amber-50',
          link: deepLink,
        });
      } else if (n.type === 'live_now') {
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          type: 'live',
          title: n.title || "We're Live!",
          content: n.message || 'The live stream has started.',
          date: new Date(n.createdAt || Date.now()),
          icon: Radio,
          color: 'text-red-600',
          bgColor: 'bg-red-50',
          link: '/live',
        });
      } else if (n.type === 'attendance') {
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          type: 'attendance',
          title: n.title || 'Attendance Session',
          content: n.message || 'Check-in is now open.',
          date: new Date(n.createdAt || Date.now()),
          icon: CheckCircle,
          color: 'text-emerald-600',
          bgColor: 'bg-emerald-50',
          link: '/check-in',
        });
      } else if (n.type === 'new_worship_video') {
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          type: 'worship',
          title: n.title || 'New Worship Video',
          content: n.message || 'A new worship video has been uploaded.',
          date: new Date(n.createdAt || Date.now()),
          icon: Music,
          color: 'text-purple-600',
          bgColor: 'bg-purple-50',
          link: deepLink,
        });
      } else if (n.type === 'prayer_review') {
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          originalId: n.sourceId,
          type: 'prayer-approval',
          title: n.title || 'New prayer to review',
          content: n.message || 'A community prayer is waiting for approval.',
          date: new Date(n.createdAt || Date.now()),
          icon: Heart,
          color: 'text-[#A04A00]',
          bgColor: 'bg-[#F3EAE1]',
        });
      } else if (n.type === 'new_prayer') {
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          type: 'prayer',
          title: n.title || 'New Prayer Request',
          content: n.message || 'A new prayer request has been shared.',
          date: new Date(n.createdAt || Date.now()),
          icon: Heart,
          color: 'text-rose-600',
          bgColor: 'bg-rose-50',
          link: deepLink,
        });
      } else if (n.type === 'member_request') {
        const member = pendingUsers.find((u: any) => String(u._id || u.id) === String(n.sourceId));
        if (!member) return;
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          originalId: n.sourceId,
          user: member,
          type: 'user-approval',
          title: n.title || 'New member to accept',
          content: n.message || getPendingUserMessage(member),
          date: new Date(n.createdAt || Date.now()),
          icon: UserIcon,
          color: 'text-[#2D3748]',
          bgColor: 'bg-[#E2E8F0]',
        });
      } else if (n.type !== 'new_announcement' && n.type !== 'recurring_announcement') {
        items.push({
          id: n._id,
          sourceId: n.sourceId,
          type: 'system',
          title: n.title || 'Notification',
          content: n.message,
          date: new Date(n.createdAt || Date.now()),
          icon: Bell,
          color: 'text-[#8B2323]',
          bgColor: 'bg-[#FBE8E8]',
          link: deepLink,
        });
      }
    });

    // Sort by date descending
    return items
      .filter(item => !dismissedIds.includes(item.id))
      .sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [
    announcements,
    pendingPrayers,
    pendingUsers,
    dismissedIds,
    usersById,
    dbNotifications,
    session?.createdAt,
    session?.status,
    session?.campusId,
    session?.homeCampusId,
    session?.groups,
    session?.role,
    sessionMember?.campusId,
    sessionMember?.homeCampusId,
    sessionMember?.createdAt,
    sessionMember?.status,
    getVisibleAnnouncements,
  ]);

  const handleDismissOne = (id: string) => {
    persistDismissed([id]);
    fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [id] })
    }).catch(() => {});
  };

  const handleClearAll = () => {
    const ids = notifications.map((n) => n.id);
    persistDismissed(ids);
    if (ids.length > 0) {
      fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids })
      }).catch(() => {});
    }
  };

  return (
    <div className="min-h-screen bg-transparent pb-24">

      {/* Header */}
      <div className="sticky top-0 z-50 bg-[#FAF7F2]/80 backdrop-blur-md border-b border-[#E5D5C5] shadow-sm pt-[calc(env(safe-area-inset-top)+1rem)] pb-4 px-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#7A6150] shadow-sm shrink-0 hover:bg-[#F3EAE1] transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <h1 className="text-xl font-bold font-serif text-[#1A202C]">Notifications</h1>
            {notifications.length > 0 && (
              <span className="bg-[#8B2323] text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                {notifications.length}
              </span>
            )}
          </div>
          {notifications.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="shrink-0 rounded-full bg-white px-3 py-2 text-xs font-semibold text-[#8B2323] shadow-sm transition-colors hover:bg-[#FBE8E8]"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {/* Notifications List */}
      <div className="px-4 pt-6 space-y-4">
        {notifications.length === 0 && !loading ? (
          <div className="flex flex-col items-center justify-center pt-20 text-center opacity-80">
            <div className="w-16 h-16 rounded-full bg-[#E5D5C5] flex items-center justify-center mb-4">
              <Bell className="w-8 h-8 text-[#7A6150]" />
            </div>
            <h3 className="text-lg font-bold font-serif text-[#3A2D27]">You're all caught up!</h3>
            <p className="text-sm text-[#7A6150]">There are no new notifications at this time.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((notif) => {
              const Icon = notif.icon;
              return (
                <Card key={notif.id} className="relative flex flex-col gap-3 rounded-2xl border-0 bg-white/90 p-4 shadow-sm backdrop-blur-sm transition-colors duration-150 hover:bg-white">
                  <button
                    type="button"
                    onClick={() => handleDismissOne(notif.id)}
                    className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full text-[#7A6150] transition-colors hover:bg-[#F3EAE1] hover:text-[#8B2323]"
                    aria-label="Remove notification"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <div className="flex gap-4">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${notif.bgColor}`}>
                      <Icon className={`w-5 h-5 ${notif.color}`} />
                    </div>
                    <div className="min-w-0 flex-1 pr-7">
                      <div className="mb-1 flex items-start justify-between gap-2">
                        {notif.link ? (
                          <Link href={notif.link} onClick={() => handleDismissOne(notif.id)} className="truncate pr-2 text-sm font-bold text-[#1A202C] hover:text-[#8B2323] transition-colors">
                            {notif.title}
                          </Link>
                        ) : (
                          <h4 className="truncate pr-2 text-sm font-bold text-[#1A202C]">{notif.title}</h4>
                        )}
                        <span className="shrink-0 whitespace-nowrap text-[10px] font-bold text-[#7A6150]">
                          {notif.date.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-xs text-[#7A6150] leading-relaxed line-clamp-3">
                        {notif.content}
                      </p>
                      {notif.link && (
                        <Link href={notif.link} onClick={() => handleDismissOne(notif.id)} className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8B2323] hover:underline mt-2">
                          View details &rarr;
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Actionable Buttons for Approvals */}
                  {(notif.type === 'prayer-approval' || notif.type === 'user-approval') && (
                    <div className="flex items-center gap-2 pt-2 border-t border-[#F3EAE1]/50 mt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 bg-green-50 text-green-700 border-green-200 hover:bg-green-100 hover:text-green-800"
                        onClick={() => notif.type === 'prayer-approval' ? handleApprovePrayer(notif.originalId) : openApproveDialog(notif.originalId)}
                      >
                        <Check className="w-4 h-4 mr-1" /> Accept
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 bg-red-50 text-red-700 border-red-200 hover:bg-red-100 hover:text-red-800"
                        onClick={() =>
                          notif.type === 'prayer-approval'
                            ? handleRejectPrayer(notif.originalId)
                            : setRejectDialogUser(notif.user || pendingUsers.find((u) => String(u.id) === String(notif.originalId) || String(u._id) === String(notif.originalId)) || { id: notif.originalId })
                        }
                      >
                        <X className="w-4 h-4 mr-1" /> Reject
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Approve & Assign Groups */}
      <Dialog open={approveDialogUser !== null} onOpenChange={(open) => { if (!open) { setApproveDialogUser(null); setSelectedGroups([]); setAccess('member'); } }}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Approve & Assign Groups</DialogTitle>
          </DialogHeader>
          {approveDialogUser && (
            <div className="space-y-4 py-2">
              <div className="bg-muted/30 rounded-lg p-3 space-y-1">
                <p className="text-sm font-medium">
                  {getUserDisplayName(approveDialogUser)}
                </p>
                {approveDialogUser.email && !isLinkedPlaceholderEmail(approveDialogUser.email) && (
                  <p className="text-xs text-muted-foreground">{approveDialogUser.email}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {campuses.find(c => c.id === approveDialogUser.campusId)?.name || approveDialogUser.campusId}
                </p>
                {(approveDialogUser.parentAccountId || approveDialogUser.isLinkedProfile) && (() => {
                  const parentId = approveDialogUser.parentAccountId ? String(approveDialogUser.parentAccountId) : '';
                  const parent = parentId ? usersById[parentId] : null;
                  if (!parent) {
                    return (
                      <div className="flex items-center gap-2 mt-2 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                        <Link2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <p className="text-xs font-medium text-emerald-600">Family linked profile</p>
                      </div>
                    );
                  }
                  return (
                    <div className="flex items-center gap-2 mt-2 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                      <Link2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-emerald-600">Family linked to:</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {getUserDisplayName(parent)}
                        </p>
                      </div>
                    </div>
                  );
                })()}
              </div>
              {(() => {
                const role = session?.role || '';
                const canAssignCore = role === 'admin' || role === 'super_admin' || role === 'it_team';
                const canAssignAccess = canAssignCore || role === 'campus_leader';
                const accessChoices: { value: 'member' | 'fasl' | 'core'; label: string }[] = [
                  { value: 'member', label: 'Member' },
                  { value: 'fasl', label: 'FASL Leader' },
                ];
                if (canAssignCore) accessChoices.push({ value: 'core', label: 'Core Leader' });
                return (
                  <>
                    {canAssignAccess && (
                      <div className="space-y-2">
                        <Label>Access</Label>
                        <div className={`grid gap-1.5 ${canAssignCore ? 'grid-cols-1 min-[420px]:grid-cols-3' : 'grid-cols-1 min-[420px]:grid-cols-2'}`}>
                          {accessChoices.map((choice) => (
                            <button
                              key={choice.value}
                              type="button"
                              onClick={() => setAccess(choice.value)}
                              className={`rounded-lg border px-2 py-2.5 text-xs font-semibold ${access === choice.value ? 'border-[#8B2323] bg-[#FBE8E8] text-[#8B2323]' : 'border-[#E5D5C5] bg-white text-[#1A202C]'}`}
                            >
                              {choice.label}
                            </button>
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {access === 'core'
                            ? 'Core Leader can manage the selected groups at every campus.'
                            : access === 'fasl'
                              ? 'FASL Leader can manage the selected groups at this campus.'
                              : 'Member can take part in the selected groups.'}
                        </p>
                      </div>
                    )}
                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-primary" /> Groups *
                      </Label>
                      <p className="text-xs text-muted-foreground">This member will receive content sent to the groups you select.</p>
                      <AssignGroupsPicker
                        groups={(groupScopes && groupScopes.length > 0 ? groupScopes : localGroupScopes).filter((group) =>
                          session?.role === 'campus_leader' ? group.scope === session.campusId : true
                        )}
                        campuses={campuses}
                        memberCampusId={approveDialogUser.campusId}
                        selected={selectedGroups}
                        onToggle={toggleGroup}
                        globalTitle="Groups"
                        globalHint="Shared by every campus"
                      />
                    </div>
                  </>
                );
              })()}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setApproveDialogUser(null); setSelectedGroups([]); }} disabled={approving}>
              Cancel
            </Button>
            <Button onClick={handleApproveUser} disabled={selectedGroups.length === 0 || approving} className="gap-1">
              <CheckCircle className="w-4 h-4" /> {approving ? 'Approving...' : 'Approve'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RejectMemberDialog
        open={rejectDialogUser !== null}
        onOpenChange={(open) => {
          if (!open) setRejectDialogUser(null);
        }}
        memberName={rejectDialogUser ? getUserDisplayName(rejectDialogUser) : undefined}
        loading={rejecting}
        onConfirm={handleRejectUser}
      />
    </div>
  );
}
