"use client";

import React, { useState } from 'react';
import { useAuth, type ChurchMember } from '@/lib/auth-context';
import { useAdminData } from '@/lib/admin-data-context';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { AssignGroupsPicker } from '@/components/admin/assign-groups-picker';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  UserPlus, Clock, CheckCircle, XCircle, Mail, Phone, Calendar,
  Building2, Heart, User, Users, Link2, Search,
} from 'lucide-react';
import { RejectMemberDialog } from '@/components/ui/reject-member-dialog';
import { toast } from 'sonner';
import { formatDDMMYYYY } from '@/lib/date-utils';
import { getRejectionReasonLabel } from '@/lib/rejection-reasons';
import { Input } from '@/components/ui/input';
import type { Group } from '@/lib/types';

function allCampusLabel(name: string) {
  return name.replace(/^All Campus\s+/i, '').trim();
}

function summarizedMemberGroups(
  names: string[],
  groupScopes: Group[],
  campusOnly?: { id: string; name: string },
) {
  const byName = new Map(groupScopes.map((group) => [group.name, group]));
  const held = new Set(names);
  const globalHeld = groupScopes.filter((group) => group.scope === 'global' && held.has(group.name));
  const globalIds = new Set(globalHeld.map((group) => String(group.id || '')));
  const parentLabels = globalHeld
    .map((group) => allCampusLabel(group.name).toLowerCase())
    .filter(Boolean);
  const campusPrefix = (campusOnly?.name || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const campusNames: string[] = [];
  for (const name of names) {
    const group = byName.get(name);
    if (!group || group.scope === 'global') continue;
    if (campusOnly && group.scope !== campusOnly.id) continue;
    if (!campusOnly && group.coreGroupId && globalIds.has(String(group.coreGroupId))) continue;
    const lower = name.toLowerCase();
    if (!campusOnly && parentLabels.some((label) => lower === label || lower.endsWith(` ${label}`))) continue;
    const short = campusPrefix
      ? name.replace(new RegExp(`^${campusPrefix}\\s+`, 'i'), '').trim()
      : name;
    campusNames.push(short || name);
  }

  const allCampus = campusOnly
    ? []
    : Array.from(new Set(globalHeld.map((group) => allCampusLabel(group.name) || group.name))).sort((a, b) => a.localeCompare(b));

  return { allCampus, campusNames: Array.from(new Set(campusNames)).sort((a, b) => a.localeCompare(b)) };
}

function isLinkedPlaceholderEmail(email?: string) {
  return !!email && (email.startsWith('linked_') || email.endsWith('@family.internal'));
}

function getMemberDisplayName(member: Pick<ChurchMember, 'firstName' | 'middleName' | 'lastName' | 'name'>) {
  const fromParts = [member.firstName, member.middleName, member.lastName].filter(Boolean).join(' ').trim();
  if (fromParts) return fromParts;
  if (member.name && !String(member.name).startsWith('linked_')) return member.name;
  return 'Unknown member';
}

export default function RequestsPage() {
  const { members, getPendingRequests, approveMember, rejectMember, getMember } = useAuth();
  const { campuses, groupScopes, currentUser } = useAdminData();

  const isCampusLeader = currentUser.role === 'campus_leader';
  const pendingRequests = isCampusLeader
    ? getPendingRequests(currentUser.campusId)
    : getPendingRequests();

  const scopedMembers = members.filter(m =>
    !isCampusLeader || m.campusId === currentUser.campusId
  );
  const approvedMembers = scopedMembers.filter(m => m.status === 'approved');
  const rejectedMembers = scopedMembers.filter(m => m.status === 'rejected');

  // Approve dialog
  const [approveDialog, setApproveDialog] = useState<ChurchMember | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [access, setAccess] = useState<'member' | 'fasl' | 'core'>('member');
  const [rejectTarget, setRejectTarget] = useState<ChurchMember | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [search, setSearch] = useState('');

  const openApproveDialog = (member: ChurchMember) => {
    setApproveDialog(member);
    setSelectedGroups([]);
    setAccess('member');
  };

  const canAssignCore = currentUser.role === 'admin' || currentUser.role === 'super_admin' || currentUser.role === 'it_team';
  const canAssignAccess = canAssignCore || currentUser.role === 'campus_leader';
  const accessChoices: { value: 'member' | 'fasl' | 'core'; label: string }[] = [
    { value: 'member', label: 'Member' },
    { value: 'fasl', label: 'FASL Leader' },
  ];
  if (canAssignCore) accessChoices.push({ value: 'core', label: 'Core Leader' });

  const handleApprove = () => {
    if (!approveDialog) return;
    const homeCampusId = approveDialog.campusId === 'global' ? approveDialog.homeCampusId : approveDialog.campusId;
    const accessUpdate = !canAssignAccess
      ? undefined
      : access === 'core'
        ? { role: 'group_leader', campusId: 'global', homeCampusId }
        : access === 'fasl'
          ? { role: 'group_leader' }
          : { role: 'member' };
    approveMember(approveDialog.id, selectedGroups, accessUpdate);
    setApproveDialog(null);
    setSelectedGroups([]);
    setAccess('member');
  };

  const handleReject = async (payload: { rejectionReason: string; rejectionNote?: string }) => {
    if (!rejectTarget) return;
    setRejecting(true);
    const res = await rejectMember(rejectTarget.id, payload);
    setRejecting(false);
    if (res.success) {
      toast.success('Registration rejected');
      setRejectTarget(null);
    } else {
      toast.error(res.error || 'Failed to reject');
    }
  };

  const toggleGroup = (group: string) => {
    setSelectedGroups(prev =>
      prev.includes(group)
        ? prev.filter(g => g !== group)
        : [...prev, group]
    );
  };

  const formatDate = (d?: string) => {
    if (!d) return '—';
    return formatDDMMYYYY(d) || '—';
  };

  const getLinkedParent = (member: ChurchMember) => {
    if (member.parentAccountId) {
      const parent = getMember(member.parentAccountId) || members.find(m => m.id === member.parentAccountId);
      if (parent) return parent;
    }
    if (member.familyMemberId) {
      return getMember(member.familyMemberId) || members.find(m => m.id === member.familyMemberId) || null;
    }
    return null;
  };

  const isFamilyProfile = (member: ChurchMember) =>
    !!member.isLinkedProfile || isLinkedPlaceholderEmail(member.email) || !!member.parentAccountId;

  const matchesSearch = (member: ChurchMember) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const haystack = [
      getMemberDisplayName(member),
      member.email,
      member.phone,
      member.whatsapp,
      campuses.find(c => c.id === member.campusId)?.name,
    ].join(' ').toLowerCase();
    return haystack.includes(q);
  };

  const listMembers =
    statusFilter === 'pending' ? pendingRequests :
    statusFilter === 'approved' ? approvedMembers :
    rejectedMembers;
  const visibleMembers = listMembers.filter(matchesSearch);

  const emptyCopy = {
    pending: { title: 'No pending requests', search: 'No pending members match your search' },
    approved: { title: 'No approved members', search: 'No approved members match your search' },
    rejected: { title: 'No rejected members', search: 'No rejected members match your search' },
  }[statusFilter];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Registration Requests</h1>
        <p className="text-muted-foreground mt-1 text-sm sm:text-base">
          Review and approve new member registrations
          {isCampusLeader && (
            <span className="text-amber-500"> · Showing requests for {campuses.find(c => c.id === currentUser.campusId)?.name}</span>
          )}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {([
          { id: 'pending' as const, count: pendingRequests.length, label: 'Pending', icon: Clock, iconWrap: 'bg-amber-500/10', iconClass: 'text-amber-500', active: 'ring-2 ring-amber-400/70 border-amber-200' },
          { id: 'approved' as const, count: approvedMembers.length, label: 'Approved', icon: CheckCircle, iconWrap: 'bg-emerald-500/10', iconClass: 'text-emerald-500', active: 'ring-2 ring-emerald-400/70 border-emerald-200' },
          { id: 'rejected' as const, count: rejectedMembers.length, label: 'Rejected', icon: XCircle, iconWrap: 'bg-rose-500/10', iconClass: 'text-rose-500', active: 'ring-2 ring-rose-400/70 border-rose-200' },
        ]).map((stat) => {
          const Icon = stat.icon;
          const selected = statusFilter === stat.id;
          return (
            <Card
              key={stat.id}
              role="button"
              tabIndex={0}
              onClick={() => setStatusFilter(stat.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setStatusFilter(stat.id);
                }
              }}
              className={`border-border cursor-pointer transition-all ${selected ? stat.active : 'hover:shadow-md'}`}
            >
              <CardContent className="p-3 sm:p-4 flex items-center gap-2 sm:gap-3">
                <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg ${stat.iconWrap} flex items-center justify-center shrink-0`}>
                  <Icon className={`w-4 h-4 ${stat.iconClass}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-lg sm:text-xl font-bold leading-none">{stat.count}</p>
                  <p className="text-[10px] text-muted-foreground mt-1">{stat.label}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${statusFilter} members...`}
          className="pl-10 h-11 rounded-xl bg-white/80"
        />
      </div>

      {/* Member lists */}
      {visibleMembers.length === 0 ? (
        <div className="text-center py-16">
          <UserPlus className="w-12 h-12 mx-auto text-muted-foreground/50 mb-3" />
          <p className="text-muted-foreground">{search.trim() ? emptyCopy.search : emptyCopy.title}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleMembers.map(member => {
            const displayName = getMemberDisplayName(member);
            const linkedParent = getLinkedParent(member);
            const showRealEmail = member.email && !isLinkedPlaceholderEmail(member.email);
            const status = member.status || statusFilter;
            const rejectionLabel = getRejectionReasonLabel(member.rejectionReason);

            return (
              <Card key={member.id} className="border-border hover:shadow-md transition-shadow overflow-hidden">
                <CardContent className="p-4 sm:p-5">
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center shrink-0">
                        <User className="w-5 h-5 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-base leading-tight truncate">
                            {displayName}
                          </h3>
                          {status === 'approved' ? (
                            <Badge variant="outline" className="text-[10px] shrink-0 text-emerald-600 border-emerald-200 bg-emerald-50">
                              <CheckCircle className="w-2.5 h-2.5 mr-1" /> Approved
                            </Badge>
                          ) : status === 'rejected' ? (
                            <Badge variant="outline" className="text-[10px] shrink-0 text-rose-600 border-rose-200 bg-rose-50">
                              <XCircle className="w-2.5 h-2.5 mr-1" /> Rejected
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] shrink-0">
                              <Clock className="w-2.5 h-2.5 mr-1" /> Pending
                            </Badge>
                          )}
                        </div>

                        {showRealEmail ? (
                          <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5 min-w-0">
                            <Mail className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{member.email}</span>
                          </p>
                        ) : isFamilyProfile(member) ? (
                          <p className="text-xs text-emerald-600 mt-1 flex items-center gap-1.5 min-w-0">
                            <Link2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {linkedParent
                                ? `Family linked to ${getMemberDisplayName(linkedParent)}`
                                : 'Family linked profile'}
                            </span>
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      {member.phone && (
                        <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{member.phone}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{formatDate(member.birthday)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                        <Building2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{campuses.find(c => c.id === member.campusId)?.name || '—'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                        <User className="w-3.5 h-3.5 shrink-0" />
                        <span>{member.gender === 'male' ? 'Male' : member.gender === 'female' ? 'Female' : '—'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground min-w-0">
                        <Heart className="w-3.5 h-3.5 shrink-0" />
                        <span>{member.maritalStatus === 'married' ? 'Married' : member.maritalStatus === 'single' ? 'Single' : '—'}</span>
                      </div>
                    </div>

                    {status === 'approved' && member.groups?.length > 0 && (() => {
                      const ownCampus = campuses.find((campus) => campus.id === currentUser.campusId);
                      const summary = summarizedMemberGroups(
                        member.groups,
                        groupScopes,
                        isCampusLeader && ownCampus ? { id: ownCampus.id, name: ownCampus.name } : undefined,
                      );
                      if (summary.allCampus.length === 0 && summary.campusNames.length === 0) return null;
                      return (
                        <div className="space-y-2">
                          {summary.allCampus.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8B2323]">All Campus</p>
                              <div className="flex flex-wrap gap-1">
                                {summary.allCampus.map((group) => (
                                  <Badge key={group} variant="secondary" className="text-[10px] font-medium">
                                    {group}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          )}
                          {summary.campusNames.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {summary.campusNames.map((group) => (
                                <Badge key={group} variant="outline" className="text-[10px] font-medium">
                                  {group}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {status === 'rejected' && (rejectionLabel || member.rejectionNote) && (
                      <div className="rounded-lg bg-rose-50 border border-rose-100 px-3 py-2">
                        {rejectionLabel && (
                          <p className="text-xs font-medium text-rose-700">Reason: {rejectionLabel}</p>
                        )}
                        {member.rejectionNote && (
                          <p className="text-xs text-rose-600/80 mt-0.5">{member.rejectionNote}</p>
                        )}
                      </div>
                    )}

                    <p className="text-[10px] text-muted-foreground">
                      {status === 'rejected' && member.rejectedAt
                        ? `Rejected ${formatDate(member.rejectedAt)}`
                        : `Submitted ${formatDate(member.createdAt)}`}
                    </p>

                    {status === 'pending' && (
                      <div className="flex gap-2 w-full sm:w-auto sm:self-end">
                        <Button
                          size="sm"
                          className="flex-1 sm:flex-none gap-1"
                          onClick={() => openApproveDialog(member)}
                        >
                          <CheckCircle className="w-3.5 h-3.5" /> Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          className="flex-1 sm:flex-none gap-1"
                          onClick={() => setRejectTarget(member)}
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Approve Dialog — assign groups */}
      <Dialog open={approveDialog !== null} onOpenChange={() => setApproveDialog(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Approve & Assign Groups</DialogTitle>
          </DialogHeader>
          {approveDialog && (
            <div className="space-y-4 py-2">
              <div className="bg-muted/30 rounded-lg p-3 space-y-1">
                <p className="text-sm font-medium">
                  {getMemberDisplayName(approveDialog)}
                </p>
                {approveDialog.email && !isLinkedPlaceholderEmail(approveDialog.email) && (
                  <p className="text-xs text-muted-foreground truncate">{approveDialog.email}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {campuses.find(c => c.id === approveDialog.campusId)?.name}
                </p>
                {/* Family link info in approve dialog */}
                {(() => {
                  const linkedParent = getLinkedParent(approveDialog);
                  if (!isFamilyProfile(approveDialog) && !approveDialog.familyMemberId) return null;
                  return (
                    <div className="flex items-center gap-2 mt-2 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                      <Link2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-emerald-600">Family linked to:</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {linkedParent
                            ? getMemberDisplayName(linkedParent)
                            : 'Family linked profile'}
                        </p>
                      </div>
                    </div>
                  );
                })()}
              </div>
              {canAssignAccess && (
                <div className="space-y-2">
                  <Label>Access</Label>
                  <div className={`grid gap-1.5 ${canAssignCore ? 'grid-cols-1 min-[420px]:grid-cols-3' : 'grid-cols-1 min-[420px]:grid-cols-2'}`}>
                    {accessChoices.map((choice) => (
                      <button
                        key={choice.value}
                        type="button"
                        onClick={() => setAccess(choice.value)}
                        className={`rounded-lg border px-2 py-2 text-xs font-semibold ${access === choice.value ? 'border-[#8B2323] bg-[#FBE8E8] text-[#8B2323]' : 'border-[#E5D5C5] bg-white text-[#1A202C]'}`}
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
                  groups={isCampusLeader ? groupScopes.filter((group) => group.scope === currentUser.campusId) : groupScopes}
                  campuses={campuses}
                  memberCampusId={approveDialog.campusId}
                  selected={selectedGroups}
                  onToggle={toggleGroup}
                  globalTitle="Groups"
                  globalHint="Shared by every campus"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveDialog(null)}>Cancel</Button>
            <Button onClick={handleApprove} disabled={selectedGroups.length === 0} className="gap-1">
              <CheckCircle className="w-4 h-4" /> Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <RejectMemberDialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        memberName={rejectTarget ? getMemberDisplayName(rejectTarget) : undefined}
        loading={rejecting}
        onConfirm={handleReject}
      />
    </div>
  );
}
