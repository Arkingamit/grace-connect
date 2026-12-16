'use client';

import { useId, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Download, FileText, Megaphone } from 'lucide-react';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { CompactStackedList, mapUsersToStackedMembers } from '@/components/ui/stacked-list';
import { saveJsPdf } from '@/lib/save-image';
import { audienceCampusId } from '@/lib/audience-campus';
import {
  getAllowedCampuses,
  getAllowedGroups,
  getGroupsForCampus,
  hasGlobalScope,
  isCoreTeamLeader,
  isFasLeader,
  useAdminData,
} from '@/lib/admin-data-context';

export type AudienceStep = 'campus' | 'groups' | 'review';

export function initialAudienceStep(campusLocked: boolean): AudienceStep {
  return campusLocked ? 'groups' : 'campus';
}

export function audienceStepBack(step: AudienceStep, campusLocked: boolean): AudienceStep | 'leave' {
  if (step === 'review') return 'groups';
  if (step === 'groups' && !campusLocked) return 'campus';
  return 'leave';
}

export function audienceStepNext(step: AudienceStep): AudienceStep | 'done' {
  if (step === 'campus') return 'groups';
  if (step === 'groups') return 'review';
  return 'done';
}

export function audienceNextDisabled(
  step: AudienceStep,
  targetCampuses: string[],
  targetGroups: string[],
  blockOnReview = false,
) {
  if (step === 'campus') return targetCampuses.length === 0;
  if (step === 'groups') return targetGroups.length === 0;
  return blockOnReview;
}

function joinAudienceNames(names: string[]) {
  if (names.length <= 1) return names[0] || '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function AudienceStepFooter({
  onBack,
  onNext,
  nextDisabled,
  onSave,
  saveLabel,
  saveDisabled,
}: {
  onBack: () => void;
  onNext: () => void;
  nextDisabled?: boolean;
  onSave: () => void;
  saveLabel: string;
  saveDisabled?: boolean;
}) {
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="grid w-full grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full rounded-xl border-[#E5D5C5] bg-white text-[#3A2D27] hover:bg-[#F3EAE1] focus-visible:ring-0 focus-visible:ring-offset-0"
          onClick={(event) => {
            (event.currentTarget as HTMLButtonElement).blur();
            onBack();
          }}
        >
          <ChevronLeft className="mr-1 h-4 w-4 shrink-0" />
          Back
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={nextDisabled}
          className="h-11 w-full rounded-xl border-[#8B2323] bg-white text-[#8B2323] hover:bg-[#FBE8E8] focus-visible:ring-0 focus-visible:ring-offset-0"
          onClick={(event) => {
            (event.currentTarget as HTMLButtonElement).blur();
            onNext();
          }}
        >
          Next
          <ChevronRight className="ml-1 h-4 w-4 shrink-0" />
        </Button>
      </div>
      <Button
        type="button"
        disabled={saveDisabled}
        className="h-11 w-full rounded-xl bg-[#8B2323] hover:bg-[#721515] focus-visible:ring-0 focus-visible:ring-offset-0"
        onClick={(event) => {
          (event.currentTarget as HTMLButtonElement).blur();
          onSave();
        }}
      >
        {saveLabel}
      </Button>
    </div>
  );
}

