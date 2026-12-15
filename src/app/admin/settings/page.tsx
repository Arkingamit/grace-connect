"use client";

import React, { useState, useMemo } from 'react';
import {
  useAdminData,
  canManageCampusesAndGroups,
  canManageGroups,
  getRoleLabel,
  type Campus,
  type UserProfile,
} from '@/lib/admin-data-context';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import {
  Building2,
  Users,
  Plus,
  Pencil,
  Trash2,
  Shield,
  Church,
  Search,
  UserPlus,
  UserMinus,
  Check,
  Edit2,
  ChevronsUpDown,
  ChevronDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAdminActionLoading } from '@/components/admin/admin-action-loading';
import {
  AdminStepFooter,
  AdminStepHeader,
  AdminStepOption,
  adminStepDialogClass,
  adminStepFieldClass,
} from '@/components/admin/admin-step-flow';
import { useRouter } from 'next/navigation';

const CAMPUS_FORM_STEPS = ['name', 'pastor', 'phone', 'email', 'address', 'city', 'zip', 'map', 'services', 'prayer'] as const;

export default function SettingsPage() {
  const router = useRouter();
  const { campuses, groupScopes, groups, currentUser, addCampus, updateCampus, deleteCampus, addGroup, updateGroup, deleteGroup, users, updateUser, systemSettings, updateSystemSettings } = useAdminData();
  const { withActionLoading } = useAdminActionLoading();

  const canManageCampuses = canManageCampusesAndGroups(currentUser.role);
  const canManageGroupList = canManageGroups(currentUser.role);
  const isCampusLeaderOnly = currentUser.role === 'campus_leader';
  const isIT = currentUser.role === 'super_admin';

  // Campus form state
  const [campusDialogOpen, setCampusDialogOpen] = useState(false);
  const [editingCampusId, setEditingCampusId] = useState<string | null>(null);
  const [campusForm, setCampusForm] = useState<Partial<Campus>>({ name: '', pastor: '', address: '', city: '', zipCode: '', phone: '', email: '', latitude: undefined, longitude: undefined, serviceTimes: [{ day: 'Sunday', times: [''] }] });
  const [campusStep, setCampusStep] = useState(0);
  const [deleteCampusConfirm, setDeleteCampusConfirm] = useState<string | null>(null);

  // Group form state
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [newGroup, setNewGroup] = useState('');
  const [newGroupScope, setNewGroupScope] = useState(
    isCampusLeaderOnly ? (currentUser.campusId || 'main') : ''
  );
  const [newGroupLeaderId, setNewGroupLeaderId] = useState<string>('');
  const [newLeaderComboboxOpen, setNewLeaderComboboxOpen] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);
  /** Campus FASL create mode: link to an existing Core group, or standalone campus group */
  const [campusGroupMode, setCampusGroupMode] = useState<'link_core' | 'standalone' | null>(null);
  /** When creating a Core group, also create a linked group on every campus. */
  const [replicateOnCampuses, setReplicateOnCampuses] = useState<boolean | null>(null);
  const [openGroupSections, setOpenGroupSections] = useState<Record<string, boolean>>({});
  const [groupCreateStep, setGroupCreateStep] = useState<'scope' | 'link' | 'details' | 'replicate' | 'leader'>(
    isCampusLeaderOnly ? 'link' : 'scope'
  );
  const [linkedCoreGroupId, setLinkedCoreGroupId] = useState<string>('');
  const [deleteGroupConfirm, setDeleteGroupConfirm] = useState<{ name: string; scope: string; id?: string } | null>(null);

  // Group editing state
  const [isEditingGroup, setIsEditingGroup] = useState(false);
  const [editingGroupName, setEditingGroupName] = useState('');
  const [editingGroupScope, setEditingGroupScope] = useState('');
  const [editingCoreLink, setEditingCoreLink] = useState(''); // id or 'standalone'
  const [editingLeaderId, setEditingLeaderId] = useState('');
  const [editGroupStep, setEditGroupStep] = useState(0);
  const [editLeaderComboboxOpen, setEditLeaderComboboxOpen] = useState(false);
  const [isSavingGroup, setIsSavingGroup] = useState(false);

  // Group member management state
  const [managingGroup, setManagingGroup] = useState<string | null>(null);
  const [memberSearch, setMemberSearch] = useState('');
  const [savingMembers, setSavingMembers] = useState(false);
  const [minAppVersionAndroid, setMinAppVersionAndroid] = useState(systemSettings?.minAppVersionAndroid || systemSettings?.minAppVersion || '0.1.0');
  const [minAppVersionIos, setMinAppVersionIos] = useState(systemSettings?.minAppVersionIos || systemSettings?.minAppVersion || '0.1.0');
  const [latestAppVersionAndroid, setLatestAppVersionAndroid] = useState(systemSettings?.latestAppVersionAndroid || systemSettings?.minAppVersionAndroid || systemSettings?.minAppVersion || '0.1.0');
  const [latestAppVersionIos, setLatestAppVersionIos] = useState(systemSettings?.latestAppVersionIos || systemSettings?.minAppVersionIos || systemSettings?.minAppVersion || '0.1.0');
  const [androidStoreUrl, setAndroidStoreUrl] = useState(systemSettings?.androidStoreUrl || '');
  const [iosStoreUrl, setIosStoreUrl] = useState(systemSettings?.iosStoreUrl || '');
  const [forceUpdateMessage, setForceUpdateMessage] = useState(
    systemSettings?.forceUpdateMessage ||
      'A critical update is required to continue using Grace Connect. Please update to the latest version.'
  );
  const [statsMembers, setStatsMembers] = useState(systemSettings?.statsMembers || 2500);
  const [statsGroups, setStatsGroups] = useState(systemSettings?.statsGroups || 25);
  const [statsYears, setStatsYears] = useState(systemSettings?.statsYears || 15);
  const [savingSettings, setSavingSettings] = useState(false);
  const [forceConfirmOpen, setForceConfirmOpen] = useState(false);
  const [pendingForce, setPendingForce] = useState<'android' | 'ios' | null>(null);

  React.useEffect(() => {
    if (systemSettings) {
      const legacy = systemSettings.minAppVersion || '0.1.0';
      setMinAppVersionAndroid(systemSettings.minAppVersionAndroid || legacy);
      setMinAppVersionIos(systemSettings.minAppVersionIos || legacy);
      setLatestAppVersionAndroid(systemSettings.latestAppVersionAndroid || systemSettings.minAppVersionAndroid || legacy);
      setLatestAppVersionIos(systemSettings.latestAppVersionIos || systemSettings.minAppVersionIos || legacy);
      setAndroidStoreUrl(systemSettings.androidStoreUrl || '');
      setIosStoreUrl(systemSettings.iosStoreUrl || '');
      setForceUpdateMessage(
        systemSettings.forceUpdateMessage ||
          'A critical update is required to continue using Grace Connect. Please update to the latest version.'
      );
      setStatsMembers(systemSettings.statsMembers || 2500);
      setStatsGroups(systemSettings.statsGroups || 25);
      setStatsYears(systemSettings.statsYears || 15);
    }
  }, [systemSettings]);

  const effectiveGroupScope = isCampusLeaderOnly
    ? (currentUser.campusId || 'main')
    : newGroupScope;

  const leaderRoleLabel =
    effectiveGroupScope === 'global' ? 'Core Team Leader' : 'FASL Leader';

  const leaderCandidates = useMemo(() => {
    const scope = effectiveGroupScope;
    return users
      .filter((u) => {
        // Allow linked profiles to be selected as requested by user.
        if (scope === 'global') return true;
        return u.campusId === scope || u.campusId === 'global';
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [users, effectiveGroupScope]);

  const isCampusScopedCreate = Boolean(effectiveGroupScope) && effectiveGroupScope !== 'global';

  const groupCreateSteps = useMemo(() => {
    const steps: Array<'scope' | 'link' | 'details' | 'replicate' | 'leader'> = [];
    if (!isCampusLeaderOnly) steps.push('scope');
    const scope = isCampusLeaderOnly ? (currentUser.campusId || 'main') : newGroupScope;
    if (!scope) return steps;
    if (scope !== 'global') steps.push('link');
    steps.push('details');
    if (scope === 'global' && campuses.length > 0) steps.push('replicate');
    steps.push('leader');
    return steps;
  }, [isCampusLeaderOnly, currentUser.campusId, newGroupScope, campuses.length]);

  const activeGroupStep = groupCreateSteps.includes(groupCreateStep)
    ? groupCreateStep
    : groupCreateSteps[0];

  const coreGroups = useMemo(
    () => groupScopes.filter((g) => g.scope === 'global'),
    [groupScopes]
  );

  const availableCoreGroups = useMemo(() => {
    if (!isCampusScopedCreate) return coreGroups;
    const campusId = effectiveGroupScope;
    const linkedIds = new Set(
      groupScopes
        .filter((g) => g.scope === campusId && g.coreGroupId)
        .map((g) => String(g.coreGroupId))
    );
    return coreGroups.filter((g) => g.id && !linkedIds.has(String(g.id)));
  }, [coreGroups, groupScopes, isCampusScopedCreate, effectiveGroupScope]);

  const managingGroupScope = useMemo(() => {
    if (!managingGroup) return 'global';
    return groupScopes.find(g => g.name === managingGroup)?.scope || 'global';
  }, [managingGroup, groupScopes]);

  const scopeFilteredUsers = useMemo(() => {
    if (managingGroupScope === 'global') return users;
    return users.filter(u => u.campusId === managingGroupScope);
  }, [users, managingGroupScope]);

  const groupMembers = useMemo(() => {
    if (!managingGroup) return { members: [] as UserProfile[], nonMembers: [] as UserProfile[] };
    const members = scopeFilteredUsers.filter(u => u.groups.includes(managingGroup));
    const nonMembers = scopeFilteredUsers.filter(u => !u.groups.includes(managingGroup));
    return { members, nonMembers };
  }, [managingGroup, scopeFilteredUsers, users]);

  const filteredUsers = useMemo(() => {
    if (!managingGroup) return [];
    const all = [...groupMembers.members, ...groupMembers.nonMembers];
    if (!memberSearch.trim()) return all;
    const q = memberSearch.toLowerCase();
    return all.filter(u => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }, [managingGroup, groupMembers, memberSearch]);

  const getGroupNamePrefix = (scope: string) => {
    if (scope === 'global') return 'All Campus';
    return campuses.find((c) => c.id === scope)?.name || scope;
  };

  /** Strip a known prefix so we don't double-apply when saving. */
  const stripGroupNamePrefix = (name: string, scope: string) => {
    const prefix = getGroupNamePrefix(scope);
    const trimmed = name.trim();
    const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+`, 'i');
    // Also strip Core "All Campus" when deriving campus name from a linked core group
    const allCampusRe = /^All Campus\s+/i;
    return trimmed.replace(re, '').replace(allCampusRe, '').trim() || trimmed;
  };

  const buildPrefixedGroupName = (baseName: string, scope: string) => {
    const base = stripGroupNamePrefix(baseName, scope);
    if (!base) return '';
    return `${getGroupNamePrefix(scope)} ${base}`;
  };

  const groupNamePreview = useMemo(() => {
    const scope = effectiveGroupScope;
    if (scope !== 'global' && campusGroupMode === 'link_core') {
      const coreName = coreGroups.find((g) => g.id === linkedCoreGroupId)?.name || '';
      if (!coreName) return '';
      return buildPrefixedGroupName(coreName, scope);
    }
    if (!newGroup.trim()) return '';
    return buildPrefixedGroupName(newGroup, scope);
  }, [
    effectiveGroupScope,
    campusGroupMode,
    linkedCoreGroupId,
    coreGroups,
    newGroup,
    campuses,
  ]);

  if (!canManageGroupList && !canManageCampuses) {
    return (
      <div className="text-center py-16">
        <Shield className="w-12 h-12 mx-auto text-muted-foreground/50 mb-3" />
        <p className="text-lg font-semibold">Access Restricted</p>
        <p className="text-muted-foreground mt-1">
          Only Campus Pastors, Admins, and IT Team can manage groups.
        </p>
      </div>
    );
  }

  const openCreateCampus = () => {
    setEditingCampusId(null);
    setCampusStep(0);
    setCampusForm({ name: '', pastor: '', address: '', city: '', zipCode: '', phone: '', email: '', latitude: undefined, longitude: undefined, prayerBroadcastLevel: 'all_campuses', serviceTimes: [{ day: 'Sunday', times: [''] }] });
    setCampusDialogOpen(true);
  };

  const openEditCampus = (campus: Campus) => {
    setCampusStep(0);
    setEditingCampusId(campus.id);
    setCampusForm({
      ...campus,
      prayerBroadcastLevel: campus.prayerBroadcastLevel || 'all_campuses',
      serviceTimes: campus.serviceTimes?.length ? campus.serviceTimes : [{ day: 'Sunday', times: [''] }]
    });
    setCampusDialogOpen(true);
  };

  const handleCampusSubmit = async () => {
    if (!campusForm.name) return;
    const result = editingCampusId
      ? await updateCampus(editingCampusId, campusForm as Campus)
      : await addCampus(campusForm as Campus);
    if (!result.success) {
      toast.error(result.error || 'Failed to save campus');
      return;
    }
    toast.success(editingCampusId ? 'Campus updated' : 'Campus created');
    setCampusDialogOpen(false);
    setCampusForm({ name: '', pastor: '', address: '', city: '', zipCode: '', phone: '', email: '', latitude: undefined, longitude: undefined, serviceTimes: [{ day: 'Sunday', times: [''] }] });
    setEditingCampusId(null);
  };

  const handleDeleteCampus = (id: string) => {
    deleteCampus(id);
    setDeleteCampusConfirm(null);
  };

  const openCreateGroup = () => {
    setNewGroup('');
    setNewGroupScope(isCampusLeaderOnly ? (currentUser.campusId || 'main') : '');
    setNewGroupLeaderId('');
    setCampusGroupMode(null);
    setLinkedCoreGroupId('');
    setReplicateOnCampuses(null);
    setGroupCreateStep(isCampusLeaderOnly ? 'link' : 'scope');
    setGroupDialogOpen(true);
  };

  const handleAddGroup = async () => {
    const scope = effectiveGroupScope;
    const linkingCore = scope !== 'global' && campusGroupMode === 'link_core';

    if (!scope) {
      toast.warning('Choose a scope');
      return;
    }
    if (scope !== 'global' && campusGroupMode !== 'link_core' && campusGroupMode !== 'standalone') {
      toast.warning('Choose whether to link a core group');
      return;
    }

    if (linkingCore) {
      if (!linkedCoreGroupId) {
        toast.warning('Select a core group to link');
        return;
      }
    } else if (!newGroup.trim()) {
      toast.warning('Group name is required');
      return;
    }

    setCreatingGroup(true);
    const rawName = linkingCore
      ? (coreGroups.find((g) => g.id === linkedCoreGroupId)?.name || newGroup.trim())
      : newGroup.trim();
    const name = buildPrefixedGroupName(rawName, scope);

    const leaderId = newGroupLeaderId && newGroupLeaderId !== 'none' ? newGroupLeaderId : undefined;

    const result = await addGroup(
      name,
      scope,
      leaderId,
      linkingCore ? linkedCoreGroupId : undefined,
      scope === 'global' && replicateOnCampuses === true
    );

    if (!result || result.success === false) {
      setCreatingGroup(false);
      toast.error((result as any)?.error || 'Failed to create group');
      return;
    }

    const campusCopies = result.campusGroups || [];
    const campusCopyFailures = result.campusGroupErrors || [];
    setCreatingGroup(false);
    if (scope === 'global' && replicateOnCampuses) {
      setOpenGroupSections((current) => {
        const next = { ...current, global: true };
        for (const campusGroup of campusCopies) next[campusGroup.scope] = true;
        return next;
      });
    }

    if (leaderId) {
      const leader = users.find((u) => u.id === leaderId);
      const nextGroups = Array.from(new Set([...(leader?.groups || []), name]));
      const updates: Partial<UserProfile> = { groups: nextGroups };
      
      // Only upgrade to group_leader if they are currently just a regular member
      if (leader?.role === 'member') {
        updates.role = 'group_leader';
      }
      
      // Only change their campus scope if they are a member or group leader.
      // We don't want to accidentally change an Admin's campus scope just because they lead a local group.
      if (leader?.role === 'member' || leader?.role === 'group_leader') {
        if (scope === 'global') {
          updates.campusId = 'global';
          if (leader.campusId && leader.campusId !== 'global') {
            updates.homeCampusId = leader.campusId;
          }
        } else {
          updates.campusId = scope;
          updates.homeCampusId = '';
        }
      }

      await updateUser(leaderId, updates);
    }

    if (scope === 'global' && replicateOnCampuses) {
      toast.success(
        campusCopyFailures.length
          ? `Created ${name}. Added it on ${campusCopies.length} ${campusCopies.length === 1 ? 'campus' : 'campuses'}. Could not add it on ${campusCopyFailures.join(', ')}.${leaderId ? ' The leader stays on the All Campus group.' : ''}`
          : `Created ${name} and a linked group on every campus.${leaderId ? ' The leader stays on the All Campus group.' : ''}`
      );
    } else {
      toast.success(
        leaderId
          ? `Group created and ${leaderRoleLabel} assigned`
          : linkingCore
            ? `FASL group linked to Core "${name}"`
            : 'Group created'
      );
    }
    setNewGroup('');
    setNewGroupScope(isCampusLeaderOnly ? (currentUser.campusId || 'main') : '');
    setNewGroupLeaderId('');
    setCampusGroupMode(null);
    setLinkedCoreGroupId('');
    setReplicateOnCampuses(null);
    setGroupCreateStep(isCampusLeaderOnly ? 'link' : 'scope');
    setGroupDialogOpen(false);
  };

  const handleDeleteGroup = async (deleteLinked: boolean) => {
    if (!deleteGroupConfirm) return;
    const { name, scope, id } = deleteGroupConfirm;
    const removingCampusCopies = deleteLinked && scope === 'global';
    setDeleteGroupConfirm(null);
    await withActionLoading(async () => {
      const result = await deleteGroup(name, scope, id, removingCampusCopies);
      if (result && !result.success) {
        toast.error(result.error || 'Failed to delete group');
        return;
      }
      toast.success(
        removingCampusCopies
          ? `Deleted ${name} and the linked groups on every campus`
          : `Deleted ${name}`
      );
    });
  };

  const toggleUserInGroup = async (user: UserProfile) => {
    if (!managingGroup) return;
    setSavingMembers(true);
    const isMember = user.groups.includes(managingGroup);
    const newGroups = isMember
      ? user.groups.filter(g => g !== managingGroup)
      : [...user.groups, managingGroup];
    await updateUser(user.id, { groups: newGroups });
    setSavingMembers(false);
  };

  const isForcingVersion = (min: string) => {
    const v = String(min || '').trim();
    return v.length > 0 && v !== '0.0.0' && v !== '0.1.0';
  };

  const requestForceAll = (platform: 'android' | 'ios') => {
    const latest = String(platform === 'android' ? latestAppVersionAndroid : latestAppVersionIos).trim();
    const url = String(platform === 'android' ? androidStoreUrl : iosStoreUrl).trim();
    const label = platform === 'android' ? 'Android' : 'iOS';
    const store = platform === 'android' ? 'Play Store' : 'App Store';
    if (!latest || latest === '0.0.0' || latest === '0.1.0') {
      toast.error(`Set the ${label} store version you just released, then click Force.`);
      return;
    }
    if (!url) {
      toast.error(`Save the ${store} URL first so ${label} users can tap Update.`);
      return;
    }
    setPendingForce(platform);
    setForceConfirmOpen(true);
  };

  const confirmForceAll = async () => {
    if (!pendingForce) return;
    const latest = pendingForce === 'android' ? latestAppVersionAndroid : latestAppVersionIos;
    const url = pendingForce === 'android' ? androidStoreUrl : iosStoreUrl;
    const label = pendingForce === 'android' ? 'Android' : 'iOS';
    const store = pendingForce === 'android' ? 'Play Store' : 'App Store';
    try {
      await updateSystemSettings({
        ...(pendingForce === 'android'
          ? { minAppVersionAndroid: latest, latestAppVersionAndroid: latest, androidStoreUrl: url }
          : { minAppVersionIos: latest, latestAppVersionIos: latest, iosStoreUrl: url }),
      });
      if (pendingForce === 'android') setMinAppVersionAndroid(latest);
      else setMinAppVersionIos(latest);
      toast.success(`All ${label} users must update from the ${store}.`);
      setForceConfirmOpen(false);
      setPendingForce(null);
    } catch {
      toast.error('Failed to save force-update settings.');
    }
  };

  const stopForcingPlatform = async (platform: 'android' | 'ios') => {
    const label = platform === 'android' ? 'Android' : 'iOS';
    try {
      await updateSystemSettings({
        ...(platform === 'android' ? { minAppVersionAndroid: '0.0.0' } : { minAppVersionIos: '0.0.0' }),
      });
      if (platform === 'android') setMinAppVersionAndroid('0.0.0');
      else setMinAppVersionIos('0.0.0');
      toast.success(`${label} users are no longer forced to update.`);
    } catch {
      toast.error('Failed to stop forcing updates.');
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    // Keep legacy minAppVersion in sync with the stricter of the two platform mins
    const parse = (v: string) => v.split('.').map((n) => Number(n) || 0);
    const a = parse(minAppVersionAndroid);
    const i = parse(minAppVersionIos);
    let androidIsStricter = false;
    for (let idx = 0; idx < Math.max(a.length, i.length); idx++) {
      const av = a[idx] || 0;
      const iv = i[idx] || 0;
      if (av !== iv) {
        androidIsStricter = av > iv;
        break;
      }
    }
    try {
      await updateSystemSettings({
        minAppVersion: androidIsStricter ? minAppVersionAndroid : minAppVersionIos,
        minAppVersionAndroid,
        minAppVersionIos,
        latestAppVersionAndroid,
        latestAppVersionIos,
        androidStoreUrl,
        iosStoreUrl,
        forceUpdateMessage,
        statsMembers,
        statsGroups,
        statsYears,
      });
      toast.success('System settings saved.');
    } catch {
      toast.error('Failed to save system settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const groupStepIndex = Math.max(0, groupCreateSteps.indexOf(activeGroupStep));
  const isLastGroupStep = groupStepIndex === groupCreateSteps.length - 1;
  const groupStepReady =
    activeGroupStep === 'scope'
      ? Boolean(newGroupScope)
      : activeGroupStep === 'link'
        ? campusGroupMode === 'link_core' || campusGroupMode === 'standalone'
        : activeGroupStep === 'details'
          ? (isCampusScopedCreate && campusGroupMode === 'link_core'
              ? Boolean(linkedCoreGroupId)
              : Boolean(newGroup.trim()))
          : activeGroupStep === 'replicate'
            ? replicateOnCampuses !== null
            : true;

  const goGroupStepNext = () => {
    if (!groupStepReady || creatingGroup) return;
    if (isLastGroupStep) {
      void handleAddGroup();
      return;
    }
    setGroupCreateStep(groupCreateSteps[groupStepIndex + 1]);
  };

  const goGroupStepBack = () => {
    if (groupStepIndex <= 0) return;
    setGroupCreateStep(groupCreateSteps[groupStepIndex - 1]);
  };

  const campusStepId = CAMPUS_FORM_STEPS[Math.min(campusStep, CAMPUS_FORM_STEPS.length - 1)];
  const isLastCampusStep = campusStep >= CAMPUS_FORM_STEPS.length - 1;
  const campusStepReady = campusStepId !== 'name' || Boolean(campusForm.name?.trim());

  const goCampusNext = () => {
    if (!campusStepReady) return;
    if (isLastCampusStep) {
      void handleCampusSubmit();
      return;
    }
    setCampusStep((step) => Math.min(step + 1, CAMPUS_FORM_STEPS.length - 1));
  };

  const scopeChoiceLabel = !effectiveGroupScope
    ? ''
    : effectiveGroupScope === 'global'
      ? 'Core (All Campuses)'
      : (campuses.find((c) => c.id === effectiveGroupScope)?.name || effectiveGroupScope);

  const visibleGroupScopes = groupScopes.filter((group) =>
    !isCampusLeaderOnly || group.scope === currentUser.campusId
  );
  const coreNameById = new Map(coreGroups.map((group) => [String(group.id), group.name]));
  const groupsByScope = new Map<string, typeof visibleGroupScopes>();
  for (const group of visibleGroupScopes) {
    const scope = group.scope || 'global';
    const list = groupsByScope.get(scope) || [];
    list.push(group);
    groupsByScope.set(scope, list);
  }
  const groupSectionScopes: string[] = [];
  if (groupsByScope.has('global')) groupSectionScopes.push('global');
  for (const campus of campuses) {
    if (groupsByScope.has(campus.id)) groupSectionScopes.push(campus.id);
  }
  for (const scope of groupsByScope.keys()) {
    if (!groupSectionScopes.includes(scope)) groupSectionScopes.push(scope);
  }
  const groupSections = groupSectionScopes.map((scope) => ({
    scope,
    title: scope === 'global' ? 'All Campus' : (campuses.find((campus) => campus.id === scope)?.name || scope),
    hint: scope === 'global'
      ? 'Core groups. Campus groups link to these.'
      : isCampusLeaderOnly
        ? 'Groups at your campus.'
        : 'Each group shows the All Campus core group it belongs to.',
    groups: [...(groupsByScope.get(scope) || [])]
      .sort((a, b) => stripGroupNamePrefix(a.name, scope).localeCompare(stripGroupNamePrefix(b.name, scope)))
      .map((group) => ({
        group,
        label: stripGroupNamePrefix(group.name, scope) || group.name,
        coreName: group.coreGroupId ? (coreNameById.get(String(group.coreGroupId)) || '') : '',
      })),
  }));

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground mt-1">Manage campuses and groups</p>
      </div>

      {/* Campus Management */}
      {canManageCampuses && (
      <Card className="border-border">
        <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between space-y-4 sm:space-y-0 pb-4">
          <div>
            <CardTitle className="text-xl flex items-center gap-2">
              <Building2 className="w-5 h-5 text-primary" />
              Campus Management
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">{campuses.length} campuses</p>
          </div>
          <Button onClick={openCreateCampus} size="sm" className="gap-2 w-full sm:w-auto bg-[#8B2323] hover:bg-[#721515] text-white">
            <Plus className="w-4 h-4" /> Add Campus
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {campuses.map(campus => {
            const memberCount = users.filter(u => u.campusId === campus.id).length;
            const leaderCount = users.filter(u => u.campusId === campus.id && (u.role === 'campus_leader' || u.role === 'admin')).length;
            return (
              <div
                key={campus.id}
                className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors group"
              >
                <div className="flex items-start sm:items-center gap-4 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                    <Church className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold">{campus.name}</p>
                      <Badge variant="outline" className="text-[10px] hidden md:inline-flex">{campus.id}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground mt-1">
                      <span>Led by {campus.pastor}</span>
                      <span className="hidden sm:inline">·</span>
                      <span>{memberCount} users</span>
                      <span className="hidden sm:inline">·</span>
                      <span>{leaderCount} leaders</span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity self-end sm:self-auto">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditCampus(campus)}>
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost" size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    onClick={() => setDeleteCampusConfirm(campus.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
      )}

      {/* Group Management */}
      {canManageGroupList && (
      <Card className="border-border">
        <CardHeader className="flex flex-col items-stretch space-y-4 pb-4">
          <div>
            <CardTitle className="text-xl flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              Group Management
            </CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              {groupScopes.length} groups · Assign FASL / Core Team Leaders when creating
            </p>
          </div>
          <Button onClick={openCreateGroup} size="sm" className="gap-2 w-full sm:w-auto bg-[#8B2323] hover:bg-[#721515] text-white">
            <Plus className="w-4 h-4" /> Add Group
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {groupSections.map((section) => {
            const sectionOpen = Boolean(openGroupSections[section.scope]);
            return (
            <section key={section.scope} className="rounded-xl border border-border bg-[#FAF7F2]">
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 p-3 text-left"
                aria-expanded={sectionOpen}
                onClick={() => setOpenGroupSections((current) => ({ ...current, [section.scope]: !current[section.scope] }))}
              >
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#1A202C]">{section.title}</h3>
                  <p className="text-[11px] text-muted-foreground">{section.hint}</p>
                </div>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="flex h-7 min-w-7 items-center justify-center rounded-full border border-[#E5D5C5] bg-white px-2 text-sm font-semibold text-[#1A202C]">
                    {section.groups.length}
                  </span>
                  <ChevronDown className={`h-4 w-4 text-[#1A202C] transition-transform ${sectionOpen ? 'rotate-180' : ''}`} />
                </span>
              </button>
              {sectionOpen && (
              <div className="grid grid-cols-1 gap-2 px-3 pb-3 sm:grid-cols-2 lg:grid-cols-3">
                {section.groups.map(({ group, label, coreName }) => (
                  <div
                    key={`${group.name}-${group.scope}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-white px-3 py-2.5 hover:border-primary/30 hover:shadow-sm transition-all group/item cursor-pointer"
                    onClick={() => {
                      setManagingGroup(group.name);
                      setMemberSearch('');
                      setIsEditingGroup(false);
                      setEditGroupStep(0);
                      setEditingGroupName(group.name);
                      setEditingGroupScope(group.scope);
                      setEditingCoreLink(group.coreGroupId ? String(group.coreGroupId) : 'standalone');
                      const groupLeaders = users.filter(u => u.role === 'group_leader' && u.groups.includes(group.name));
                      setEditingLeaderId(groupLeaders.length > 0 ? groupLeaders[0].id : '');
                    }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1A202C]">{label}</p>
                      {section.scope !== 'global' && !isCampusLeaderOnly && (
                        <p className="truncate text-[11px] text-muted-foreground">
                          {coreName ? coreName : 'Campus only'}
                        </p>
                      )}
                    </div>
                    <Button
                      variant="ghost" size="icon"
                      className="h-7 w-7 shrink-0 opacity-100 sm:opacity-0 sm:group-hover/item:opacity-100 transition-opacity text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteGroupConfirm({
                          name: group.name,
                          scope: group.scope,
                          id: (group as any).id,
                        });
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              )}
            </section>
            );
          })}
        </CardContent>
      </Card>
      )}

      {/* System Settings (IT Team Only) — last on page */}
      {isIT && (
      <Card className="border-border">
        <CardHeader className="pb-4">
          <CardTitle className="text-xl flex items-center gap-2">
            <Shield className="w-5 h-5 text-primary" />
            System Configuration
          </CardTitle>
          <p className="text-sm text-muted-foreground mt-1">Manage global application settings</p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[#1A202C]">App Version Control</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Android and iOS are independent. Set the store version you just released, then optionally force that platform to update. 0.0.0 / 0.1.0 means no prompt.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[#7A6150]">Android</p>
                <div className="space-y-2">
                  <Label>Minimum Version</Label>
                  <Input
                    value={minAppVersionAndroid}
                    onChange={(e) => setMinAppVersionAndroid(e.target.value)}
                    placeholder="e.g. 0.1.0"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Users below this version will be <span className="font-semibold text-destructive">forced to update</span>.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Latest Version</Label>
                  <Input
                    value={latestAppVersionAndroid}
                    onChange={(e) => setLatestAppVersionAndroid(e.target.value)}
                    placeholder="e.g. 0.1.0"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Shown as the current Play Store release target.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Android Store URL</Label>
                  <Input
                    value={androidStoreUrl}
                    onChange={(e) => setAndroidStoreUrl(e.target.value)}
                    placeholder="https://play.google.com/store/apps/details?id=..."
                  />
                  <p className="text-[10px] text-muted-foreground">Google Play Store link for the app.</p>
                </div>
                {isForcingVersion(minAppVersionAndroid) ? (
                  <p className="text-xs text-destructive">Android users must update from the Play Store to continue.</p>
                ) : (
                  <p className="text-xs text-muted-foreground">Android users are not being forced to update.</p>
                )}
                <div className="flex flex-col gap-2">
                  <Button type="button" variant="destructive" onClick={() => requestForceAll('android')}>
                    Force all Android users to update
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!isForcingVersion(minAppVersionAndroid)}
                    onClick={() => void stopForcingPlatform('android')}
                  >
                    Stop forcing Android
                  </Button>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[#7A6150]">Apple (iOS)</p>
                <div className="space-y-2">
                  <Label>Minimum Version</Label>
                  <Input
                    value={minAppVersionIos}
                    onChange={(e) => setMinAppVersionIos(e.target.value)}
                    placeholder="e.g. 0.1.0"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Users below this version will be <span className="font-semibold text-destructive">forced to update</span>.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>Latest Version</Label>
                  <Input
                    value={latestAppVersionIos}
                    onChange={(e) => setLatestAppVersionIos(e.target.value)}
                    placeholder="e.g. 0.1.0"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Shown as the current App Store release target.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>iOS Store URL</Label>
                  <Input
                    value={iosStoreUrl}
                    onChange={(e) => setIosStoreUrl(e.target.value)}
                    placeholder="https://apps.apple.com/app/id..."
                  />
                  <p className="text-[10px] text-muted-foreground">Apple App Store link for the app.</p>
                </div>
                {isForcingVersion(minAppVersionIos) ? (
                  <p className="text-xs text-destructive">iOS users must update from the App Store to continue.</p>
                ) : (
                  <p className="text-xs text-muted-foreground">iOS users are not being forced to update.</p>
                )}
                <div className="flex flex-col gap-2">
                  <Button type="button" variant="destructive" onClick={() => requestForceAll('ios')}>
                    Force all iOS users to update
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!isForcingVersion(minAppVersionIos)}
                    onClick={() => void stopForcingPlatform('ios')}
                  >
                    Stop forcing iOS
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Force Update Message</Label>
              <Textarea
                value={forceUpdateMessage}
                onChange={(e) => setForceUpdateMessage(e.target.value)}
                rows={3}
                placeholder="Message shown when a force update is required"
                className="resize-none"
              />
              <p className="text-[10px] text-muted-foreground">Custom message shown when a force update is required.</p>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-[#1A202C] mb-3">Home Screen Stats</h3>
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Total Members</Label>
                <Input
                  type="number"
                  value={statsMembers}
                  onChange={(e) => setStatsMembers(Number(e.target.value))}
                  placeholder="2500"
                />
                <p className="text-[10px] text-muted-foreground">Displayed on the home screen as &quot;X MEMBERS&quot;</p>
              </div>

              <div className="space-y-2">
                <Label>Total Groups</Label>
                <Input
                  type="number"
                  value={statsGroups}
                  onChange={(e) => setStatsGroups(Number(e.target.value))}
                  placeholder="25"
                />
                <p className="text-[10px] text-muted-foreground">Displayed on the home screen as &quot;X+ GROUPS&quot;</p>
              </div>

              <div className="space-y-2">
                <Label>Years Serving</Label>
                <Input
                  type="number"
                  value={statsYears}
                  onChange={(e) => setStatsYears(Number(e.target.value))}
                  placeholder="15"
                />
                <p className="text-[10px] text-muted-foreground">Displayed on the home screen as &quot;X YRS SERVING&quot;</p>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button onClick={handleSaveSettings} disabled={savingSettings}>
              {savingSettings ? 'Saving...' : 'Save Configuration'}
            </Button>
          </div>
        </CardContent>
      </Card>
      )}

      <AlertDialog open={forceConfirmOpen} onOpenChange={(open) => {
        setForceConfirmOpen(open);
        if (!open) setPendingForce(null);
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Force all {pendingForce === 'ios' ? 'iOS' : 'Android'} users?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Every {pendingForce === 'ios' ? 'iOS' : 'Android'} user below the store version will need to update from the {pendingForce === 'ios' ? 'App Store' : 'Play Store'} before they can keep using the app. {pendingForce === 'ios' ? 'Android' : 'iOS'} users are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmForceAll()} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Force {pendingForce === 'ios' ? 'iOS' : 'Android'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Campus Create/Edit Dialog — one question at a time */}
      <Dialog open={campusDialogOpen} onOpenChange={setCampusDialogOpen}>
        <DialogContent className={adminStepDialogClass}>
          <DialogHeader className="min-w-0 text-left">
            <DialogTitle className="sr-only">{editingCampusId ? 'Edit Campus' : 'New Campus'}</DialogTitle>
            <AdminStepHeader
              title={editingCampusId ? 'Edit Campus' : 'New Campus'}
              stepIndex={Math.min(campusStep, CAMPUS_FORM_STEPS.length - 1)}
              stepCount={CAMPUS_FORM_STEPS.length}
            />
          </DialogHeader>
          <div className="min-w-0 space-y-3">
            {campusStep > 0 && campusForm.name ? (
              <p className="rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground">{campusForm.name}</p>
            ) : null}

            {campusStepId === 'name' && (
              <div className="space-y-1.5">
                <Label>Campus name</Label>
                <Input
                  autoFocus
                  className={`h-11 w-full min-w-0 ${adminStepFieldClass}`}
                  value={campusForm.name}
                  onChange={(e) => setCampusForm({ ...campusForm, name: e.target.value })}
                  placeholder="e.g. South Campus"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      goCampusNext();
                    }
                  }}
                />
              </div>
            )}

            {campusStepId === 'pastor' && (
              <div className="space-y-1.5">
                <Label>Pastor / leader</Label>
                <Input autoFocus className={`h-11 w-full min-w-0 ${adminStepFieldClass}`} value={campusForm.pastor} onChange={(e) => setCampusForm({ ...campusForm, pastor: e.target.value })} placeholder="e.g. Pastor David" />
                <p className="text-[11px] text-muted-foreground">Optional. Continue if you want to add this later.</p>
              </div>
            )}

            {campusStepId === 'phone' && (
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input autoFocus className={`h-11 w-full min-w-0 ${adminStepFieldClass}`} value={campusForm.phone || ''} onChange={(e) => setCampusForm({ ...campusForm, phone: e.target.value })} placeholder="+1..." />
              </div>
            )}

            {campusStepId === 'email' && (
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input autoFocus className={`h-11 w-full min-w-0 ${adminStepFieldClass}`} type="email" value={campusForm.email || ''} onChange={(e) => setCampusForm({ ...campusForm, email: e.target.value })} placeholder="hello@..." />
              </div>
            )}

            {campusStepId === 'address' && (
              <div className="space-y-1.5">
                <Label>Address</Label>
                <Textarea
                  autoFocus
                  className={`w-full min-w-0 resize-none break-words [overflow-wrap:anywhere] ${adminStepFieldClass}`}
                  rows={3}
                  value={campusForm.address || ''}
                  onChange={(e) => setCampusForm({ ...campusForm, address: e.target.value })}
                  placeholder="123 Church St"
                />
              </div>
            )}

            {campusStepId === 'city' && (
              <div className="space-y-1.5">
                <Label>City</Label>
                <Input autoFocus className={`h-11 w-full min-w-0 ${adminStepFieldClass}`} value={campusForm.city || ''} onChange={(e) => setCampusForm({ ...campusForm, city: e.target.value })} placeholder="City" />
              </div>
            )}

            {campusStepId === 'zip' && (
              <div className="space-y-1.5">
                <Label>Zip code</Label>
                <Input autoFocus className={`h-11 w-full min-w-0 ${adminStepFieldClass}`} value={campusForm.zipCode || ''} onChange={(e) => setCampusForm({ ...campusForm, zipCode: e.target.value })} placeholder="Zip" />
              </div>
            )}

            {campusStepId === 'map' && (() => {
              const latitudeEmpty = campusForm.latitude === undefined || Number.isNaN(campusForm.latitude);
              const longitudeEmpty = campusForm.longitude === undefined || Number.isNaN(campusForm.longitude);
              return (
              <div className="space-y-3">
                <Label>Map location</Label>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Latitude</Label>
                  <Input autoFocus={latitudeEmpty} className={`h-11 w-full min-w-0 ${latitudeEmpty ? adminStepFieldClass : ''}`} type="number" step="any" value={campusForm.latitude ?? ''} onChange={(e) => setCampusForm({ ...campusForm, latitude: e.target.value === '' ? undefined : parseFloat(e.target.value) })} placeholder="e.g. 23.0238" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Longitude</Label>
                  <Input autoFocus={!latitudeEmpty && longitudeEmpty} className={`h-11 w-full min-w-0 ${!latitudeEmpty && longitudeEmpty ? adminStepFieldClass : ''}`} type="number" step="any" value={campusForm.longitude ?? ''} onChange={(e) => setCampusForm({ ...campusForm, longitude: e.target.value === '' ? undefined : parseFloat(e.target.value) })} placeholder="e.g. 72.5664" />
                </div>
              </div>
              );
            })()}

            {campusStepId === 'services' && (
              <div className="space-y-2">
                <Label>Service times</Label>
                {campusForm.serviceTimes?.map((st, idx) => {
                  const dayEmpty = !st.day.trim();
                  const timesEmpty = !st.times.some((time) => time.trim());
                  const earlierOpen = (campusForm.serviceTimes || []).slice(0, idx).some((item) => !item.day.trim() || !item.times.some((time) => time.trim()));
                  const highlightDay = dayEmpty && !earlierOpen;
                  const highlightTimes = !dayEmpty && timesEmpty && !earlierOpen;
                  return (
                  <div key={idx} className="grid grid-cols-1 gap-2">
                    <Input
                      autoFocus={highlightDay}
                      className={`h-11 w-full min-w-0 ${highlightDay ? adminStepFieldClass : ''}`}
                      placeholder="Day (e.g. Sunday)"
                      value={st.day}
                      onChange={(e) => {
                        const newST = [...(campusForm.serviceTimes || [])];
                        newST[idx] = { ...newST[idx], day: e.target.value };
                        setCampusForm({ ...campusForm, serviceTimes: newST });
                      }}
                    />
                    <Input
                      autoFocus={highlightTimes}
                      className={`h-11 w-full min-w-0 ${highlightTimes ? adminStepFieldClass : ''}`}
                      placeholder="Times (e.g. 9:00 AM, 11:00 AM)"
                      value={st.times.join(', ')}
                      onChange={(e) => {
                        const newST = [...(campusForm.serviceTimes || [])];
                        newST[idx] = { ...newST[idx], times: e.target.value.split(',').map(t => t.trim()) };
                        setCampusForm({ ...campusForm, serviceTimes: newST });
                      }}
                    />
                  </div>
                  );
                })}
              </div>
            )}

            {campusStepId === 'prayer' && (
              <div className="space-y-2">
                <Label>Prayer wall broadcast</Label>
                <div className="grid grid-cols-1 gap-2">
                  <AdminStepOption
                    selected={(campusForm.prayerBroadcastLevel || 'all_campuses') === 'all_campuses'}
                    title="All campuses"
                    description="Members can broadcast globally, locally, or to groups."
                    onClick={() => setCampusForm({ ...campusForm, prayerBroadcastLevel: 'all_campuses' })}
                  />
                  <AdminStepOption
                    selected={campusForm.prayerBroadcastLevel === 'campus_only'}
                    title="This campus only"
                    description="Members can broadcast to this campus or its groups."
                    onClick={() => setCampusForm({ ...campusForm, prayerBroadcastLevel: 'campus_only' })}
                  />
                  <AdminStepOption
                    selected={campusForm.prayerBroadcastLevel === 'group_only'}
                    title="Fellowship groups only"
                    description="Members can broadcast only to their assigned groups."
                    onClick={() => setCampusForm({ ...campusForm, prayerBroadcastLevel: 'group_only' })}
                  />
                </div>
              </div>
            )}
          </div>
          {editingCampusId && isLastCampusStep ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setCampusDialogOpen(false);
                router.push(`/admin/users?campus=${editingCampusId}&action=add`);
              }}
              className="h-11 w-full gap-2 bg-muted text-muted-foreground hover:bg-muted/80"
            >
              <UserPlus className="w-4 h-4" /> Add Members
            </Button>
          ) : null}
          <AdminStepFooter
            stepIndex={campusStep}
            isLast={isLastCampusStep}
            ready={campusStepReady}
            onBack={() => setCampusStep((step) => Math.max(0, step - 1))}
            onNext={goCampusNext}
            lastLabel={editingCampusId ? 'Save' : 'Create Campus'}
          />
        </DialogContent>
      </Dialog>

      {/* Group Create Dialog — one question at a time */}
      <Dialog open={groupDialogOpen} onOpenChange={setGroupDialogOpen}>
        <DialogContent className={adminStepDialogClass}>
          <DialogHeader>
            <DialogTitle className="sr-only">New Group</DialogTitle>
            <AdminStepHeader
              title="New Group"
              stepIndex={groupStepIndex}
              stepCount={groupCreateSteps.length}
              hint={isCampusLeaderOnly ? scopeChoiceLabel : undefined}
            />
          </DialogHeader>
          <div className="space-y-3 py-1">
            {groupStepIndex > 0 && scopeChoiceLabel && (
              <p className="rounded-xl bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                {scopeChoiceLabel}
                {activeGroupStep !== 'link' && campusGroupMode === 'link_core' ? ' · Link to a core group' : ''}
                {activeGroupStep !== 'link' && campusGroupMode === 'standalone' ? ' · Without a core group' : ''}
                {activeGroupStep === 'leader' && replicateOnCampuses === true ? ' · Every campus' : ''}
                {activeGroupStep === 'leader' && replicateOnCampuses === false ? ' · All Campus only' : ''}
              </p>
            )}

            {activeGroupStep === 'scope' && (
              <div className="space-y-2">
                <Label>Where should this group live?</Label>
                <div className="grid grid-cols-1 gap-2">
                  <AdminStepOption
                    selected={newGroupScope === 'global'}
                    title="Core (All Campuses)"
                    description="Appointed leader becomes a Core Team Leader."
                    onClick={() => {
                      setNewGroupScope('global');
                      setNewGroupLeaderId('');
                      setLinkedCoreGroupId('');
                      setCampusGroupMode(null);
                      setReplicateOnCampuses(null);
                      setNewGroup('');
                    }}
                  />
                  {campuses.map((c) => (
                    <AdminStepOption
                      key={c.id}
                      selected={newGroupScope === c.id}
                      title={c.name}
                      description="Campus group. Appointed leader becomes a FASL Leader."
                      onClick={() => {
                        setNewGroupScope(c.id);
                        setNewGroupLeaderId('');
                        setLinkedCoreGroupId('');
                        setCampusGroupMode(null);
                        setReplicateOnCampuses(null);
                        setNewGroup('');
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {activeGroupStep === 'link' && (
              <div className="space-y-2">
                <Label>Link this group to a core group?</Label>
                <div className="grid grid-cols-1 gap-2">
                  <AdminStepOption
                    selected={campusGroupMode === 'link_core'}
                    title="Link to core group"
                    description="Create a campus FASL group under an existing Core group."
                    onClick={() => {
                      setCampusGroupMode('link_core');
                      setNewGroup('');
                    }}
                  />
                  <AdminStepOption
                    selected={campusGroupMode === 'standalone'}
                    title="Create without a core group"
                    description="Campus-only group with no Core group association."
                    onClick={() => {
                      setCampusGroupMode('standalone');
                      setLinkedCoreGroupId('');
                    }}
                  />
                </div>
              </div>
            )}

            {activeGroupStep === 'details' && (
              isCampusScopedCreate && campusGroupMode === 'link_core' ? (
                <div className="space-y-2">
                  <Label>Which core group?</Label>
                  {availableCoreGroups.length === 0 ? (
                    <p className="text-sm text-muted-foreground rounded-xl border border-dashed border-border p-3">
                      {coreGroups.length === 0
                        ? 'No Core groups exist yet. Go back and choose “Create without a core group”.'
                        : 'All Core groups are already linked on this campus. Go back and choose “Create without a core group”.'}
                    </p>
                  ) : (
                    <Select value={linkedCoreGroupId || 'none'} onValueChange={(v) => setLinkedCoreGroupId(v === 'none' ? '' : v)}>
                      <SelectTrigger className={`h-11 ${adminStepFieldClass}`}><SelectValue placeholder="Select a Core group" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Select a Core group</SelectItem>
                        {availableCoreGroups.map((g) => (
                          <SelectItem key={g.id} value={g.id!}>{g.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {groupNamePreview && (
                    <p className="text-[11px] text-muted-foreground">
                      Saved as: <span className="font-semibold text-foreground">{groupNamePreview}</span>
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Group name</Label>
                  <Input
                    autoFocus
                    value={newGroup}
                    onChange={(e) => setNewGroup(e.target.value)}
                    placeholder="e.g. youth"
                    className={`h-11 ${adminStepFieldClass}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        goGroupStepNext();
                      }
                    }}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {groupNamePreview
                      ? <>Saved as: <span className="font-semibold text-foreground">{groupNamePreview}</span></>
                      : effectiveGroupScope === 'global'
                        ? 'Will be prefixed with “All Campus”.'
                        : `Will be prefixed with “${getGroupNamePrefix(effectiveGroupScope)}”.`}
                  </p>
                </div>
              )
            )}

            {activeGroupStep === 'replicate' && (
              <div className="space-y-2">
                <Label>Create this group on every campus?</Label>
                <div className="grid grid-cols-1 gap-2">
                  <AdminStepOption
                    selected={replicateOnCampuses === true}
                    title="Yes, on every campus"
                    description={
                      campuses.length === 1
                        ? `${campuses[0].name} gets a group linked to this All Campus group.`
                        : `Each campus gets its own group linked to this All Campus group.`
                    }
                    onClick={() => setReplicateOnCampuses(true)}
                  />
                  <AdminStepOption
                    selected={replicateOnCampuses === false}
                    title="No, only All Campus"
                    description="Campuses can add this group later and link it to the core group."
                    onClick={() => setReplicateOnCampuses(false)}
                  />
                </div>
              </div>
            )}

            {activeGroupStep === 'leader' && (
              <div className="space-y-2">
                <Label>Assign {leaderRoleLabel}</Label>
                <Popover open={newLeaderComboboxOpen} onOpenChange={setNewLeaderComboboxOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={newLeaderComboboxOpen}
                      className={`h-11 w-full justify-between font-normal ${adminStepFieldClass}`}
                    >
                      {newGroupLeaderId
                        ? (newGroupLeaderId === 'none'
                            ? 'No leader yet'
                            : leaderCandidates.find(u => u.id === newGroupLeaderId)?.name || 'Select a leader...')
                        : 'Select a leader (optional)'}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
                    <Command>
                      <CommandInput placeholder="Search leader..." />
                      <CommandList>
                        <CommandEmpty>No leader found.</CommandEmpty>
                        <CommandGroup>
                          <CommandItem
                            key="none"
                            value="none"
                            onSelect={() => {
                              setNewGroupLeaderId('none');
                              setNewLeaderComboboxOpen(false);
                            }}
                          >
                            <Check className={cn('mr-2 h-4 w-4', newGroupLeaderId === 'none' || newGroupLeaderId === '' ? 'opacity-100' : 'opacity-0')} />
                            No leader yet
                          </CommandItem>
                          {leaderCandidates.map((u) => (
                            <CommandItem
                              key={u.id}
                              value={`${u.name} ${u.id}`}
                              onSelect={() => {
                                setNewGroupLeaderId(u.id === newGroupLeaderId ? '' : u.id);
                                setNewLeaderComboboxOpen(false);
                              }}
                            >
                              <Check className={cn('mr-2 h-4 w-4', newGroupLeaderId === u.id ? 'opacity-100' : 'opacity-0')} />
                              {u.name}
                              {u.role === 'group_leader'
                                ? ` · ${getRoleLabel(u.role, u.campusId)}`
                                : ''}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <p className="text-[11px] text-muted-foreground">
                  Optional. You can create the group now and assign a leader later.
                </p>
              </div>
            )}
          </div>
          <AdminStepFooter
            stepIndex={groupStepIndex}
            isLast={isLastGroupStep}
            ready={groupStepReady}
            busy={creatingGroup}
            busyLabel="Creating..."
            onBack={goGroupStepBack}
            onNext={goGroupStepNext}
            lastLabel="Create Group"
          />
        </DialogContent>
      </Dialog>

      {/* Delete Campus Confirm */}
      <Dialog open={deleteCampusConfirm !== null} onOpenChange={() => setDeleteCampusConfirm(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Delete Campus?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Users assigned to this campus won&#39;t be deleted but will need reassignment.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteCampusConfirm(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteCampusConfirm && handleDeleteCampus(deleteCampusConfirm)}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Group Confirm */}
      <Dialog open={deleteGroupConfirm !== null} onOpenChange={() => setDeleteGroupConfirm(null)}>
        <DialogContent className="max-w-sm">
          {(() => {
            const linkedCampusGroups = deleteGroupConfirm?.scope === 'global' && deleteGroupConfirm.id
              ? groupScopes.filter((group) => String(group.coreGroupId || '') === String(deleteGroupConfirm.id))
              : [];
            const linkedPreview = linkedCampusGroups.length <= 3
              ? linkedCampusGroups.map((group) => group.name).join(', ')
              : `${linkedCampusGroups.slice(0, 2).map((group) => group.name).join(', ')}, and ${linkedCampusGroups.length - 2} more`;
            return (
              <>
                <DialogHeader><DialogTitle>Delete Group?</DialogTitle></DialogHeader>
                <p className="text-sm text-muted-foreground">
                  Delete <span className="font-semibold text-foreground">{deleteGroupConfirm?.name}</span>?
                  {linkedCampusGroups.length > 0
                    ? ` It is linked to ${linkedCampusGroups.length} campus ${linkedCampusGroups.length === 1 ? 'group' : 'groups'}: ${linkedPreview}.`
                    : ' Members will be removed from this group.'}
                </p>
                <DialogFooter className="flex-col sm:flex-col sm:items-stretch">
                  {linkedCampusGroups.length > 0 ? (
                    <>
                      <Button variant="destructive" onClick={() => handleDeleteGroup(true)}>Delete on every campus</Button>
                      <Button variant="outline" onClick={() => handleDeleteGroup(false)}>Delete All Campus only</Button>
                    </>
                  ) : (
                    <Button variant="destructive" onClick={() => handleDeleteGroup(false)}>Delete</Button>
                  )}
                  <Button variant="outline" onClick={() => setDeleteGroupConfirm(null)}>Cancel</Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* ── Manage Group Members Dialog ── */}
      <Dialog open={managingGroup !== null} onOpenChange={() => setManagingGroup(null)}>
        <DialogContent className="flex max-h-[min(90dvh,90%)] max-w-lg flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              {isEditingGroup ? 'Edit Group' : managingGroup}
            </DialogTitle>
          </DialogHeader>

          {/* Group Info Section */}
          {managingGroup && (
            <div className={`relative grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/20 p-4 text-sm ${isEditingGroup ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain' : 'shrink-0'}`}>
              {!isEditingGroup && (
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="absolute top-2 right-2 h-6 w-6 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setEditGroupStep(0);
                    setIsEditingGroup(true);
                  }}
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </Button>
              )}

              {(() => {
                const groupObj = groupScopes.find(g => g.name === managingGroup);
                const scopeName = groupObj?.scope === 'global' ? 'Core (All Campuses)' : (campuses.find(c => c.id === groupObj?.scope)?.name || groupObj?.scope);
                const leaders = users.filter(u => u.role === 'group_leader' && u.groups.includes(managingGroup));
                
                if (isEditingGroup) {
                  const availableEditCoreGroups = coreGroups.filter(g => {
                    if (g.id === groupObj?.coreGroupId) return true; // Can keep current
                    // Otherwise check if available for this campus
                    const linkedIds = new Set(
                      groupScopes.filter(gs => gs.scope === editingGroupScope && gs.coreGroupId).map(gs => String(gs.coreGroupId))
                    );
                    return g.id && !linkedIds.has(String(g.id));
                  });

                  const editLeaderCandidates = users
                    .filter((u) => {
                      if (editingGroupScope === 'global') return true;
                      return u.campusId === editingGroupScope || u.campusId === 'global';
                    })
                    .sort((a, b) => a.name.localeCompare(b.name));

                  const editSteps: Array<'scope' | 'link' | 'core' | 'name' | 'leader'> = [];
                  if (!isCampusLeaderOnly) editSteps.push('scope');
                  if (editingGroupScope !== 'global') editSteps.push('link');
                  if (editingGroupScope !== 'global' && editingCoreLink !== 'standalone') editSteps.push('core');
                  editSteps.push('name', 'leader');
                  const editIndex = Math.min(editGroupStep, editSteps.length - 1);
                  const editStep = editSteps[editIndex];
                  const editIsLast = editIndex === editSteps.length - 1;
                  const editReady =
                    editStep === 'name'
                      ? Boolean(editingGroupName.trim())
                      : editStep === 'core'
                        ? Boolean(editingCoreLink && editingCoreLink !== 'standalone' && editingCoreLink !== 'pending')
                        : editStep === 'link'
                          ? editingCoreLink === 'standalone' || editingCoreLink === 'pending' || Boolean(editingCoreLink)
                          : Boolean(editingGroupScope);

                  const saveGroupEdits = async () => {
                    if (!groupObj || !(groupObj as any).id) return;
                    setIsSavingGroup(true);
                    const updates: any = {
                      name: editingGroupName.trim(),
                      scope: editingGroupScope,
                    };
                    if (editingGroupScope !== 'global') {
                      updates.coreGroupId = editingCoreLink === 'standalone' || editingCoreLink === 'pending' ? null : editingCoreLink;
                    } else {
                      updates.coreGroupId = null;
                    }
                    if (editingLeaderId !== 'none' && editingLeaderId !== '') {
                      updates.leaderId = editingLeaderId;
                    }
                    const res = await updateGroup((groupObj as any).id, updates);
                    setIsSavingGroup(false);
                    if (res.success) {
                      setManagingGroup(res.group.name);
                      setIsEditingGroup(false);
                      setEditGroupStep(0);
                      toast.success('Group updated successfully');
                    } else {
                      toast.error(res.error || 'Failed to update group');
                    }
                  };

                  return (
                    <div className="col-span-2 space-y-3">
                      <p className="text-xs text-muted-foreground">
                        Step {editIndex + 1} of {editSteps.length}
                      </p>

                      {editStep === 'scope' && (
                        <div className="space-y-2">
                          <Label>Where should this group live?</Label>
                          <div className="grid grid-cols-1 gap-2">
                            <AdminStepOption
                              selected={editingGroupScope === 'global'}
                              title="Core (All Campuses)"
                              description="Appointed leader becomes a Core Team Leader."
                              disabled={isSavingGroup}
                              onClick={() => {
                                setEditingGroupScope('global');
                                setEditingCoreLink('standalone');
                              }}
                            />
                            {campuses.map((c) => (
                              <AdminStepOption
                                key={c.id}
                                selected={editingGroupScope === c.id}
                                title={c.name}
                                description="Campus group. Appointed leader becomes a FASL Leader."
                                disabled={isSavingGroup}
                                onClick={() => setEditingGroupScope(c.id)}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {editStep === 'link' && (
                        <div className="space-y-2">
                          <Label>Link this group to a core group?</Label>
                          <div className="grid grid-cols-1 gap-2">
                            <AdminStepOption
                              selected={editingCoreLink !== 'standalone'}
                              title="Link to core group"
                              description="Keep this campus group under a Core group."
                              disabled={isSavingGroup}
                              onClick={() => {
                                if (editingCoreLink === 'standalone') setEditingCoreLink('pending');
                              }}
                            />
                            <AdminStepOption
                              selected={editingCoreLink === 'standalone'}
                              title="Create without a core group"
                              description="Campus-only group with no Core group association."
                              disabled={isSavingGroup}
                              onClick={() => setEditingCoreLink('standalone')}
                            />
                          </div>
                        </div>
                      )}

                      {editStep === 'core' && (
                        <div className="space-y-2">
                          <Label>Which core group?</Label>
                          {availableEditCoreGroups.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground">
                              No Core groups are available. Go back and choose “Create without a core group”.
                            </p>
                          ) : (
                            <Select
                              value={editingCoreLink && editingCoreLink !== 'pending' ? editingCoreLink : 'none'}
                              onValueChange={(value) => setEditingCoreLink(value === 'none' ? 'pending' : value)}
                              disabled={isSavingGroup}
                            >
                              <SelectTrigger className={`h-11 ${adminStepFieldClass}`}><SelectValue placeholder="Select a Core group" /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">Select a Core group</SelectItem>
                                {availableEditCoreGroups.map((g) => (
                                  <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        </div>
                      )}

                      {editStep === 'name' && (
                        <div className="space-y-1.5">
                          <Label>Group name</Label>
                          <Input
                            autoFocus
                            className={`h-11 ${adminStepFieldClass}`}
                            value={editingGroupName}
                            onChange={(e) => setEditingGroupName(e.target.value)}
                            disabled={isSavingGroup}
                          />
                        </div>
                      )}

                      {editStep === 'leader' && (
                        <div className="space-y-1.5">
                          <Label>Assign leader</Label>
                          <Popover open={editLeaderComboboxOpen} onOpenChange={setEditLeaderComboboxOpen}>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                role="combobox"
                                disabled={isSavingGroup}
                                aria-expanded={editLeaderComboboxOpen}
                                className={`h-11 w-full justify-between font-normal ${adminStepFieldClass}`}
                              >
                                {editingLeaderId && editingLeaderId !== 'none'
                                  ? editLeaderCandidates.find(u => u.id === editingLeaderId)?.name || 'No leader assigned'
                                  : 'No leader assigned'}
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
                              <Command>
                                <CommandInput placeholder="Search leader..." />
                                <CommandList>
                                  <CommandEmpty>No leader found.</CommandEmpty>
                                  <CommandGroup>
                                    <CommandItem
                                      value="none"
                                      onSelect={() => {
                                        setEditingLeaderId('none');
                                        setEditLeaderComboboxOpen(false);
                                      }}
                                    >
                                      <Check className={cn('mr-2 h-4 w-4', editingLeaderId === 'none' || editingLeaderId === '' ? 'opacity-100' : 'opacity-0')} />
                                      No leader assigned
                                    </CommandItem>
                                    {editLeaderCandidates.map((u) => (
                                      <CommandItem
                                        key={u.id}
                                        value={`${u.name} ${u.id}`}
                                        onSelect={() => {
                                          setEditingLeaderId(u.id === editingLeaderId ? '' : u.id);
                                          setEditLeaderComboboxOpen(false);
                                        }}
                                      >
                                        <Check className={cn('mr-2 h-4 w-4', editingLeaderId === u.id ? 'opacity-100' : 'opacity-0')} />
                                        {u.name} {u.role === 'member' ? '' : `(${u.role.replace('_', ' ')})`}
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          <p className="text-[11px] text-muted-foreground">Optional. A new leader is added to this group.</p>
                        </div>
                      )}

                      <AdminStepFooter
                        stepIndex={editIndex}
                        isLast={editIsLast}
                        ready={editReady}
                        busy={isSavingGroup}
                        onBack={() => setEditGroupStep((step) => Math.max(0, step - 1))}
                        onNext={() => {
                          if (!editReady || isSavingGroup) return;
                          if (editIsLast) {
                            void saveGroupEdits();
                            return;
                          }
                          setEditGroupStep(editIndex + 1);
                        }}
                        lastLabel="Save Changes"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-10 w-full"
                        disabled={isSavingGroup}
                        onClick={() => {
                          setIsEditingGroup(false);
                          setEditGroupStep(0);
                          setEditingGroupName(managingGroup || '');
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  );
                }

                return (
                  <>
                    <div className="space-y-0.5 pr-6">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Campus Scope</p>
                      <p className="font-medium text-[#1A202C]">{scopeName}</p>
                    </div>
                    {groupObj?.scope !== 'global' && (
                      <div className="space-y-0.5">
                        <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Core Link</p>
                        <p className="font-medium text-[#1A202C]">{groupObj?.coreGroupId ? 'Linked to Core Group' : 'Standalone Campus Group'}</p>
                      </div>
                    )}
                    <div className="space-y-0.5">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Group Leader(s)</p>
                      <p className="font-medium text-[#1A202C]">{leaders.length > 0 ? leaders.map(l => l.name).join(', ') : 'No leader assigned'}</p>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Total Members</p>
                      <p className="font-medium text-[#1A202C]">{groupMembers.members.length}</p>
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {!isEditingGroup && (
          <>
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search members by name or email..."
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* Member List */}
          <div className="flex-1 overflow-y-auto space-y-1 min-h-0 max-h-[50vh] pr-1">
            {filteredUsers.map(user => {
              const isMember = user.groups.includes(managingGroup || '');
              const userCampus = campuses.find(c => c.id === user.campusId);
              return (
                <div
                  key={user.id}
                  onClick={() => toggleUserInGroup(user)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all ${
                    isMember
                      ? 'bg-primary/10 border border-primary/20 hover:bg-primary/15'
                      : 'bg-muted/20 border border-transparent hover:bg-muted/40'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    isMember ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}>
                    {user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{user.name}</p>
                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      {!user.email.startsWith('linked_') ? (
                        <span className="truncate">{user.email}</span>
                      ) : (() => {
                        const parentUser = user.parentAccountId ? users.find(u => u.id === user.parentAccountId) : null;
                        return (
                          <span className="truncate italic text-muted-foreground/60">
                            Linked to {parentUser ? parentUser.name : 'Parent Account'}
                          </span>
                        );
                      })()}
                      {userCampus && (
                        <Badge variant="outline" className="text-[9px] shrink-0">
                          {userCampus.name}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    isMember
                      ? 'bg-primary text-primary-foreground'
                      : 'border-2 border-muted-foreground/30'
                  }`}>
                    {isMember && <Check className="w-3.5 h-3.5" />}
                  </div>
                </div>
              );
            })}
            {filteredUsers.length === 0 && (
              <div className="text-center py-8">
                <Users className="w-8 h-8 mx-auto text-muted-foreground/30 mb-2" />
                <p className="text-sm text-muted-foreground">No members found</p>
              </div>
            )}
          </div>
          </>
          )}

          {!isEditingGroup && (
            <DialogFooter>
              <Button variant="outline" onClick={() => setManagingGroup(null)}>Done</Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
