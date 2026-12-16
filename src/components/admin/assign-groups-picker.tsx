'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';

type CampusLike = { id?: string; _id?: string; name?: string };
type GroupLike = { id?: string; name: string; scope?: string; coreGroupId?: string | null };

function globalIdsOf(groups: GroupLike[]) {
  return new Set(
    groups
      .filter((group) => group.scope === 'global' && group.id)
      .map((group) => String(group.id))
  );
}

function linkedCampusCopies(group: GroupLike, groups: GroupLike[]) {
  if (group.scope !== 'global' || !group.id) return [];
  const id = String(group.id);
  return groups.filter((candidate) => candidate.scope !== 'global' && candidate.coreGroupId && String(candidate.coreGroupId) === id);
}

function groupsWithoutCampusCopies(groups: GroupLike[]) {
  const globalIds = globalIdsOf(groups);
  return groups.filter((group) => {
    if (group.scope === 'global' || !group.coreGroupId) return true;
    return !globalIds.has(String(group.coreGroupId));
  });
}

function shortGroupName(name: string, prefix: string) {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const stripped = name
    .replace(new RegExp(`^${escaped}\\s+`, 'i'), '')
    .replace(/^All Campus\s+/i, '')
    .trim();
  return stripped || name;
}

function matchesCampus(scope: string, memberCampusId: string, campuses: CampusLike[]) {
  if (!scope || scope === 'global') return false;
  const cleanScope = String(scope).toLowerCase().trim();
  const target = String(memberCampusId || '').toLowerCase().trim();
  if (cleanScope && cleanScope === target) return true;
  const userCampus = campuses.find((campus) =>
    campus.id === memberCampusId ||
    campus._id === memberCampusId ||
    campus.name?.toLowerCase().trim() === target
  );
  if (!userCampus) return false;
  if (userCampus.id && cleanScope === String(userCampus.id).toLowerCase().trim()) return true;
  if (userCampus._id && cleanScope === String(userCampus._id).toLowerCase().trim()) return true;
  if (userCampus.name && cleanScope === userCampus.name.toLowerCase().trim()) return true;
  const normUser = userCampus.name?.toLowerCase().replace(/grace|campus/g, '').trim() || '';
  const matched = campuses.find((campus) => campus.id === scope || campus._id === scope);
  const normScope = (matched?.name || scope).toLowerCase().replace(/grace|campus/g, '').trim();
  return Boolean(normUser && normScope && (normUser === normScope || normUser.includes(normScope) || normScope.includes(normUser)));
}

