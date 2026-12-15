"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import {
  useAdminData,
  canViewUsers,
  canManageUsers,
  canAppointRole,
  getAssignableRoles,
  getGroupsForCampus,
  getAllowedGroups,
  getAllowedCampuses,
  ROLE_LABELS,
  getRoleLabel,
  isFasLeader,
  isCoreTeamLeader,
  type UserProfile,
  type UserRole,
} from '@/lib/admin-data-context';
import { memberUnderLeaderScope } from '@/lib/leader-scope';
import { AssignGroupsPicker } from '@/components/admin/assign-groups-picker';
import { useAdminActionLoading } from '@/components/admin/admin-action-loading';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Search,
  Shield,
  User,
  Building2,
  UserPlus,
  Clock,
  FileDown,
  ChevronsUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Phone,
  Heart,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getStoredAvatar } from '@/lib/avatar-storage';
import { getMaxBirthdayDate, isFutureBirthday } from '@/lib/date-utils';
import { DateInput } from '@/components/ui/date-input';

const roleColors: Record<UserRole, string> = {
  member: 'bg-[#F3EAE1] text-[#7A6150]',
  group_leader: 'bg-[#E5D5C5] text-[#5C4535]',
  campus_leader: 'bg-[#FBE8E8] text-[#8B2323]',
  admin: 'bg-[#721515]/10 text-[#721515]',
  super_admin: 'bg-[#5C1111]/10 text-[#5C1111]',
  it_team: 'bg-[#5C1111]/10 text-[#5C1111]',
};

const PERMISSION_MODULES = [
  { id: 'members', label: 'Members', campusOnly: false },
  { id: 'prayers', label: 'Prayers', campusOnly: false },
  { id: 'broadcasts', label: 'Notes', campusOnly: false },
  { id: 'sermons', label: 'Sermons', campusOnly: false },
  { id: 'worship', label: 'Worship', campusOnly: false },
  { id: 'greetings', label: 'Greetings', campusOnly: false },
  { id: 'attendance', label: 'Attendance', campusOnly: false },
  { id: 'announcements', label: 'Announcements', campusOnly: false },
  { id: 'library', label: 'Library', campusOnly: true },
];

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function MemberAvatar({
  userId,
  name,
  size = 'md',
  avatarUrl,
}: {
  userId: string;
  name: string;
  size?: 'md' | 'lg';
  avatarUrl?: string;
}) {
  const photo = (typeof window !== 'undefined' ? getStoredAvatar(userId) : null) || avatarUrl || null;
  const sizeClass = size === 'lg' ? 'h-14 w-14 text-base' : 'h-10 w-10 text-xs';

  return (
    <Avatar className={`${sizeClass} shrink-0 border border-[#E5D5C5] shadow-sm`}>
      {photo ? <AvatarImage src={photo} alt={name} className="object-cover" /> : null}
      <AvatarFallback className="bg-[#F3EAE1] text-[#8B2323] font-bold">
        {getInitials(name) || <User className="w-4 h-4" />}
      </AvatarFallback>
    </Avatar>
  );
}

const emptyForm = {
  name: '',
  firstName: '',
  middleName: '',
  lastName: '',
  email: '',
  role: 'member' as UserRole,
  campusId: 'main',
  homeCampusId: '',
  groups: [] as string[],
  gender: 'male' as 'male' | 'female',
  birthday: '',
  maritalStatus: 'single' as 'single' | 'married',
  marriageDate: '',
  phone: '',
  whatsapp: '',
  permissions: [] as string[],
};

