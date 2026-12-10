import { useState, useCallback } from 'react';
import { Campus, Group } from '@/lib/types';
import { mapId } from '@/lib/hooks/utils';

export function useCampuses() {
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [groupScopes, setGroupScopes] = useState<Group[]>([]);

  const campusPayload = (c: Partial<Campus>) => ({
    name: c.name,
    pastor: c.pastor,
    address: c.address,
    city: c.city,
    zipCode: c.zipCode,
    phone: c.phone,
    email: c.email,
    serviceTimes: c.serviceTimes,
    latitude: Number.isFinite(c.latitude as number) ? c.latitude : undefined,
    longitude: Number.isFinite(c.longitude as number) ? c.longitude : undefined,
    prayerBroadcastLevel: c.prayerBroadcastLevel || 'all_campuses',
  });

  const addCampus = useCallback(async (c: Omit<Campus, 'id'>) => {
    const res = await fetch('/api/admin/campuses', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(campusPayload(c)),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { success: false as const, error: data.error || 'Failed to create campus' };
    }
    const created = await res.json();
    setCampuses(prev => [...prev, mapId(created)]);
    return { success: true as const };
  }, []);

  const updateCampus = useCallback(async (id: string, c: Partial<Campus>) => {
    const res = await fetch(`/api/admin/campuses/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(campusPayload(c)),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { success: false as const, error: data.error || 'Failed to update campus' };
    }
    const updated = await res.json();
    setCampuses(prev => prev.map(campus =>
      campus.id === id || campus._id === id ? mapId(updated) : campus
    ));
    return { success: true as const };
  }, []);

  const deleteCampus = useCallback(async (id: string) => {
    const res = await fetch(`/api/admin/campuses/${id}`, { method: 'DELETE' });
    if (res.ok) setCampuses(prev => prev.filter(c => c.id !== id));
  }, []);

  const addGroup = useCallback(async (
    name: string,
    scope: string = 'global',
    leaderId?: string,
    coreGroupId?: string,
    replicateOnCampuses = false
  ) => {
    const res = await fetch('/api/admin/groups', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        scope,
        leaderId: leaderId || undefined,
        coreGroupId: coreGroupId || undefined,
        replicateOnCampuses: replicateOnCampuses || undefined,
      }),
    });
    if (res.ok) {
      const created = await res.json();
      const mapped = mapId(created);
      const campusGroups = Array.isArray(created.campusGroups) ? created.campusGroups : [];
      setGroupScopes(prev => {
        const known = new Set(prev.map((group) => String((group as { id?: string }).id || '')));
        const additions = [mapped, ...campusGroups]
          .filter((group) => group?.name && !known.has(String(group.id || group._id || '')))
          .map((group) => ({
            name: group.name,
            scope: group.scope,
            id: String(group.id || group._id || ''),
            coreGroupId: group.coreGroupId ? String(group.coreGroupId) : null,
          }));
        return [...prev, ...additions];
      });
      setGroups(prev => Array.from(new Set([...prev, mapped.name, ...campusGroups.map((group: { name: string }) => group.name)])));
      return {
        success: true as const,
        group: mapped,
        leader: created.leader || null,
        campusGroups,
        campusGroupErrors: Array.isArray(created.campusGroupErrors) ? created.campusGroupErrors : [],
      };
    }
    const data = await res.json().catch(() => ({}));
    return { success: false as const, error: data.error || 'Failed to create group' };
  }, []);

  const deleteGroup = useCallback(async (name: string, scope: string, id?: string, deleteLinked = false) => {
    const group =
      (id && groupScopes.find((g) => (g as any).id === id)) ||
      groupScopes.find((g) => g.name === name && g.scope === scope) ||
      groupScopes.find((g) => g.name === name);

    const groupId = id || (group as any)?.id;
    if (!groupId) {
      return { success: false as const, error: 'Group not found' };
    }

    const res = await fetch(`/api/admin/groups/${groupId}${deleteLinked ? '?deleteLinked=1' : ''}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false as const, error: data.error || 'Failed to delete group' };
    }

    const deleted = Array.isArray(data.deleted) && data.deleted.length
      ? data.deleted as { id: string; name: string }[]
      : [{ id: groupId, name: group?.name || name }];
    const deletedIds = new Set(deleted.map((item) => String(item.id)));
    const nextScopes = groupScopes
      .filter((item) => !deletedIds.has(String((item as { id?: string }).id || '')))
      .map((item) => (
        item.coreGroupId && deletedIds.has(String(item.coreGroupId))
          ? { ...item, coreGroupId: null }
          : item
      ));
    setGroupScopes(nextScopes);
    setGroups(Array.from(new Set(nextScopes.map((item) => item.name))));
    return { success: true as const, deletedCount: deleted.length };
  }, [groupScopes]);

  return {
    campuses,
    setCampuses,
    groups,
    setGroups,
    groupScopes,
    setGroupScopes,
    addCampus,
    updateCampus,
    deleteCampus,
    addGroup,
    deleteGroup,
  };
}
