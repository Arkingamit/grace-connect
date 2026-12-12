'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, Calendar, Megaphone, Users, Settings, QrCode, Music, Tv, UserPlus, Heart, BookOpen, MapPin, FileText, Camera, FlipHorizontal, Gift, Radio, Images, ScrollText, Library } from 'lucide-react';
import {
  hasPermission,
  ROLE_HIERARCHY,
  type UserProfile,
  type UserRole,
} from '@/lib/admin-data-context';

type NavItem = {
  label: string;
  href: string;
  icon: React.ElementType;
  minRole: UserRole;
  module?: string;
  badge?: number;
};

function canSee(user: UserProfile, item: NavItem) {
  if (ROLE_HIERARCHY[user.role] >= ROLE_HIERARCHY[item.minRole]) return true;
  if (item.module && hasPermission(user, item.module)) return true;
  return false;
}

export function AdminToolNav({
  user,
  pendingRequests = 0,
  pendingPrayers = 0,
  onNavigate,
}: {
  user: UserProfile;
  pendingRequests?: number;
  pendingPrayers?: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const allSections: { id: string; title: string; hint: string; items: NavItem[] }[] = [
    {
      id: 'people',
      title: 'People',
      hint: 'Members, attendance, and passes',
      items: [
        { label: 'Members', href: '/admin/users', icon: Users, minRole: 'group_leader', module: 'members' },
        { label: 'Requests', href: '/admin/requests', icon: UserPlus, minRole: 'campus_leader', module: 'members', badge: pendingRequests },
        { label: 'Attendance', href: '/admin/attendance', icon: MapPin, minRole: 'group_leader', module: 'attendance' },
        { label: 'ePass Scanner', href: '/admin/scanner', icon: Camera, minRole: 'group_leader', module: 'attendance' },
        { label: 'QR Codes', href: '/admin/qr-codes', icon: QrCode, minRole: 'campus_leader' },
      ],
    },
    {
      id: 'messages',
      title: 'Messages',
      hint: 'News, notes, prayers, and verses',
      items: [
        { label: 'Announcements', href: '/admin/announcements', icon: Megaphone, minRole: 'group_leader', module: 'announcements' },
        { label: 'Note Share', href: '/admin/broadcasts', icon: FileText, minRole: 'group_leader', module: 'broadcasts' },
        { label: 'Prayer Wall', href: '/admin/prayers', icon: Heart, minRole: 'campus_leader', module: 'prayers', badge: pendingPrayers },
        { label: 'Greetings', href: '/admin/greetings', icon: Gift, minRole: 'campus_leader', module: 'greetings' },
        { label: 'Daily Verses', href: '/admin/verses', icon: BookOpen, minRole: 'admin' },
      ],
    },
    {
      id: 'worship',
      title: 'Worship',
      hint: 'Sermons, video, and photos',
      items: [
        { label: 'Sermons', href: '/admin/sermons', icon: Tv, minRole: 'admin', module: 'sermons' },
        { label: 'Worship Videos', href: '/admin/worship', icon: Music, minRole: 'admin', module: 'worship' },
        { label: 'Live Broadcast', href: '/admin/live', icon: Radio, minRole: 'campus_leader', module: 'livestreams' },
        { label: 'Gallery Config', href: '/admin/gallery', icon: Images, minRole: 'group_leader', module: 'gallery' },
        { label: 'Highlights Cards', href: '/admin/hero-cards', icon: FlipHorizontal, minRole: 'admin' },
      ],
    },
    {
      id: 'church',
      title: 'Church',
      hint: 'Events and the library',
      items: [
        { label: 'Events', href: '/admin/events', icon: Calendar, minRole: 'group_leader' },
        { label: 'Library', href: '/admin/library', icon: Library, minRole: 'admin', module: 'library' },
      ],
    },
    {
      id: 'admin',
      title: 'Admin',
      hint: 'Logs and settings',
      items: [
        { label: 'Activity Logs', href: '/admin/logs', icon: ScrollText, minRole: 'admin', module: 'logs' },
        { label: 'Settings', href: '/admin/settings', icon: Settings, minRole: 'campus_leader' },
      ],
    },
  ];
  const sections = allSections
    .map((section) => ({ ...section, items: section.items.filter((item) => canSee(user, item)) }))
    .filter((section) => section.items.length > 0);

  const [open, setOpen] = useState<Record<string, boolean>>({});

  if (sections.length === 0) return null;

  return (
    <div className="space-y-2">
      {sections.map((section) => {
        const isOpen = open[section.id] ?? false;
        const waiting = section.items.reduce((sum, item) => sum + (item.badge || 0), 0);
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
                  {waiting > 0 ? `${waiting} waiting` : section.hint}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className={`flex h-7 min-w-7 items-center justify-center rounded-full border px-2 text-sm font-semibold ${waiting > 0 ? 'border-[#8B2323] bg-[#FBE8E8] text-[#8B2323]' : 'border-[#E5D5C5] bg-white text-[#1A202C]'}`}>
                  {waiting > 0 ? waiting : section.items.length}
                </span>
                <ChevronDown className={`h-4 w-4 text-[#1A202C] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </span>
            </button>
            {isOpen && (
              <div className="grid grid-cols-2 gap-1.5 px-3 pb-3">
                {section.items.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      className={`flex min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-sm ${active ? 'bg-[#FBE8E8] text-[#8B2323]' : 'bg-white text-[#1A202C] hover:bg-[#F3EAE1]'}`}
                    >
                      <item.icon className="h-4 w-4 shrink-0 text-[#8B2323]" />
                      <span className="truncate">{item.label}</span>
                      {!!item.badge && item.badge > 0 && (
                        <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#8B2323] px-1 text-[10px] font-bold text-white">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