export function AudienceTargeting({
  scope,
  step,
  targetCampuses,
  targetGroups,
  onChange,
  exportPrefix,
}: {
  scope: string;
  step: AudienceStep;
  targetCampuses: string[];
  targetGroups: string[];
  onChange: (next: { targetCampuses: string[]; targetGroups: string[] }) => void;
  exportPrefix: string;
}) {
  const radioName = useId();
  const { currentUser, campuses, groups, groupScopes, users } = useAdminData();
  const [showBroadcastList, setShowBroadcastList] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const isCampusLeader = currentUser.role === 'campus_leader';
  const isGroupLeader = currentUser.role === 'group_leader';
  const isCore = isCoreTeamLeader(currentUser.role, currentUser.campusId);
  const isFas = isFasLeader(currentUser.role, currentUser.campusId);
  const campusLocked = isCampusLeader || isFas;
  const canAllCampusesScope = hasGlobalScope(currentUser, scope);
  const campusMode = targetCampuses.includes('all') ? 'all' : 'specific';
  const groupMode = isFas
    ? 'specific'
    : (targetGroups.includes('all') || (isGroupLeader && targetGroups.length === currentUser.groups.length && currentUser.groups.length > 0) ? 'all' : 'specific');

  const setCampusMode = (mode: 'all' | 'specific') => {
    if (campusLocked) return;
    onChange({ targetCampuses: mode === 'specific' ? [] : ['all'], targetGroups });
  };

  const toggleCampus = (id: string) => {
    if (campusLocked) return;
    const has = targetCampuses.includes(id);
    const next = has
      ? targetCampuses.filter((campus) => campus !== id)
      : [...targetCampuses.filter((campus) => campus !== 'all'), id];
    onChange({ targetCampuses: next, targetGroups });
  };

  const setGroupMode = (mode: 'all' | 'specific') => {
    if (isFas) return;
    let nextTarget = ['all'];
    if (isGroupLeader) nextTarget = mode === 'specific' ? [] : currentUser.groups;
    else if (mode === 'specific') nextTarget = [];
    onChange({ targetCampuses, targetGroups: nextTarget });
  };

  const toggleGroup = (group: string) => {
    const has = targetGroups.includes(group);
    const next = has
      ? targetGroups.filter((item) => item !== group)
      : [...targetGroups.filter((item) => item !== 'all'), group];
    onChange({ targetCampuses, targetGroups: next });
  };

  const campusName = (id: string) => campuses.find((campus) => campus.id === id)?.name || id;
  const campusAudienceLine = campusMode === 'all'
    ? 'All campuses'
    : joinAudienceNames(targetCampuses.filter((id) => id !== 'all').map(campusName));
  const everyoneCampusNames = campusLocked
    ? [campuses.find((campus) => campus.id === currentUser.campusId)?.name || 'this campus']
    : campusMode === 'all'
      ? []
      : targetCampuses.filter((id) => id !== 'all').map(campusName);
  const everyoneLabel = everyoneCampusNames.length === 0
    ? 'Everyone in all campuses'
    : everyoneCampusNames.length === 1
      ? `Everyone in ${everyoneCampusNames[0]}`
      : `Everyone in ${joinAudienceNames(everyoneCampusNames)}`;
  const groupAudienceLine = groupMode === 'all' && !isFas
    ? everyoneLabel
    : joinAudienceNames(targetGroups.filter((group) => group !== 'all'));

  const broadcastUsers = users.filter((user) => {
    const campusMatch = targetCampuses.includes('all') || targetCampuses.includes(audienceCampusId(user));
    if (!campusMatch) return false;
    return targetGroups.includes('all') || targetGroups.some((group) => user.groups.includes(group));
  });

  const exportRows = broadcastUsers.map((user) => ({
    Name: user.name,
    Email: user.email,
    Role: user.role,
    Campus: campuses.find((campus) => campus.id === user.campusId)?.name || 'Unknown',
    Groups: user.groups.join(', ') || 'None',
  }));

  const exportExcel = () => {
    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Members');
    XLSX.writeFile(workbook, `${exportPrefix}-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success('Excel exported successfully');
  };

  const exportPdf = () => {
    const doc = new jsPDF();
    doc.text('Broadcast Member List', 14, 15);
    autoTable(doc, {
      startY: 28,
      head: [['Name', 'Email', 'Role', 'Campus', 'Groups']],
      body: exportRows.map((row) => [row.Name, row.Email, row.Role, row.Campus, row.Groups]),
    });
    void saveJsPdf(doc, `${exportPrefix}-${new Date().toISOString().slice(0, 10)}.pdf`);
    toast.success('PDF exported successfully');
  };

  const selectedCampusIds = campusMode === 'all' ? ['global'] : targetCampuses;
  const visibleGroups = campusMode === 'all'
    ? groups
    : [...new Set(selectedCampusIds.flatMap((campusId) => getGroupsForCampus(groupScopes, campusId)))];
  const allowedGroups = getAllowedGroups(currentUser, groupScopes, scope).filter((group) => visibleGroups.includes(group));
  const allowedGroupNames = new Set(allowedGroups);
  const groupsByScope = new Map<string, string[]>();
  for (const group of groupScopes) {
    if (!allowedGroupNames.has(group.name)) continue;
    const scopeId = group.scope || 'global';
    const list = groupsByScope.get(scopeId) || [];
    list.push(group.name);
    groupsByScope.set(scopeId, list);
  }
  const placed = new Set([...groupsByScope.values()].flat());
  const unscoped = allowedGroups.filter((name) => !placed.has(name));
  if (unscoped.length > 0) groupsByScope.set('unscoped', unscoped);
  const groupSections: { id: string; title: string; groups: string[] }[] = [];
  const allCampusGroups = groupsByScope.get('global');
  if (allCampusGroups?.length) {
    groupSections.push({ id: 'global', title: 'All Campus', groups: [...allCampusGroups].sort((a, b) => a.localeCompare(b)) });
  }
  for (const campus of campuses) {
    const campusGroups = groupsByScope.get(campus.id);
    if (!campusGroups?.length) continue;
    groupSections.push({ id: campus.id, title: campus.name, groups: [...campusGroups].sort((a, b) => a.localeCompare(b)) });
    groupsByScope.delete(campus.id);
  }
  groupsByScope.delete('global');
  for (const [scopeId, scopeGroups] of groupsByScope) {
    if (scopeId === 'unscoped') continue;
    if (!scopeGroups.length) continue;
    groupSections.push({
      id: scopeId,
      title: campuses.find((campus) => campus.id === scopeId)?.name || scopeId,
      groups: [...scopeGroups].sort((a, b) => a.localeCompare(b)),
    });
  }
  if (groupsByScope.get('unscoped')?.length) {
    groupSections.push({ id: 'unscoped', title: 'Other groups', groups: [...groupsByScope.get('unscoped')!].sort((a, b) => a.localeCompare(b)) });
  }

  return (
    <div className="rounded-2xl border border-[#E5D5C5] bg-white p-4 space-y-4 shadow-sm">
      <h4 className="text-sm font-bold flex items-center gap-2 text-[#1A202C]">
        <Megaphone className="w-4 h-4 text-[#8B2323]" /> Audience Targeting
      </h4>
      <p className="text-xs text-muted-foreground">
        {step === 'campus' ? 'Choose campuses' : step === 'groups' ? 'Choose groups' : 'Review your audience'}
      </p>
      {step === 'campus' && (
        <div className="space-y-2">
          <Label className="text-sm font-semibold">Which campuses?</Label>
          {isCampusLeader && (
            <p className="text-[10px] text-amber-500">Campus Pastor: restricted to {campuses.find((campus) => campus.id === currentUser.campusId)?.name}</p>
          )}
          {isFas && (
            <p className="text-[10px] text-emerald-500">FASL Leader: restricted to {campuses.find((campus) => campus.id === currentUser.campusId)?.name}</p>
          )}
          {isCore && (
            <p className="text-[10px] text-emerald-500">Core Team Leader: all campuses, your assigned teams only</p>
          )}
          {canAllCampusesScope && (
            <div className="grid gap-2">
              <label className="flex items-center gap-2 rounded-xl border border-border bg-card p-3 text-sm cursor-pointer">
                <input type="radio" name={`${radioName}-campus`} checked={campusMode === 'all'} onChange={() => setCampusMode('all')} disabled={campusLocked} /> All campuses
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-border bg-card p-3 text-sm cursor-pointer">
                <input type="radio" name={`${radioName}-campus`} checked={campusMode === 'specific'} onChange={() => setCampusMode('specific')} disabled={campusLocked} /> Choose campuses
              </label>
            </div>
          )}
          {(campusMode !== 'all' || !canAllCampusesScope) && (
            <div className="grid grid-cols-1 gap-1.5 pl-2 mt-2">
              {getAllowedCampuses(currentUser, campuses, scope).map((campus) => (
                <label key={campus.id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox checked={targetCampuses.includes(campus.id)} onCheckedChange={() => toggleCampus(campus.id)} />
                  {campus.name}
                </label>
              ))}
            </div>
          )}
          {campusAudienceLine && (
            <p className="rounded-xl bg-[#FAF7F2] px-3 py-2 text-sm text-[#1A202C]">{campusAudienceLine}</p>
          )}
        </div>
      )}
      {step === 'groups' && (
        <div className="space-y-2">
          <Label className="text-sm font-semibold">Which groups?</Label>
          {isGroupLeader && (
            <p className="text-[10px] text-emerald-500">
              {isCore ? 'Core Team Leader: restricted to your assigned groups' : 'FASL Leader: select from your assigned groups'}
            </p>
          )}
          {!isFas && (
            <div className="grid gap-2">
              <label className="flex items-center gap-2 rounded-xl border border-border bg-card p-3 text-sm cursor-pointer">
                <input type="radio" name={`${radioName}-group`} checked={groupMode === 'all'} onChange={() => setGroupMode('all')} /> {everyoneLabel}
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-border bg-card p-3 text-sm cursor-pointer">
                <input type="radio" name={`${radioName}-group`} checked={groupMode === 'specific'} onChange={() => setGroupMode('specific')} /> Choose groups
              </label>
            </div>
          )}
          {(groupMode !== 'all' || isFas) && (
            <div className="mt-2 space-y-2">
              {groupSections.map((section) => {
                const isOpen = openSections[section.id] ?? false;
                const chosen = section.groups.filter((group) => targetGroups.includes(group)).length;
                const prefix = section.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                return (
                  <section key={section.id} className="rounded-xl border border-border bg-[#FAF7F2]">
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-3 p-3 text-left"
                      aria-expanded={isOpen}
                      onClick={() => setOpenSections((current) => ({ ...current, [section.id]: !isOpen }))}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#1A202C]">{section.title}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          {chosen > 0 ? `${chosen} selected` : `${section.groups.length} groups`}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className={`flex h-7 min-w-7 items-center justify-center rounded-full border px-2 text-sm font-semibold ${chosen > 0 ? 'border-[#8B2323] bg-[#FBE8E8] text-[#8B2323]' : 'border-[#E5D5C5] bg-white text-[#1A202C]'}`}>
                          {chosen > 0 ? chosen : section.groups.length}
                        </span>
                        <ChevronDown className={`h-4 w-4 text-[#1A202C] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      </span>
                    </button>
                    {isOpen && (
                      <div className="grid grid-cols-2 gap-1.5 px-3 pb-3">
                        {section.groups.map((group) => (
                          <label key={group} className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg bg-white px-2 py-2 text-sm">
                            <Checkbox checked={targetGroups.includes(group)} onCheckedChange={() => toggleGroup(group)} />
                            <span className="truncate">{group.replace(new RegExp(`^${prefix}\\s+`, 'i'), '') || group}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
          {groupAudienceLine && (
            <p className="rounded-xl bg-[#FAF7F2] px-3 py-2 text-sm text-[#1A202C]">{groupAudienceLine}</p>
          )}
        </div>
      )}
      {step === 'review' && (
        <div className="bg-muted/30 rounded-lg p-3">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-1">Audience Preview</p>
          <p className="text-sm text-[#1A202C]">
            {[campusAudienceLine, groupAudienceLine].filter(Boolean).join('. ')}
          </p>
          <div className="mt-2 pt-2 border-t border-border">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold mb-0">
                Broadcast List ({broadcastUsers.length} members)
              </p>
              {broadcastUsers.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={exportExcel} className="h-6 text-[10px] px-2 gap-1 text-green-600 hover:text-green-700 hover:bg-green-50">
                    <Download className="w-3 h-3" /> Excel
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={exportPdf} className="h-6 text-[10px] px-2 gap-1 text-red-600 hover:text-red-700 hover:bg-red-50">
                    <FileText className="w-3 h-3" /> PDF
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={(event) => {
                      event.preventDefault();
                      (event.currentTarget as HTMLButtonElement).blur();
                      setShowBroadcastList((open) => !open);
                    }}
                    className="h-6 text-[10px] px-2 text-[#8B2323] border-[#E5C5C5] hover:bg-[#FBE8E8] hover:text-[#8B2323] focus-visible:ring-0 focus-visible:ring-offset-0"
                  >
                    {showBroadcastList ? 'Hide Members' : 'Show Members'}
                  </Button>
                </div>
              )}
            </div>
            {showBroadcastList && broadcastUsers.length > 0 && (
              <CompactStackedList
                members={mapUsersToStackedMembers(
                  broadcastUsers.map((user) => ({
                    id: user.id,
                    name: user.name,
                    role: user.role,
                    campusId: user.campusId,
                    campusName: campuses.find((campus) => campus.id === user.campusId)?.name || 'Unknown Campus',
                  })),
                )}
              />
            )}
            {!showBroadcastList && broadcastUsers.length === 0 && (
              <p className="text-xs text-muted-foreground mt-1">No members will receive this broadcast</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