export function AssignGroupsPicker({
  groups,
  campuses,
  memberCampusId,
  selected,
  onToggle,
  separateCampuses = false,
  globalTitle = 'All Campus',
  globalHint = 'Core groups shared by every campus',
}: {
  groups: GroupLike[];
  campuses: CampusLike[];
  memberCampusId?: string;
  selected: string[];
  onToggle: (name: string) => void;
  /** One dropdown per campus, with All Campus kept separate. */
  separateCampuses?: boolean;
  globalTitle?: string;
  globalHint?: string;
}) {
  const memberCampus = campuses.find((campus) =>
    campus.id === memberCampusId ||
    campus._id === memberCampusId ||
    campus.name?.toLowerCase().trim() === String(memberCampusId || '').toLowerCase().trim()
  );
  const campusTitle = memberCampus?.name || 'This campus';
  const visibleGroups = groupsWithoutCampusCopies(groups);
  const globalGroups = visibleGroups.filter((group) => group.scope === 'global');
  const campusGroups = visibleGroups.filter((group) => matchesCampus(String(group.scope || ''), String(memberCampusId || ''), campuses));
  const otherGroups = visibleGroups.filter((group) => group.scope !== 'global' && !matchesCampus(String(group.scope || ''), String(memberCampusId || ''), campuses));

  const scopeTitle = (scope: string) => {
    if (scope === 'global') return 'All Campus';
    return campuses.find((campus) => campus.id === scope || campus._id === scope)?.name || scope;
  };
  const sections = separateCampuses
    ? (() => {
        const byScope = new Map<string, GroupLike[]>();
        for (const group of visibleGroups) {
          const scope = group.scope || 'global';
          const list = byScope.get(scope) || [];
          list.push(group);
          byScope.set(scope, list);
        }
        const order: string[] = [];
        const memberScopes = new Set(
          [...byScope.keys()].filter((scope) => scope !== 'global' && matchesCampus(scope, String(memberCampusId || ''), campuses))
        );
        for (const scope of memberScopes) order.push(scope);
        if (byScope.has('global')) order.push('global');
        for (const campus of campuses) {
          const id = campus.id || campus._id || '';
          if (id && byScope.has(id) && !order.includes(id)) order.push(id);
        }
        for (const scope of byScope.keys()) {
          if (!order.includes(scope)) order.push(scope);
        }
        return order.map((scope) => {
          const title = scope === 'global' ? globalTitle : scopeTitle(scope);
          const sectionGroups = [...(byScope.get(scope) || [])].sort((a, b) =>
            shortGroupName(a.name, title).localeCompare(shortGroupName(b.name, title))
          );
          return {
            id: scope,
            title,
            hint: scope === 'global' ? globalHint : 'Groups at this campus',
            prefix: title,
            groups: sectionGroups,
            startOpen: memberCampusId === 'global'
              ? scope === 'global'
              : memberScopes.has(scope) || (scope === 'global' && memberScopes.size === 0),
          };
        });
      })()
    : [
        campusGroups.length > 0
          ? { id: 'campus', title: campusTitle, hint: 'Groups at this campus', prefix: campusTitle, groups: campusGroups, startOpen: true }
          : null,
        globalGroups.length > 0
          ? { id: 'global', title: globalTitle, hint: globalHint, prefix: 'All Campus', groups: globalGroups, startOpen: campusGroups.length === 0 }
          : null,
        campusGroups.length === 0 && otherGroups.length > 0
          ? { id: 'other', title: 'Other groups', hint: 'Groups that are not on this campus', prefix: '', groups: otherGroups, startOpen: false }
          : null,
      ].filter(Boolean) as { id: string; title: string; hint: string; prefix: string; groups: GroupLike[]; startOpen: boolean }[];

  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(sections.map((section) => [section.id, section.startOpen]))
  );

  const groupIsChosen = (group: GroupLike) => {
    if (selected.includes(group.name)) return true;
    return linkedCampusCopies(group, groups).some((copy) => selected.includes(copy.name));
  };

  const toggleGroup = (group: GroupLike) => {
    const names = [group.name, ...linkedCampusCopies(group, groups).map((copy) => copy.name)];
    const chosen = names.some((name) => selected.includes(name));
    for (const name of names) {
      const isOn = selected.includes(name);
      if (chosen ? isOn : !isOn) onToggle(name);
    }
  };

  if (sections.length === 0) {
    return <p className="text-xs text-muted-foreground italic">No groups available. Create a group in Settings first.</p>;
  }

  return (
    <div className="space-y-2">
      {sections.map((section) => {
        const isOpen = open[section.id] ?? section.startOpen;
        const chosen = section.groups.filter((group) => groupIsChosen(group)).length;
        return (
          <section key={section.id} className="rounded-xl border border-border bg-[#FAF7F2]">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 p-3 text-left"
              aria-expanded={isOpen}
              onClick={() => setOpen((current) => ({ ...current, [section.id]: !isOpen }))}
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#1A202C]">{section.title}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {chosen > 0 ? `${chosen} selected` : section.hint}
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
                  <label
                    key={`${group.scope}-${group.name}`}
                    className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg bg-white px-2 py-2 text-sm hover:bg-[#F3EAE1]"
                  >
                    <Checkbox
                      checked={groupIsChosen(group)}
                      onCheckedChange={() => toggleGroup(group)}
                    />
                    <span className="truncate">{shortGroupName(group.name, section.prefix)}</span>
                  </label>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