export default function UsersPage() {
  const { users, campuses, groupScopes, currentUser, addUser, updateUser, deleteUser } = useAdminData();
  const { withActionLoading } = useAdminActionLoading();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingUser, setViewingUser] = useState<UserProfile | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [memberFormStep, setMemberFormStep] = useState<'profile' | 'access'>('profile');
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [campusFilter, setCampusFilter] = useState<string>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');

  useEffect(() => {
    if (searchParams.get('action') === 'add' && searchParams.get('campus')) {
      const targetCampusId = searchParams.get('campus')!;
      setEditingId(null);
      setMemberFormStep('profile');
      setForm({ 
        ...emptyForm, 
        role: 'member',
        campusId: targetCampusId,
        groups: [],
      });
      setDialogOpen(true);
      // Remove query params to prevent re-opening on refresh
      router.replace('/admin/users', { scroll: false });
    }
  }, [searchParams, router]);

  if (!canViewUsers(currentUser.role)) {
    return (
      <div className="text-center py-16 text-[#3A2D27]">
        <Shield className="w-12 h-12 mx-auto text-[#8B2323]/50 mb-3" />
        <p className="text-lg font-serif font-bold">Access Restricted</p>
        <p className="text-[#7A6150] mt-1 font-medium">You need FASL Leader, Core Team Leader, or Leader access to view members.</p>
      </div>
    );
  }

  const isGroupLeader = currentUser.role === 'group_leader';
  const isCampusLeader = currentUser.role === 'campus_leader';
  const isFas = isFasLeader(currentUser.role, currentUser.campusId);
  const isCore = isCoreTeamLeader(currentUser.role, currentUser.campusId);
  const canManage = canManageUsers(currentUser.role); // create / delete / appoint roles
  const assignableRoles = getAssignableRoles(currentUser.role);

  const inLeaderScope = (u: UserProfile) =>
    memberUnderLeaderScope(
      { campusId: u.campusId, groups: u.groups },
      { role: currentUser.role, campusId: currentUser.campusId, groups: currentUser.groups }
    );

  const scopedUsers = users.filter(u => {
    if (isGroupLeader) {
      if (!currentUser.groups || currentUser.groups.length === 0) return false;
      return inLeaderScope(u);
    }
    if (isCampusLeader) {
      return u.campusId === currentUser.campusId;
    }
    return true;
  });

  const isAcceptedMember = (u: UserProfile) => {
    const status = (u as any).status;
    return status !== 'pending' && status !== 'rejected';
  };
  const acceptedUsers = scopedUsers.filter(isAcceptedMember);
  const canOpenRequestQueue = currentUser.role === 'campus_leader' || currentUser.role === 'admin' || currentUser.role === 'super_admin' || currentUser.role === 'it_team';

  const filtered = acceptedUsers.filter(u => {
    const q = (search || '').toLowerCase().trim();
    const matchesSearch = !q ||
      (u.name?.toLowerCase() || '').includes(q) ||
      (u.email?.toLowerCase() || '').includes(q);
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const matchesCampus = campusFilter === 'all' || u.campusId === campusFilter || (u.campusId === 'global' && u.homeCampusId === campusFilter);
    const matchesGroup = groupFilter === 'all' || u.groups.includes(groupFilter);
    return matchesSearch && matchesRole && matchesCampus && matchesGroup;
  });

  // People still waiting for a pastor stay in the request queue, not this list.
  const queueCount = scopedUsers.filter(u => (u as any).status === 'pending').length;

  const scopeSubtitle = isFas
    ? `FASL Leader · ${campuses.find(c => c.id === currentUser.campusId)?.name || 'Campus'} · your groups`
    : isCore
      ? 'Core Team Leader · your groups across all campuses'
      : isCampusLeader
        ? `Campus Pastor · ${campuses.find(c => c.id === currentUser.campusId)?.name || 'your campus'} only`
        : 'Manage members and assign roles';

  const openCreate = () => {
    setEditingId(null);
    setMemberFormStep('profile');
    setPermissionsOpen(false);
    setForm({ 
      ...emptyForm, 
      role: assignableRoles[0] || 'member',
      campusId: isCampusLeader || isFas ? currentUser.campusId : 'main',
      groups: isFas || isCore ? [...currentUser.groups] : [],
    });
    setDialogOpen(true);
  };

  const openEdit = (user: UserProfile) => {
    const parts = user.name.trim().split(' ');
    const fallbackFirst = parts[0] || '';
    const fallbackLast = parts.slice(1).join(' ') || '';

    setEditingId(user.id);
    setMemberFormStep('profile');
    setPermissionsOpen((user.permissions || []).length > 0);
    setForm({
      ...emptyForm,
      ...user,
      firstName: user.firstName || fallbackFirst,
      lastName: user.lastName || fallbackLast,
      name: user.name,
      email: user.email,
      role: user.role,
      campusId: user.campusId,
      groups: user.groups,
      permissions: user.permissions || [],
    });
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    const updatedForm = { ...form };
    
    // Automatically generate full name if first and last names are provided
    if (updatedForm.firstName && updatedForm.lastName) {
      updatedForm.name = `${updatedForm.firstName} ${updatedForm.middleName ? updatedForm.middleName + ' ' : ''}${updatedForm.lastName}`.trim();
    }
    
    if (!updatedForm.name || !updatedForm.email) return;

    if (updatedForm.role === 'group_leader' && (!updatedForm.groups || updatedForm.groups.length === 0)) {
      alert('Please select at least one group for this FASL / Core Team Leader.');
      return;
    }
    if (updatedForm.campusId === 'global' && !updatedForm.homeCampusId) {
      alert('Choose the campus this person belongs to. Audience targeting uses that campus.');
      return;
    }
    if (updatedForm.campusId !== 'global') {
      updatedForm.homeCampusId = '';
    }

    setDialogOpen(false);
    await withActionLoading(async () => {
      if (editingId !== null) {
        const res = await updateUser(editingId, updatedForm) as any;
        if (res && !res.success) {
          alert(res.error);
          setDialogOpen(true);
          return;
        }
      } else {
        const res = await addUser(updatedForm) as any;
        if (res && !res.success) {
          alert(res.error);
          setDialogOpen(true);
          return;
        }
      }
      setForm(emptyForm);
      setEditingId(null);
    });
  };

  const handleDelete = async (id: string) => {
    if (id === currentUser.id) return; // Can't delete yourself
    setDeleteConfirmId(null);
    await withActionLoading(async () => {
      await deleteUser(id);
    });
  };

  const toggleGroup = (group: string) => {
    if (isGroupLeader && !currentUser.groups.includes(group)) return;
    setForm(f => ({
      ...f,
      groups: f.groups.includes(group) ? f.groups.filter(g => g !== group) : [...f.groups, group],
    }));
  };

  const exportToExcel = () => {
    const campusName = (campusId: string, homeCampusId?: string) => {
      if (campusId === 'global') {
        const home = campuses.find((c) => c.id === homeCampusId)?.name;
        return home ? `Core (All Campuses) · ${home}` : 'Core (All Campuses)';
      }
      return campuses.find((c) => c.id === campusId)?.name || campusId;
    };

    // Sheet 1: Full member list (scoped)
    const userRows = filtered.map(u => {
      const isLinkedEmail = !!u.email && (u.email.startsWith('linked_') || u.email.endsWith('@family.internal'));
      const isLinked = !!u.isLinkedProfile || isLinkedEmail || !!u.parentAccountId;
      const parentFromList = u.parentAccountId
        ? users.find(p => String(p.id) === String(u.parentAccountId) || String(p._id) === String(u.parentAccountId))
        : undefined;
      const parentDisplayName = u.parentName || parentFromList?.name;
      return {
        'Full Name': u.name,
        'First Name': u.firstName || '',
        'Last Name': u.lastName || '',
        'Email': isLinked
          ? (parentDisplayName ? `Family linked to ${parentDisplayName}` : 'Family linked profile')
          : u.email,
        'Phone': u.phone || '',
        'WhatsApp': u.whatsapp || '',
        'Role': getRoleLabel(u.role, u.campusId),
        'Status': u.status === 'pending' ? 'Visitor (Pending)' : u.status || 'approved',
        'Campus': campusName(u.campusId, u.homeCampusId),
        'Groups': u.groups.join(', '),
        'Gender': u.gender || '',
        'Birthday': u.birthday || '',
        'Marital Status': u.maritalStatus || '',
        'Joined': (u as any).createdAt ? new Date((u as any).createdAt).toLocaleDateString('en-IN') : '',
      };
    });

    // Sheet 2: Role summary (scoped)
    const roleCounts: Record<string, number> = {};
    acceptedUsers.forEach(u => {
      const label = getRoleLabel(u.role, u.campusId);
      roleCounts[label] = (roleCounts[label] || 0) + 1;
    });
    const summaryRows = [
      ...Object.entries(roleCounts).map(([role, count]) => ({ 'Role / Category': role, 'Count': count })),
      { 'Role / Category': '─────────────', 'Count': '' },
      { 'Role / Category': 'Accepted members', 'Count': acceptedUsers.length },
      { 'Role / Category': 'Waiting in request queue', 'Count': queueCount },
    ];

    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(userRows);
    const ws2 = XLSX.utils.json_to_sheet(summaryRows);

    // Auto column widths for user sheet
    const colWidths = Object.keys(userRows[0] || {}).map(k => ({ wch: Math.max(k.length, 18) }));
    ws1['!cols'] = colWidths;
    ws2['!cols'] = [{ wch: 30 }, { wch: 10 }];

    XLSX.utils.book_append_sheet(wb, ws1, 'Members');
    XLSX.utils.book_append_sheet(wb, ws2, 'Role Summary');

    const date = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `grace-members-${date}.xlsx`);
  };


  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-serif text-[#1A202C]">Members</h1>
          <p className="text-[#7A6150] mt-1 font-medium">{scopeSubtitle}</p>
        </div>
        <div className="flex w-full sm:w-auto gap-2 shrink-0">
          <Button
            onClick={exportToExcel}
            className="flex-1 sm:flex-none gap-2 bg-[#8B2323] hover:bg-[#721515] text-white rounded-xl transition-colors"
          >
            <FileDown className="w-4 h-4" />
            Export Excel
          </Button>
          {canManage && (
            <Button onClick={openCreate} className="flex-1 sm:flex-none gap-2 bg-[#8B2323] hover:bg-[#721515] text-white rounded-xl">
              <UserPlus className="w-4 h-4" />
              Add Member
            </Button>
          )}
        </div>
      </div>

      {/* Visitor / Member Stats Bar */}
      <div className="grid grid-cols-2 gap-3">
        <div className="flex items-center gap-3 p-3 rounded-xl border bg-[#8B2323] text-white border-[#8B2323] text-left">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-white/20">
            <Users className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-xl font-bold leading-none text-white">{acceptedUsers.length}</p>
            <p className="text-[10px] font-semibold uppercase tracking-wide mt-0.5 text-white/70">All Members</p>
          </div>
        </div>

        {canOpenRequestQueue && (
          <Link
            href="/admin/requests"
            className="flex items-center gap-3 p-3 rounded-xl border bg-[#FAF7F2] border-[#E5D5C5] hover:border-amber-400 transition-all text-left relative"
          >
            {queueCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-amber-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                {queueCount}
              </span>
            )}
            <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-amber-100">
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div>
              <p className="text-xl font-bold leading-none text-[#1A202C]">{queueCount}</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide mt-0.5 text-[#7A6150]">Request queue</p>
            </div>
          </Link>
        )}
      </div>


      {/* Search & Filter */}
      <div className="flex flex-col gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7A6150]" />
          <Input placeholder="Search members..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-[#FAF7F2] border-[#E5D5C5] focus-visible:ring-[#8B2323] text-[#3A2D27] rounded-xl h-11" />
        </div>
        <div className="flex flex-wrap gap-2 w-full">
            {(currentUser.role === 'admin' || currentUser.role === 'super_admin') && (
              <>
                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger className="w-[140px] bg-[#FAF7F2] border-[#E5D5C5] text-[#3A2D27] rounded-xl h-11 font-medium">
                    <SelectValue placeholder="Filter by role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Roles</SelectItem>
                    {(['super_admin', 'admin', 'campus_leader', 'group_leader', 'member'] as UserRole[]).map(r => (
                      <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={campusFilter} onValueChange={(val) => { setCampusFilter(val); setGroupFilter('all'); }}>
                  <SelectTrigger className="w-[160px] bg-[#FAF7F2] border-[#E5D5C5] text-[#3A2D27] rounded-xl h-11 font-medium">
                    <SelectValue placeholder="Filter by campus" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Campuses</SelectItem>
                    <SelectItem value="global">Core (Global)</SelectItem>
                    {campuses.map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            )}

            <Select value={groupFilter} onValueChange={setGroupFilter}>
              <SelectTrigger className="w-[160px] bg-[#FAF7F2] border-[#E5D5C5] text-[#3A2D27] rounded-xl h-11 font-medium">
                <SelectValue placeholder="Filter by group" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Groups</SelectItem>
                {Array.from(new Set(groupScopes.filter(g => campusFilter === 'all' || g.scope === campusFilter || g.scope === 'global').map(g => g.name))).map(g => (
                  <SelectItem key={g} value={g}>{g}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
      </div>

      {/* User List */}
      <div className="space-y-3">
        {filtered.map(user => {
          const canEditAsLeader =
            isGroupLeader &&
            user.role === 'member' &&
            inLeaderScope(user);
          const canEdit =
            canEditAsLeader ||
            (canManage && (canAppointRole(currentUser.role, user.role) || user.id === currentUser.id));
          const canDelete = canManage && user.id !== currentUser.id && canAppointRole(currentUser.role, user.role);

          return (
            <Card key={user.id} className="border-[#E5D5C5] bg-white hover:shadow-md transition-shadow group rounded-2xl cursor-pointer" onClick={() => setViewingUser(user)}>
              <CardContent className="p-4 flex items-center gap-4 justify-between">
                <div className="flex items-center gap-4 min-w-0">
                  <MemberAvatar userId={user.id} name={user.name} avatarUrl={user.avatar} />
                  <p className="font-semibold text-[#1A202C] truncate">{user.name}</p>
                </div>
                <div className="flex gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {canEdit && (
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-[#7A6150] hover:text-[#3A2D27] hover:bg-[#F3EAE1]" onClick={() => openEdit(user)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      variant="ghost" size="icon"
                      className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                      onClick={() => setDeleteConfirmId(user.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16">
          <Users className="w-12 h-12 mx-auto text-[#E5D5C5] mb-3" />
          <p className="text-[#7A6150] font-medium">No members found</p>
        </div>
      )}

      {/* View Details Dialog */}
      <Dialog open={!!viewingUser} onOpenChange={(o) => !o && setViewingUser(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Member Details</DialogTitle>
          </DialogHeader>
          {viewingUser && (() => {
            const campus = campuses.find(c => c.id === viewingUser.campusId);
            const isLinkedEmail = !!viewingUser.email && (viewingUser.email.startsWith('linked_') || viewingUser.email.endsWith('@family.internal'));
            const isLinked = !!viewingUser.isLinkedProfile || isLinkedEmail || !!viewingUser.parentAccountId;
            const parentFromList = viewingUser.parentAccountId
              ? scopedUsers.find(u => String(u.id) === String(viewingUser.parentAccountId) || String(u._id) === String(viewingUser.parentAccountId))
              : undefined;
            const parentDisplayName = viewingUser.parentName || parentFromList?.name;
            const secondaryLine = isLinked
              ? (parentDisplayName ? `Linked to ${parentDisplayName}` : 'Linked Profile')
              : viewingUser.email;
              
            return (
              <div className="space-y-4 pt-2">
                <div className="flex items-center gap-4">
                  <MemberAvatar userId={viewingUser.id} name={viewingUser.name} size="lg" avatarUrl={viewingUser.avatar} />
                  <div>
                    <p className="font-bold text-xl text-[#1A202C]">{viewingUser.name}</p>
                    <div className="flex gap-1.5 flex-wrap mt-1.5">
                      <Badge variant="outline" className={`text-[10px] border-[#E5D5C5] font-semibold ${roleColors[viewingUser.role]}`}>
                        {getRoleLabel(viewingUser.role, viewingUser.campusId)}
                      </Badge>
                      {viewingUser.status === 'pending' && (
                        <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-700 font-semibold bg-amber-50">
                          <Clock className="w-2.5 h-2.5 mr-1" />Visitor
                        </Badge>
                      )}
                      {viewingUser.id === currentUser.id && (
                        <Badge variant="outline" className="text-[10px] border-[#8B2323]/30 text-[#8B2323] font-semibold bg-[#FBE8E8]/50">You</Badge>
                      )}
                      {isLinked && (
                        <Badge variant="outline" className="text-[10px] border-blue-200 text-blue-700 font-semibold bg-blue-50">Linked Profile</Badge>
                      )}
                    </div>
                  </div>
                </div>
                
                <div className="bg-muted/30 p-4 rounded-xl space-y-3 text-sm border border-border">
                  <div className="space-y-0.5">
                    <span className="font-bold text-muted-foreground text-[10px] uppercase tracking-wider block">Contact Info</span>
                    <span className="text-[#1A202C] font-medium">{secondaryLine}</span>
                    {viewingUser.phone && <span className="block mt-0.5 font-medium">{viewingUser.phone}</span>}
                    {viewingUser.whatsapp && <span className="block mt-0.5 font-medium">{viewingUser.whatsapp} (WhatsApp)</span>}
                  </div>
                  <div className="space-y-0.5">
                    <span className="font-bold text-muted-foreground text-[10px] uppercase tracking-wider block">Campus</span>
                    <span className="text-[#1A202C] font-medium flex items-center gap-1.5 mt-1">
                      <Building2 className="w-4 h-4 text-muted-foreground/70" /> {viewingUser.campusId === 'global'
                        ? `Core (All Campuses)${campuses.find((c) => c.id === viewingUser.homeCampusId)?.name ? ` · ${campuses.find((c) => c.id === viewingUser.homeCampusId)!.name}` : ''}`
                        : (campus?.name || viewingUser.campusId)}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    <span className="font-bold text-muted-foreground text-[10px] uppercase tracking-wider block">Groups</span>
                    <span className="text-[#1A202C] font-medium flex items-center gap-1.5 mt-1">
                      <Users className="w-4 h-4 text-muted-foreground/70" /> {viewingUser.groups.length > 0 ? viewingUser.groups.join(', ') : 'No groups'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
          {viewingUser && (
            <DialogFooter className="mt-4 sm:justify-between flex-row-reverse">
              {(() => {
                const isAdmin = currentUser.role === 'admin' || currentUser.role === 'super_admin';
                const isCampusLeader = currentUser.role === 'campus_leader';
                const isSelf = viewingUser.id === currentUser.id;
                const canEdit = isAdmin || (isCampusLeader && viewingUser.campusId === currentUser.campusId) || isSelf;
                
                return canEdit ? (
                  <Button 
                    className="w-full sm:w-auto bg-[#8B2323] hover:bg-[#7A1D1D] text-white gap-2"
                    onClick={() => {
                      setViewingUser(null);
                      openEdit(viewingUser);
                    }}
                  >
                    <Pencil className="w-4 h-4" /> Edit Profile
                  </Button>
                ) : <div />;
              })()}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0">
          <DialogHeader className="px-4 sm:px-6 pt-5 pb-4 border-b border-[#E5D5C5] shrink-0 space-y-4">
            <DialogTitle className="font-serif text-xl text-[#1A202C]">
              {editingId ? 'Edit Member' : 'Add Member'}
            </DialogTitle>
            <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
              {([
                { id: 'profile' as const, label: 'Profile', icon: User },
                { id: 'access' as const, label: 'Access', icon: Shield },
              ]).map((step, idx) => {
                const active = memberFormStep === step.id;
                const Icon = step.icon;
                const order = ['profile', 'access'] as const;
                const done = order.indexOf(memberFormStep) > idx;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setMemberFormStep(step.id)}
                    className={`flex flex-col items-center gap-1 rounded-xl px-1 sm:px-2 py-2 sm:py-2.5 text-center transition-all border min-w-0 ${
                      active
                        ? 'bg-[#8B2323] text-white border-[#8B2323] shadow-sm'
                        : done
                          ? 'bg-[#FBE8E8] text-[#8B2323] border-[#E5C5C5]'
                          : 'bg-[#FAF7F2] text-[#7A6150] border-[#E5D5C5] hover:bg-[#F3EAE1]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide truncate w-full">{step.label}</span>
                  </button>
                );
              })}
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
            {/* ── Step 1: Profile ── */}
            {memberFormStep === 'profile' && (
              <div className="space-y-5 max-w-xl mx-auto">
                <div className="rounded-2xl border border-[#E5D5C5] bg-white p-4 space-y-4 shadow-sm">
                  <h3 className="text-sm font-bold text-[#1A202C] flex items-center gap-2">
                    <User className="w-4 h-4 text-[#8B2323]" /> Name
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-2">
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">First Name *</Label>
                      <Input className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]" value={form.firstName} onChange={(e) => setForm((current) => ({ ...current, firstName: e.target.value, name: [e.target.value, current.middleName, current.lastName].filter((part) => part.trim()).join(' ') }))} placeholder="First" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">Middle Name</Label>
                      <Input className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]" value={form.middleName} onChange={(e) => setForm((current) => ({ ...current, middleName: e.target.value, name: [current.firstName, e.target.value, current.lastName].filter((part) => part.trim()).join(' ') }))} placeholder="Middle" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">Last Name *</Label>
                      <Input className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]" value={form.lastName} onChange={(e) => setForm((current) => ({ ...current, lastName: e.target.value, name: [current.firstName, current.middleName, e.target.value].filter((part) => part.trim()).join(' ') }))} placeholder="Last" />
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5D5C5] bg-white p-4 space-y-4 shadow-sm">
                  <h3 className="text-sm font-bold text-[#1A202C] flex items-center gap-2">
                    <Phone className="w-4 h-4 text-[#8B2323]" /> Contact
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">Email *</Label>
                      <Input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="email@grace.org"
                        disabled={
                          !!editingId && (
                            !!form.email &&
                            (form.email.startsWith('linked_') || form.email.endsWith('@family.internal'))
                          )
                        }
                        className={`h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5] ${
                          !!editingId && form.email && (form.email.startsWith('linked_') || form.email.endsWith('@family.internal'))
                            ? 'opacity-70 cursor-not-allowed'
                            : ''
                        }`}
                      />
                      {!!editingId && form.email && (form.email.startsWith('linked_') || form.email.endsWith('@family.internal')) && (
                        <p className="text-[10px] text-muted-foreground">Linked family profile — email cannot be changed</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">Phone</Label>
                      <Input className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+1..." />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[#3A2D27] font-semibold">WhatsApp</Label>
                    <Input className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} placeholder="+1..." />
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5D5C5] bg-white p-4 space-y-4 shadow-sm">
                  <h3 className="text-sm font-bold text-[#1A202C] flex items-center gap-2">
                    <Heart className="w-4 h-4 text-[#8B2323]" /> Personal
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">Gender</Label>
                      <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v as 'male' | 'female' })}>
                        <SelectTrigger className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="male">Male</SelectItem>
                          <SelectItem value="female">Female</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">Birthday</Label>
                      <DateInput
                        className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]"
                        max={getMaxBirthdayDate()}
                        value={form.birthday}
                        onChange={(val) => setForm({ ...form, birthday: val })}
                      />
                      {form.birthday && isFutureBirthday(form.birthday) && (
                        <p className="text-xs text-destructive">Birthday cannot be in the future.</p>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">Marital Status</Label>
                      <Select value={form.maritalStatus} onValueChange={(v) => setForm({ ...form, maritalStatus: v as 'single' | 'married' })}>
                        <SelectTrigger className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="single">Single</SelectItem>
                          <SelectItem value="married">Married</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {form.maritalStatus === 'married' && (
                      <div className="space-y-2">
                        <Label className="text-[#3A2D27] font-semibold">Marriage Date</Label>
                        <DateInput
                          className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]"
                          value={form.marriageDate}
                          onChange={(val) => setForm({ ...form, marriageDate: val })}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ── Step 2: Access ── */}
            {memberFormStep === 'access' && (
              <div className="space-y-5 max-w-xl mx-auto">
                <div className="rounded-2xl border border-[#E5D5C5] bg-white p-4 space-y-4 shadow-sm">
                  <h3 className="text-sm font-bold text-[#1A202C] flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#8B2323]" /> Role & Campus
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">Role</Label>
                      <Select
                        value={form.role}
                        onValueChange={(v) => setForm({ ...form, role: v as UserRole })}
                        disabled={isGroupLeader}
                      >
                        <SelectTrigger className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {(isGroupLeader ? (['member'] as UserRole[]) : assignableRoles).map(r => (
                            <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">Campus</Label>
                      <Select 
                        value={form.campusId} 
                        onValueChange={(v) => setForm({
                          ...form,
                          campusId: v,
                          homeCampusId: v === 'global' ? form.homeCampusId : '',
                          groups: isGroupLeader ? form.groups.filter(g => currentUser.groups.includes(g)) : [],
                        })}
                        disabled={isCampusLeader || isFas || (isCore && !!editingId)}
                      >
                        <SelectTrigger className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {/* Only Admin / IT Team can appoint Core Team Leaders (group_leader + Core) */}
                          {(currentUser.role === 'admin' || currentUser.role === 'super_admin') && (
                            <SelectItem value="global">Core (All Campuses FASL)</SelectItem>
                          )}
                          {getAllowedCampuses(currentUser, campuses, 'members').map(c => (
                            <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {form.campusId === 'global' && form.role === 'group_leader' && (
                        <p className="text-[10px] text-emerald-600">
                          Core Team Leader: manages the selected groups across every campus, and still belongs to one campus.
                        </p>
                      )}
                      {isFas && (
                        <p className="text-[10px] text-emerald-600">
                          Locked to your campus · {campuses.find(c => c.id === currentUser.campusId)?.name}
                        </p>
                      )}
                      {isCore && (
                        <p className="text-[10px] text-emerald-600">
                          Core scope · members in your groups on any campus
                        </p>
                      )}
                    </div>
                  </div>
                  {form.campusId === 'global' && (
                    <div className="space-y-2">
                      <Label className="text-[#3A2D27] font-semibold">Home campus *</Label>
                      <p className="text-xs text-muted-foreground">
                        Audience targeting uses this campus. The leader still manages groups on every campus.
                      </p>
                      <Select
                        value={form.homeCampusId || ''}
                        onValueChange={(value) => setForm({ ...form, homeCampusId: value })}
                      >
                        <SelectTrigger className="h-11 rounded-xl bg-[#FAF7F2] border-[#E5D5C5]">
                          <SelectValue placeholder="Choose a campus" />
                        </SelectTrigger>
                        <SelectContent>
                          {campuses.map((campus) => (
                            <SelectItem key={campus.id} value={campus.id}>{campus.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-[#E5D5C5] bg-white p-4 space-y-4 shadow-sm">
                  <h3 className="text-sm font-bold text-[#1A202C] flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#8B2323]" /> Groups
                  </h3>
                  <div className="space-y-2">
                    {form.role === 'group_leader' && (
                      <Label className="text-[#3A2D27] font-semibold">
                        {form.campusId === 'global'
                          ? 'Core teams this leader manages *'
                          : 'FASL groups this leader manages *'}
                      </Label>
                    )}
                    {form.role === 'group_leader' && (
                      <p className="text-xs text-muted-foreground">
                        {form.campusId === 'global'
                          ? 'Select the FASL group(s) this Core Team Leader oversees on all campuses (e.g. Youth).'
                          : 'Select the group(s) this FASL Leader leads at this campus (e.g. Youth, Men).'}
                      </p>
                    )}
                    {isGroupLeader && (
                      <p className="text-xs text-muted-foreground">
                        You can only assign your groups: {currentUser.groups.join(', ') || 'none'}
                      </p>
                    )}
                    {(() => {
                      const allowedNames = new Set(
                        isGroupLeader || currentUser.role === 'campus_leader'
                          ? getAllowedGroups(currentUser, groupScopes)
                          : getGroupsForCampus(groupScopes, form.campusId)
                      );
                      const known = groupScopes.filter((group) => allowedNames.has(group.name));
                      const knownNames = new Set(known.map((group) => group.name));
                      const pickerGroups = [
                        ...known,
                        ...[...allowedNames]
                          .filter((name) => !knownNames.has(name))
                          .map((name) => ({ name, scope: form.campusId === 'global' ? 'global' : form.campusId })),
                      ];
                      if (pickerGroups.length === 0) {
                        return <p className="text-sm text-muted-foreground">No groups available for this campus.</p>;
                      }
                      return (
                        <AssignGroupsPicker
                          key={form.campusId}
                          groups={pickerGroups}
                          campuses={campuses}
                          memberCampusId={form.campusId}
                          selected={form.groups}
                          onToggle={toggleGroup}
                          separateCampuses
                        />
                      );
                    })()}
                    {form.role === 'group_leader' && form.groups.length === 0 && (
                      <p className="text-xs text-rose-600">Select at least one group for this leader.</p>
                    )}
                  </div>
                </div>

                {(() => {
                  const grantedModules = new Set(form.permissions.map((permission) => permission.split(':')[0])).size;
                  return (
                    <div className="overflow-hidden rounded-2xl border border-[#E5D5C5] bg-white shadow-sm">
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 p-3 text-left"
                        aria-expanded={permissionsOpen}
                        onClick={() => setPermissionsOpen((open) => !open)}
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-[#1A202C]">Module permissions</span>
                          <span className="block text-[11px] text-muted-foreground">
                            {grantedModules > 0 ? `${grantedModules} with extra access` : 'Role default'}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className={`flex h-7 min-w-7 items-center justify-center rounded-full border px-2 text-sm font-semibold ${grantedModules > 0 ? 'border-[#8B2323] bg-[#FBE8E8] text-[#8B2323]' : 'border-[#E5D5C5] bg-white text-[#1A202C]'}`}>
                            {grantedModules > 0 ? grantedModules : PERMISSION_MODULES.length}
                          </span>
                          <ChevronDown className={`h-4 w-4 text-[#1A202C] transition-transform ${permissionsOpen ? 'rotate-180' : ''}`} />
                        </span>
                      </button>
                      {permissionsOpen && (
                        <div className="space-y-1.5 px-3 pb-3">
                          {PERMISSION_MODULES.map((module) => {
                            const currentScopes = form.permissions
                              .filter((permission) => permission.startsWith(`${module.id}:`))
                              .map((permission) => permission.split(':')[1]);
                            const scopeLabel = currentScopes.length === 0
                              ? 'Default'
                              : currentScopes.includes('global')
                                ? 'All campuses'
                                : currentScopes.length === 1
                                  ? (campuses.find((campus) => campus.id === currentScopes[0])?.name || '1 campus')
                                  : `${currentScopes.length} campuses`;

                            const handleToggle = (scopeId: string, checked: boolean) => {
                              const otherPerms = form.permissions.filter((permission) => !permission.startsWith(`${module.id}:`));
                              let current = [...currentScopes];
                              if (scopeId === 'none') {
                                current = [];
                              } else if (scopeId === 'global') {
                                current = checked ? ['global'] : [];
                              } else {
                                current = current.filter((scope) => scope !== 'global');
                                if (checked) {
                                  if (!current.includes(scopeId)) current.push(scopeId);
                                } else {
                                  current = current.filter((scope) => scope !== scopeId);
                                }
                              }
                              setForm({ ...form, permissions: [...otherPerms, ...current.map((scope) => `${module.id}:${scope}`)] });
                            };

                            return (
                              <div key={module.id} className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF7F2] px-2.5 py-1.5">
                                <span className="min-w-0 truncate text-sm text-[#1A202C]">{module.label}</span>
                                <Popover modal={true}>
                                  <PopoverTrigger asChild>
                                    <Button
                                      variant="outline"
                                      role="combobox"
                                      className="h-7 w-[132px] shrink-0 justify-between px-2 text-xs font-normal"
                                    >
                                      <span className="truncate">{scopeLabel}</span>
                                      <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent
                                    className="z-[60] w-[220px] p-2.5 shadow-lg"
                                    align="end"
                                    sideOffset={4}
                                    onWheel={(e) => e.stopPropagation()}
                                    onTouchMove={(e) => e.stopPropagation()}
                                  >
                                    <div className="space-y-2">
                                      <div className="flex items-center space-x-2">
                                        <Checkbox
                                          id={`none-${module.id}`}
                                          checked={currentScopes.length === 0}
                                          onCheckedChange={() => handleToggle('none', true)}
                                        />
                                        <Label htmlFor={`none-${module.id}`} className="cursor-pointer text-sm font-medium leading-none">Default</Label>
                                      </div>
                                      {!module.campusOnly && (currentUser.role === 'admin' || currentUser.role === 'super_admin') && (
                                        <div className="flex items-center space-x-2">
                                          <Checkbox
                                            id={`global-${module.id}`}
                                            checked={currentScopes.includes('global')}
                                            onCheckedChange={(checked) => handleToggle('global', !!checked)}
                                          />
                                          <Label htmlFor={`global-${module.id}`} className="cursor-pointer text-sm font-medium leading-none">All campuses</Label>
                                        </div>
                                      )}
                                      <div className="my-1 h-px w-full bg-border" />
                                      <div
                                        data-no-tab-swipe
                                        className="max-h-[160px] touch-pan-y space-y-1.5 overflow-y-auto overscroll-contain pr-1"
                                        style={{ WebkitOverflowScrolling: 'touch' }}
                                        onWheel={(e) => e.stopPropagation()}
                                        onTouchMove={(e) => e.stopPropagation()}
                                      >
                                        {getAllowedCampuses(currentUser, campuses, 'members').map((campus) => (
                                          <div key={campus.id} className="flex items-center space-x-2 py-0.5">
                                            <Checkbox
                                              id={`${campus.id}-${module.id}`}
                                              checked={currentScopes.includes(campus.id)}
                                              onCheckedChange={(checked) => handleToggle(campus.id, !!checked)}
                                            />
                                            <Label htmlFor={`${campus.id}-${module.id}`} className="cursor-pointer text-sm font-normal leading-none">{campus.name}</Label>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  </PopoverContent>
                                </Popover>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          <DialogFooter className="px-4 sm:px-6 py-3 sm:py-4 border-t border-[#E5D5C5] shrink-0 bg-[#FAF7F2]/40 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex w-full sm:w-auto items-center gap-2 order-1">
              <Button
                type="button"
                variant="outline"
                className="rounded-xl border-[#E5D5C5] flex-1 sm:flex-none min-w-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                onClick={(e) => {
                  (e.currentTarget as HTMLButtonElement).blur();
                  if (memberFormStep === 'profile') setDialogOpen(false);
                  else setMemberFormStep('profile');
                }}
              >
                <ChevronLeft className="w-4 h-4 shrink-0 mr-1" />
                {memberFormStep === 'profile' ? 'Cancel' : 'Back'}
              </Button>
              {memberFormStep !== 'access' && (
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl border-[#E5D5C5] text-[#8B2323] hover:bg-[#FBE8E8] flex-1 sm:flex-none min-w-0 sm:hidden focus-visible:ring-0 focus-visible:ring-offset-0"
                  onClick={(e) => {
                    (e.currentTarget as HTMLButtonElement).blur();
                    setMemberFormStep('access');
                  }}
                >
                  Next <ChevronRight className="w-4 h-4 shrink-0 ml-1" />
                </Button>
              )}
            </div>
            <div className="flex w-full sm:w-auto sm:ml-auto items-center gap-2 order-2">
              {memberFormStep !== 'access' && (
                <Button
                  type="button"
                  variant="outline"
                  className="hidden sm:inline-flex rounded-xl border-[#E5D5C5] text-[#8B2323] hover:bg-[#FBE8E8] focus-visible:ring-0 focus-visible:ring-offset-0"
                  onClick={(e) => {
                    (e.currentTarget as HTMLButtonElement).blur();
                    setMemberFormStep('access');
                  }}
                >
                  Next <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              )}
              <Button
                className="rounded-xl bg-[#8B2323] hover:bg-[#721515] w-full sm:w-auto min-w-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                onClick={(e) => {
                  (e.currentTarget as HTMLButtonElement).blur();
                  handleSubmit();
                }}
                disabled={
                  !form.firstName.trim() ||
                  !form.lastName.trim() ||
                  !form.email.trim() ||
                  (form.role === 'group_leader' && form.groups.length === 0) ||
                  (form.campusId === 'global' && !form.homeCampusId)
                }
              >
                {editingId ? 'Save Changes' : 'Add Member'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={deleteConfirmId !== null} onOpenChange={() => setDeleteConfirmId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Delete User?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">This will remove the user from the system.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirmId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteConfirmId && handleDelete(deleteConfirmId)}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
