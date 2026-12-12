"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import { Capacitor } from '@capacitor/core';
import { Search, Bell, Heart, Music, Calendar, CalendarHeart, BookOpen, FileText, Share2, MapPin, Clock, ChevronRight, ChevronLeft, User, Play, PlayCircle, Home, Sparkles, ArrowRight, Image as ImageIcon, Megaphone, Radio, Film, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAdminData, type FlipCardItem } from '@/lib/admin-data-context';
import { useAuth } from '@/lib/auth-context';
import { GUEST_HIGHLIGHT_CARD } from '@/lib/hooks/use-system';
import { contentToHighlightItems, mergeHighlightItems, isGuestSermonHighlight, isManualHighlightVisible } from '@/lib/highlight-utils';
import { audienceCampusId } from '@/lib/audience-campus';
import { streamsForKnownCampuses } from '@/lib/live-campus';
import { sermonWatchHref } from '@/lib/sermon-utils';
import { isPublishedAfterRegistration } from '@/lib/notification-cutoff';
import { motion, AnimatePresence } from 'framer-motion';
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Component, ExpandableCard, ExpandableCardContent, ExpandableCardFooter, ExpandableCardHeader, ExpandableContent, ExpandableTrigger } from "@/components/ui/expandable";
import { LiveStreamSection } from '@/components/ui/live-stream';
import { CampusDetails } from '@/components/ui/campus-details';
import { AnnouncementsSection } from '@/components/ui/announcements-section';
import { NoteShareSection } from '@/components/ui/note-share-section';
import { AuthGate } from '@/components/ui/auth-gate';
import { ProfileSwitcher } from '@/components/ui/profile-switcher';
import { ViewRegistrationPassButton, PendingMemberEpass } from '@/components/ui/registration-pass-dialog';
import { getMapsUrl, onOpenMaps } from '@/lib/maps';
import { MapsPinIcon } from '@/components/ui/maps-pin-icon';
import { formatDDMMYYYY, formatDateMonthTime } from '@/lib/date-utils';
import { EventRSVPModal } from '@/components/ui/events-section';
import type { Event as ChurchEvent } from '@/lib/admin-data-context';
import { getAlbumTimestamp } from '@/lib/types';
import { extractYoutubeVideoId, youtubeThumbnailUrl } from '@/lib/youtube';
const christianIcons = [
  // Cross
  <svg key="cross" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-primary animate-pulse"><path d="M12 3v18M8 8h8" /></svg>,
  // Dove
  <svg key="dove" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-primary animate-pulse"><path d="M15 4c-3 0-6 4-6 4S7 7 4 8c0 0 4 2 4 5 0 3-4 6-4 6s6-3 8-3c2 0 6 3 6 3 0-3-2-6-2-6s2-3 2-5c0-2-3-4-3-4z" /></svg>,
  // Crown
  <svg key="crown" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-primary animate-pulse"><path d="M2 20h20M4 20l2-10 4 5 2-8 2 8 4-5 2 10" /></svg>,
  // Open Bible / Book
  <svg key="bible" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-primary animate-pulse"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" /></svg>,
  // Fire / Holy Spirit
  <svg key="fire" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-8 h-8 text-primary animate-pulse"><path d="M12 22c5 0 9-4 9-9 0-4-3-6-5-9-1-1-2-2-4-2s-3 1-4 2c-2 3-5 5-5 9 0 5 4 9 9 9z M12 22v-6" /></svg>
];

const cardGradients = [
  "from-[#8B2323]/15 via-white to-[#A04A00]/15",
  "from-[#721515]/15 via-white to-[#3A0A0A]/15",
  "from-[#A04A00]/15 via-white to-[#8B2323]/15",
];

function truncateText(text?: string, maxLength: number = 18): string {
  if (!text) return '';
  const trimmed = text.trim();
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength).trim()}...` : trimmed;
}

function AnimatedNumber({ end, duration = 2000, delay = 0, suffix = "" }: { end: number, duration?: number, delay?: number, suffix?: string }) {
  const [count, setCount] = React.useState(0);

  React.useEffect(() => {
    let startTime: number | null = null;
    let animationFrame: number;

    const timeoutId = setTimeout(() => {
      const animate = (time: number) => {
        if (!startTime) startTime = time;
        const progress = Math.min((time - startTime) / duration, 1);

        const easeOut = 1 - Math.pow(1 - progress, 4);
        setCount(Math.floor(easeOut * end));

        if (progress < 1) {
          animationFrame = requestAnimationFrame(animate);
        } else {
          setCount(end);
        }
      };

      animationFrame = requestAnimationFrame(animate);
    }, delay);

    return () => {
      clearTimeout(timeoutId);
      if (animationFrame) cancelAnimationFrame(animationFrame);
    };
  }, [end, duration, delay]);

  return <>{count.toLocaleString()}{suffix}</>;
}

// ─── Highlights Morphing Card Stack ───────────────────────────────────────────
interface HighlightsCardStackProps {
  allCards: { type: string; id: string; data: any; tag: string }[];
  activeIdx: number;
  setActiveIdx: React.Dispatch<React.SetStateAction<number>>;
  verse: { text: string; reference: string };
  christianIcons: React.ReactNode[];
  getDisplayDetails: (item: any) => {
    displayTitle: string;
    displayDesc: string;
    displayBtn: string;
    displayLink: string;
    thumbnail?: string;
    isVideo?: boolean;
    mediaType?: 'video' | 'photo' | 'event' | undefined;
  };
}

function HighlightsCardStack({
  allCards,
  activeIdx,
  setActiveIdx,
  verse,
  christianIcons,
  getDisplayDetails,
}: HighlightsCardStackProps) {
  const totalCards = allCards.length;
  const stackRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const startX = useRef(0);
  const dragOffset = useRef(0);
  const [renderTick, setRenderTick] = useState(0);

  const SWIPE_THRESHOLD = 60;
  const STACK_HEIGHT = 340;

  const setActive = useCallback((i: number) => {
    setActiveIdx(((i % totalCards) + totalCards) % totalCards);
  }, [totalCards, setActiveIdx]);

  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (!stackRef.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      setIsVisible(entry.isIntersecting);
    }, { threshold: 0.1 });
    observer.observe(stackRef.current);
    return () => observer.disconnect();
  }, []);

  const goNext = useCallback(() => {
        dragOffset.current = 0;
    setActive(activeIdx + 1);
  }, [activeIdx, setActive]);

  const goPrev = useCallback(() => {
    dragOffset.current = 0;
    setActive(activeIdx - 1);
  }, [activeIdx, setActive]);

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [goNext, goPrev]);

  // Auto-advance timer (5s) only when visible in viewport
  useEffect(() => {
    if (!isVisible) return;
    const timer = setInterval(() => {
      if (!isDragging.current) {
        goNext();
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [goNext, isVisible]);

  // Compute card transforms
  const getCardStyle = useCallback((i: number): React.CSSProperties => {
    let pos = i - activeIdx;
    if (pos > totalCards / 2) pos -= totalCards;
    if (pos < -totalCards / 2) pos += totalCards;

    const absPos = Math.abs(pos);
    let translateX = 0, translateY = 0, scale = 1, rotate = 0, opacity = 1;
    const zIndex = 10 - absPos;

    if (pos === 0) {
      translateX = dragOffset.current;
      scale = 1;
      rotate = dragOffset.current * 0.03;
      opacity = 1 - Math.min(Math.abs(dragOffset.current) / 300, 0.3);
    } else if (pos > 0) {
      translateX = pos * 14;
      translateY = pos * -8;
      scale = 1 - pos * 0.06;
      rotate = pos * 2;
      opacity = pos > 2 ? 0 : 1 - pos * 0.15;
    } else {
      translateX = pos * 14;
      translateY = Math.abs(pos) * -8;
      scale = 1 - absPos * 0.06;
      rotate = pos * 2;
      opacity = absPos > 2 ? 0 : 1 - absPos * 0.15;
    }

    return {
      transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale}) rotate(${rotate}deg)`,
      opacity,
      zIndex,
      pointerEvents: pos === 0 ? 'auto' as const : 'none' as const,
      transition: isDragging.current ? 'none' : 'transform 0.55s cubic-bezier(0.22,1,0.36,1), opacity 0.45s ease',
      position: 'absolute' as const,
      inset: 0,
      willChange: 'transform',
    };
  }, [activeIdx, totalCards]);

  // Touch handlers for drag — using touch events so that touch-action: pan-y
  // lets the browser handle vertical scrolling natively.
  const startY = useRef(0);
  const directionLocked = useRef<'horizontal' | 'vertical' | null>(null);
  const DIRECTION_THRESHOLD = 10; // px movement before locking direction

  const onTouchStart = useCallback((e: React.TouchEvent) => {
    const touch = e.touches[0];
    isDragging.current = false;
    directionLocked.current = null;
    startX.current = touch.clientX;
    startY.current = touch.clientY;
    dragOffset.current = 0;
  }, []);

  const onTouchMove = useCallback((e: React.TouchEvent) => {
    // If already locked to vertical, do nothing — browser is scrolling
    if (directionLocked.current === 'vertical') return;

    const touch = e.touches[0];
    const dx = touch.clientX - startX.current;
    const dy = touch.clientY - startY.current;

    // If direction not yet decided, check thresholds
    if (directionLocked.current === null) {
      if (Math.abs(dx) < DIRECTION_THRESHOLD && Math.abs(dy) < DIRECTION_THRESHOLD) {
        return; // not enough movement to decide
      }
      if (Math.abs(dy) >= Math.abs(dx)) {
        // Vertical gesture — let the browser scroll normally
        directionLocked.current = 'vertical';
        return;
      }
      // Horizontal gesture — we'll handle this
      directionLocked.current = 'horizontal';
      isDragging.current = true;
    }

    // Horizontal drag in progress — prevent scroll and update offset
    if (isDragging.current) {
      e.preventDefault();
      dragOffset.current = dx;
      setRenderTick(t => t + 1);
    }
  }, []);

  const onTouchEnd = useCallback(() => {
    directionLocked.current = null;
    if (!isDragging.current) return;
    isDragging.current = false;
    const offset = dragOffset.current;
    const velocity = Math.abs(offset);

    dragOffset.current = 0;
    if (offset < -SWIPE_THRESHOLD || (offset < -20 && velocity > 80)) {
      setActive(activeIdx + 1);
    } else if (offset > SWIPE_THRESHOLD || (offset > 20 && velocity > 80)) {
      setActive(activeIdx - 1);
    } else {
      setRenderTick(t => t + 1);
    }
  }, [activeIdx, setActive]);

  // Build stacked card elements
  const renderCardContent = (item: typeof allCards[0], originalIndex: number, isTop: boolean) => {
    const gradientClass = cardGradients[originalIndex % cardGradients.length];

    if (item.type === 'verse') {
      return (
        <div className={`highlights-stack-card ${isTop ? 'is-top' : ''} bg-card bg-gradient-to-br ${gradientClass} rounded-3xl p-6 h-full flex flex-col justify-between border border-border w-full relative overflow-hidden`}>
          <span className={`highlights-accent-bar ${isTop ? 'is-active' : ''}`} />
          <span className="highlights-watermark">01</span>

          <div className="flex items-start gap-3 relative z-10">
            <div className="highlights-icon-tile">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="highlights-tag">{item.tag}</span>
              <h3 className="font-serif text-xl mt-1.5 leading-tight font-bold text-foreground">Daily Verse</h3>
            </div>
          </div>

          <div className="my-auto py-4 relative z-10">
            <p className="text-lg font-serif italic text-foreground/85 leading-relaxed line-clamp-4">
              &ldquo;{item.data.text}&rdquo;
            </p>
            <p className="text-right text-muted-foreground font-semibold text-sm mt-2">
              — {item.data.reference}
            </p>
          </div>
        </div>
      );
    }

    // Admin card
    const { displayTitle, displayDesc, displayBtn, displayLink, thumbnail, isVideo, mediaType } = getDisplayDetails(item.data);
    const cardIdx = String(originalIndex + 1).padStart(2, '0');

    // If card has a thumbnail (photo album, video, event image), let it cover the entire card fully
    if (thumbnail) {
    return (
        <Card className={`highlights-stack-card ${isTop ? 'is-top' : ''} p-5 w-full h-full border border-white/15 flex flex-col justify-between rounded-3xl overflow-hidden relative shadow-md text-white group/card`}>
          {/* Full-bleed background cover image */}
          <img
            src={thumbnail}
            alt={displayTitle}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover/card:scale-105"
          />

          {/* Ambient Gradient Overlay for text & badge contrast */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/60 pointer-events-none" />

          <span className={`highlights-accent-bar ${isTop ? 'is-active' : ''}`} />

          {/* Top Badges */}
          <div className="flex items-center justify-between w-full relative z-10">
            <div className="flex items-center gap-1.5">
              {item.tag && !['video', 'videos'].includes(item.tag.toLowerCase()) && (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/50 backdrop-blur-md text-white border border-white/20 shadow-xs">
                  {item.tag}
                </span>
              )}
            </div>

            {!isVideo && mediaType === 'photo' && item.tag?.toLowerCase() !== 'photos' && (
              <div className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white border border-white/20 text-[11px] font-bold flex items-center gap-1.5 shadow-xs">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Photos</span>
              </div>
            )}
          </div>

          {/* Center: Video Play Icon (if video) */}
          {isVideo ? (
            <div className="relative z-10 flex-1 flex items-center justify-center my-auto">
              <a
                href={displayLink}
                onPointerDown={(e) => e.stopPropagation()}
                className="w-12 h-12 rounded-full bg-red-600/90 hover:bg-red-600 text-white flex items-center justify-center pl-0.5 shadow-xl backdrop-blur-xs transition-transform group-hover/card:scale-110"
                aria-label="Play video"
              >
                <Play className="w-5 h-5 fill-white" />
              </a>
            </div>
          ) : (
            <div className="flex-1" />
          )}

          {/* Bottom Content: Title, Description & Action Button */}
          <div className="relative z-10 mt-auto pt-2">
            <h3 className="font-serif text-xl font-bold text-white leading-snug drop-shadow-md line-clamp-2">
              {displayTitle}
            </h3>
            {displayDesc && (
              <p className="text-xs text-white/80 line-clamp-1 mt-1 drop-shadow-xs font-medium">
                {displayDesc}
              </p>
            )}

            <div className="shrink-0 mt-3">
              <Button
                className="w-full bg-[#8B2323] hover:bg-[#721515] text-white rounded-xl py-4.5 font-semibold text-xs group/btn shadow-lg border border-white/10"
                asChild
              >
                <a href={displayLink} onPointerDown={(e) => e.stopPropagation()}>
                  {displayBtn}
                  <ArrowRight className="w-3.5 h-3.5 ml-2 group-hover/btn:translate-x-1 transition-transform" />
                </a>
              </Button>
            </div>
          </div>
        </Card>
      );
    }

    // Default card without thumbnail (clean token-based surface)
    return (
      <Card className={`highlights-stack-card ${isTop ? 'is-top' : ''} p-5 w-full h-full border border-border flex flex-col justify-between bg-card bg-gradient-to-br ${gradientClass} rounded-3xl overflow-hidden relative shadow-xs`}>
        <span className={`highlights-accent-bar ${isTop ? 'is-active' : ''}`} />
        <span className="highlights-watermark">{cardIdx}</span>

        {/* Top Header */}
        <div className="flex items-start gap-2.5 relative z-10">
          <div className="highlights-icon-tile shrink-0">
            {isVideo ? (
              <Film className="w-4 h-4 text-[#8B2323]" />
            ) : mediaType === 'photo' ? (
              <ImageIcon className="w-4 h-4 text-[#8B2323]" />
            ) : (
              christianIcons[originalIndex % christianIcons.length]
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              {item.tag && !['video', 'videos'].includes(item.tag.toLowerCase()) && (
            <span className="highlights-tag">{item.tag}</span>
              )}
            </div>
            <h3 className="font-serif text-lg mt-0.5 leading-snug font-bold text-foreground line-clamp-1">
              {displayTitle}
            </h3>
          </div>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed relative z-10 max-w-[260px] my-3 line-clamp-3">
          {displayDesc}
        </p>

        {/* Action Button */}
        <div className="shrink-0 relative z-10 mt-auto">
          <Button
            className="w-full bg-[#8B2323] hover:bg-[#721515] text-white rounded-xl py-4.5 font-semibold text-xs group/btn shadow-xs"
            asChild
          >
            <a href={displayLink} onPointerDown={(e) => e.stopPropagation()}>
              {displayBtn}
              <ArrowRight className="w-3.5 h-3.5 ml-2 group-hover/btn:translate-x-1 transition-transform" />
            </a>
          </Button>
        </div>
      </Card>
    );
  };

  return (
    <div data-no-tab-swipe>
      {/* Header */}
      <div className="mb-4">
        <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Highlights</h2>
      </div>

      {/* Card Stack */}
      <section className="relative w-full max-w-[380px] desktop:max-w-none mx-auto">
        <div
          ref={stackRef}
          className="relative select-none touch-pan-y"
          style={{ height: STACK_HEIGHT }}
          role="region"
          aria-label="Swipeable highlights carousel"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
        >
          {allCards.map((card, i) => {
            let pos = i - activeIdx;
            if (pos > totalCards / 2) pos -= totalCards;
            if (pos < -totalCards / 2) pos += totalCards;
            const absPos = Math.abs(pos);
            if (absPos > 2) return null; // don't render cards too far away

            return (
              <div
                key={`${card.id}-${i}`}
                className="w-full h-full"
                style={getCardStyle(i)}
              >
                {renderCardContent(card, i, pos === 0)}
              </div>
            );
          })}
        </div>

        {/* Controls */}
        <div className="mt-6 flex items-center justify-between">
          <button
            className="highlights-nav-btn"
            aria-label="Previous card"
            onClick={goPrev}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex flex-col items-center gap-2">
            {/* Dot indicators */}
            <div className="flex items-center gap-2" role="tablist" aria-label="Slide indicators">
              {allCards.map((_, i) => (
                <button
                  key={i}
                  className={`highlights-dot ${i === activeIdx ? 'is-active' : ''}`}
                  role="tab"
                  aria-label={`Go to card ${i + 1}`}
                  aria-selected={i === activeIdx}
                  onClick={() => setActive(i)}
                />
              ))}
            </div>
            {/* Counter */}
            <div className="highlights-counter">
              <span className="is-current">{String(activeIdx + 1).padStart(2, '0')}</span>
              <span className="mx-1">/</span>
              <span>{String(totalCards).padStart(2, '0')}</span>
            </div>
          </div>

          <button
            className="highlights-nav-btn"
            aria-label="Next card"
            onClick={goNext}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>


    </div>
  );
}

export function MobileHomeView() {
  const { events, worshipVideos, flipCardConfig, announcements, sermons, prayerRequests, getVisibleGalleryAlbums, systemSettings, liveStreams, broadcasts, campuses } = useAdminData();
  const { session, getSessionMember, getEffectiveGroups, logout } = useAuth();

  const sessionMember = getSessionMember();
  const isApprovedMember = Boolean(
    session && sessionMember?.status !== 'pending' && sessionMember?.status !== 'rejected'
  );
  const effectiveGroups = sessionMember ? getEffectiveGroups(sessionMember) : [];
  const userGroups = effectiveGroups.length > 0 ? Array.from(new Set([...effectiveGroups])) : ['all'];
  const galleryAlbums = getVisibleGalleryAlbums('all', userGroups as string[]);
  
  const isAnyLive = streamsForKnownCampuses(liveStreams || [], campuses).some((stream) => stream.isLive);

  // Fallback verse if API fails
  const [verse, setVerse] = useState({
    text: "The Lord is my shepherd; I shall not want.",
    reference: "Psalm 23:1"
  });

  const [publicPrayers, setPublicPrayers] = useState<any[]>([]);

  React.useEffect(() => {
    fetch('/api/verses/today', { cache: 'no-store' })
      .then(res => res.json())
      .then(data => {
        if (data && data.text) setVerse(data);
      })
      .catch(console.error);

    fetch('/api/prayers')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) setPublicPrayers(data);
      })
      .catch(console.error);
  }, [isApprovedMember]);

  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [rsvpEvent, setRsvpEvent] = useState<ChurchEvent | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const rsvpId = params.get('rsvp') || params.get('event');
    if (!rsvpId || !events?.length) return;
    const cleanId = String(rsvpId).trim();
    const match = events.find((e: any) => e.id === cleanId || e._id === cleanId || String(e._id) === cleanId);
    if (match) setRsvpEvent(match);
  }, [events]);

  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingPrayerCount, setPendingPrayerCount] = useState(0);
  const [checkInCount, setCheckInCount] = useState(0);
  const [worshipNotifCount, setWorshipNotifCount] = useState(0);
  const [prayerNotifCount, setPrayerNotifCount] = useState(0);
  const [directAnnouncementNotifCount, setDirectAnnouncementNotifCount] = useState(0);
  const [contentNotifCount, setContentNotifCount] = useState(0);
  const [prayerReviewNotifCount, setPrayerReviewNotifCount] = useState(0);
  const rawNotifsRef = useRef<any[]>([]);

  // Active check-in sessions
  useEffect(() => {
    let isMounted = true;
    const fetchCheckIns = async () => {
      try {
        const now = new Date();
        const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        if (typeof window !== 'undefined' && localStorage.getItem('grace_visited_checkin') === todayKey) {
          if (isMounted) setCheckInCount(0);
          return;
        }

        const res = await fetch('/api/attendance/active?all=true');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && isMounted) {
            let checkedDates: Record<string, string> = {};
            try {
              checkedDates = JSON.parse(localStorage.getItem('grace_checked_sessions') || '{}');
            } catch {}
            const pending = data.filter((s: any) => {
              const sid = String(s._id || s.id);
              return !checkedDates[`${sid}::${todayKey}`];
            });
            setCheckInCount(pending.length);
          }
        }
      } catch {}
    };

    fetchCheckIns();
    const handleFocus = () => fetchCheckIns();
    window.addEventListener('focus', handleFocus);
    window.addEventListener('storage', handleFocus);
    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('storage', handleFocus);
    };
  }, []);

  const refreshNotificationCounts = useCallback((notifsList?: any[]) => {
    let dismissed: string[] = [];
    if (typeof window !== 'undefined') {
      try {
        dismissed = JSON.parse(localStorage.getItem('grace_dismissed_notifications') || '[]');
      } catch {
        dismissed = [];
      }
    }
    if (sessionMember?.dismissedNotificationIds?.length) {
      dismissed = Array.from(new Set([...dismissed, ...sessionMember.dismissedNotificationIds]));
    }
    setDismissedIds(dismissed);

    const registeredAt = session?.createdAt || sessionMember?.createdAt;
    const notifs = (notifsList || rawNotifsRef.current).filter((n: any) =>
      isPublishedAfterRegistration(n.publishedAt || n.createdAt, registeredAt)
    );
    if (Array.isArray(notifs)) {
      const isPending = session?.status === 'pending' || sessionMember?.status === 'pending';
      if (isPending) {
        setWorshipNotifCount(0);
        setPrayerNotifCount(0);
        setDirectAnnouncementNotifCount(0);
        setContentNotifCount(0);
        setPrayerReviewNotifCount(0);
        return;
      }

      const unreadWorship = notifs.filter((n: any) =>
        n.type === 'new_worship_video' &&
        !n.isRead &&
        !dismissed.includes(n._id) &&
        !dismissed.includes(`worship-${n.sourceId}`)
      ).length;
      const unreadPrayers = notifs.filter((n: any) =>
        n.type === 'new_prayer' &&
        !n.isRead &&
        !dismissed.includes(n._id) &&
        !dismissed.includes(`prayer-${n.sourceId}`)
      ).length;
      const unreadAnnounces = notifs.filter((n: any) =>
        (n.type === 'new_announcement' || n.type === 'recurring_announcement') &&
        !n.isRead &&
        !dismissed.includes(n._id) &&
        !dismissed.includes(`ann-${n.sourceId}`)
      ).length;

      const contentTypes = new Set(['new_note', 'new_event', 'event_reminder', 'new_sermon', 'new_gallery', 'live_now']);
      const unreadContent = notifs.filter((n: any) =>
        contentTypes.has(n.type) &&
        !n.isRead &&
        !dismissed.includes(n._id) &&
        !dismissed.includes(n.sourceId)
      ).length;
      const unreadPrayerReviews = notifs.filter((n: any) =>
        n.type === 'prayer_review' &&
        !n.isRead &&
        !dismissed.includes(n._id)
      ).length;

      setWorshipNotifCount(unreadWorship);
      setPrayerNotifCount(unreadPrayers);
      setDirectAnnouncementNotifCount(unreadAnnounces);
      setContentNotifCount(unreadContent);
      setPrayerReviewNotifCount(unreadPrayerReviews);
    }
  }, [sessionMember?.dismissedNotificationIds, session?.status, session?.createdAt, sessionMember?.status, sessionMember?.createdAt]);

  useEffect(() => {
    // Initial fetch of /api/notifications
    fetch('/api/notifications')
      .then(res => res.ok ? res.json() : [])
      .then((notifs: any[]) => {
        if (!Array.isArray(notifs)) return;
        rawNotifsRef.current = notifs;
        refreshNotificationCounts(notifs);
      })
      .catch(() => {});

    const canReviewMembers =
      session?.role === 'campus_leader' ||
      session?.role === 'admin' ||
      session?.role === 'super_admin' ||
      (session?.permissions || []).some((permission: string) => permission.startsWith('members:'));

    const loadPendingApprovals = () => {
      if (!canReviewMembers) return;
      let dismissed: string[] = [];
      try {
        dismissed = JSON.parse(localStorage.getItem('grace_dismissed_notifications') || '[]');
      } catch {}
      Promise.all([
        fetch('/api/admin/prayers').then(res => res.ok ? res.json() : []),
        fetch('/api/admin/users').then(res => res.ok ? res.json() : [])
      ]).then(([prayers, users]) => {
        let count = 0;
        let prCount = 0;
        if (Array.isArray(prayers)) {
          prCount = prayers.filter((p: any) =>
            p.status === 'pending' && !dismissed.includes(`pending-pr-${p._id || p.id}`)
          ).length;
          count += prCount;
        }
        if (Array.isArray(users)) {
          count += users.filter((u: any) =>
            u.status === 'pending' && !dismissed.includes(`pending-user-${u._id || u.id}`)
          ).length;
        }
        setPendingPrayerCount(prCount);
        setPendingCount(count);
      }).catch(() => { });
    };

    loadPendingApprovals();

    const onSync = () => {
      refreshNotificationCounts();
      loadPendingApprovals();
    };
    window.addEventListener('focus', onSync);
    window.addEventListener('storage', onSync);
    window.addEventListener('grace_notifications_dismissed_sync', onSync);
    return () => {
      window.removeEventListener('focus', onSync);
      window.removeEventListener('storage', onSync);
      window.removeEventListener('grace_notifications_dismissed_sync', onSync);
    };
  }, [session?.role, refreshNotificationCounts]);

  const announcementNotificationCount = React.useMemo(() => {
    if (session?.status === 'pending' || sessionMember?.status === 'pending') {
      return 0;
    }
    const now = new Date();
    const userCreatedAt = session?.createdAt
      ? new Date(session.createdAt)
      : (sessionMember?.createdAt ? new Date(sessionMember.createdAt) : null);

    if (!userCreatedAt) return 0;

    const activeAnnouncements = (announcements || []).filter(a => {
      if (dismissedIds.includes(`ann-${a.id}`)) return false;
      if (!isPublishedAfterRegistration(a.createdAt, userCreatedAt)) return false;
      if (a.endDate) {
        let exp: Date;
        if (a.endTime) {
          exp = new Date(`${a.endDate}T${a.endTime}`);
        } else {
          exp = new Date(`${a.endDate}T23:59:59`);
        }
        if (exp < now) return false;
      }
      return true;
    }).length;

    return Math.max(activeAnnouncements, directAnnouncementNotifCount);
  }, [announcements, dismissedIds, directAnnouncementNotifCount, session?.createdAt, session?.status, sessionMember?.createdAt, sessionMember?.status]);

  // Card badges show ONLY when there are active notifications for them in the notification bar
  const worshipNotificationCount = React.useMemo(() => {
    if (session?.status === 'pending' || sessionMember?.status === 'pending') return 0;
    return worshipNotifCount;
  }, [worshipNotifCount, session?.status, sessionMember?.status]);

  const prayerNotificationCount = React.useMemo(() => {
    if (session?.status === 'pending' || sessionMember?.status === 'pending') return 0;
    const canReviewPrayers = session?.role === 'campus_leader' || session?.role === 'admin' || session?.role === 'super_admin';
    const adminPending = canReviewPrayers ? pendingPrayerCount : 0;
    return prayerNotifCount + Math.max(adminPending, prayerReviewNotifCount);
  }, [prayerNotifCount, pendingPrayerCount, prayerReviewNotifCount, session?.role, session?.status, sessionMember?.status]);

  // Notification bar in the header reflects all unread notifications
  const unseenCount = React.useMemo(() => {
    if (session?.status === 'pending' || sessionMember?.status === 'pending') {
      return 0;
    }
    const canReviewMembers =
      session?.role === 'campus_leader' ||
      session?.role === 'admin' ||
      session?.role === 'super_admin' ||
      (session?.permissions || []).some((permission) => permission.startsWith('members:'));
    const adminUserPending = canReviewMembers ? Math.max(0, pendingCount - pendingPrayerCount) : 0;
    return announcementNotificationCount + worshipNotificationCount + prayerNotificationCount + contentNotifCount + checkInCount + adminUserPending;
  }, [announcementNotificationCount, worshipNotificationCount, prayerNotificationCount, contentNotifCount, checkInCount, session?.role, session?.permissions, session?.status, sessionMember?.status, pendingCount, pendingPrayerCount]);

  // Visit handlers that instantly dismiss notifications when user opens a card
  const handleVisitCheckIn = useCallback(() => {
    try {
      const now = new Date();
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      localStorage.setItem('grace_visited_checkin', todayKey);
      setCheckInCount(0);
    } catch {}
  }, []);

  const handleVisitPrayerWall = useCallback(() => {
    try {
      const prayerNotifs = rawNotifsRef.current.filter((n: any) => n.type === 'new_prayer');
      const idsToDismiss = prayerNotifs.flatMap((n: any) => [n._id, n.sourceId ? `prayer-${n.sourceId}` : null]).filter(Boolean) as string[];
      const current: string[] = JSON.parse(localStorage.getItem('grace_dismissed_notifications') || '[]');
      const updated = Array.from(new Set([...current, ...idsToDismiss]));
      localStorage.setItem('grace_dismissed_notifications', JSON.stringify(updated));
      localStorage.setItem('grace_visited_prayer_wall', String(Date.now()));
      setDismissedIds(updated);
      setPrayerNotifCount(0);
      setPendingPrayerCount(0);
      if (idsToDismiss.length > 0) {
        fetch('/api/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: idsToDismiss })
        }).catch(() => {});
      }
    } catch {}
  }, []);

  const handleVisitWorship = useCallback(() => {
    try {
      const worshipNotifs = rawNotifsRef.current.filter((n: any) => n.type === 'new_worship_video');
      const idsToDismiss = worshipNotifs.flatMap((n: any) => [n._id, n.sourceId ? `worship-${n.sourceId}` : null]).filter(Boolean) as string[];
      const current: string[] = JSON.parse(localStorage.getItem('grace_dismissed_notifications') || '[]');
      const updated = Array.from(new Set([...current, ...idsToDismiss]));
      localStorage.setItem('grace_dismissed_notifications', JSON.stringify(updated));
      localStorage.setItem('grace_visited_worship', String(Date.now()));
      setDismissedIds(updated);
      setWorshipNotifCount(0);
      if (idsToDismiss.length > 0) {
        fetch('/api/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: idsToDismiss })
        }).catch(() => {});
      }
    } catch {}
  }, []);

  const handleVisitAnnouncements = useCallback(() => {
    try {
      const annNotifs = rawNotifsRef.current.filter((n: any) => n.type === 'new_announcement' || n.type === 'recurring_announcement');
      const notifIds = annNotifs.flatMap((n: any) => [n._id, n.sourceId ? `ann-${n.sourceId}` : null]).filter(Boolean) as string[];
      const adminAnnIds = (announcements || []).map(a => `ann-${a.id}`);
      const idsToDismiss = Array.from(new Set([...notifIds, ...adminAnnIds]));
      const current: string[] = JSON.parse(localStorage.getItem('grace_dismissed_notifications') || '[]');
      const updated = Array.from(new Set([...current, ...idsToDismiss]));
      localStorage.setItem('grace_dismissed_notifications', JSON.stringify(updated));
      localStorage.setItem('grace_visited_announcements', String(Date.now()));
      setDismissedIds(updated);
      setDirectAnnouncementNotifCount(0);
      if (idsToDismiss.length > 0) {
        fetch('/api/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: idsToDismiss })
        }).catch(() => {});
      }
    } catch {}
  }, [announcements]);
  const [albumCovers, setAlbumCovers] = useState<Record<string, string>>({});

  const sortedGalleryAlbums = useMemo(() => {
    return [...galleryAlbums].sort((a, b) => {
      const timeA = getAlbumTimestamp(a);
      const timeB = getAlbumTimestamp(b);
      if (timeA !== timeB) return timeB - timeA;
      return (b.sortOrder ?? 0) - (a.sortOrder ?? 0);
    });
  }, [galleryAlbums]);

  const fetchedAlbums = React.useRef<Set<string>>(new Set());

  useEffect(() => {
    const fetchCovers = async () => {
      let changed = false;
      const newCovers: Record<string, string> = {};

      // Seed immediately from server-stored covers or YouTube video thumbnails
      for (const album of sortedGalleryAlbums.slice(0, 6)) {
        if (album.coverImage && !fetchedAlbums.current.has(album.id)) {
          fetchedAlbums.current.add(album.id);
          newCovers[album.id] = album.coverImage;
          changed = true;
        } else if (!album.coverImage && !fetchedAlbums.current.has(album.id)) {
          const ytId = extractYoutubeVideoId(album.videoUrl || album.url);
          if (ytId) {
            fetchedAlbums.current.add(album.id);
            newCovers[album.id] = youtubeThumbnailUrl(ytId);
          changed = true;
          }
        }
      }

      // Only scrape Google Photos for albums missing a stored cover, then persist it
      for (const album of sortedGalleryAlbums.slice(0, 6)) {
        if (!fetchedAlbums.current.has(album.id) && album.url && !album.coverImage) {
          const ytId = extractYoutubeVideoId(album.videoUrl || album.url);
          if (ytId) continue;
          fetchedAlbums.current.add(album.id);
          try {
            const res = await fetch(
              `/api/gallery/photos?url=${encodeURIComponent(album.url)}&albumId=${encodeURIComponent(album.id)}&persistCover=1`
            );
            if (res.ok) {
              const data = await res.json();
              if (data.coverImage || (data.photos && data.photos.length > 0)) {
                newCovers[album.id] = data.coverImage || data.photos[0].src;
                changed = true;
              }
            }
          } catch (err) { }
        }
      }

      if (changed) setAlbumCovers(prev => ({ ...prev, ...newCovers }));
    };

    if (sortedGalleryAlbums.length > 0) {
      fetchCovers();
    }
  }, [sortedGalleryAlbums]);

  const publishedHighlights = contentToHighlightItems({
    events,
    announcements,
    sermons,
    worshipVideos,
    notes: broadcasts || [],
    galleryAlbums,
  });
  const campusId = sessionMember ? (audienceCampusId(sessionMember) || 'main') : 'main';
  const role = session?.role;
  const flipItems = mergeHighlightItems(flipCardConfig.items || [], publishedHighlights).filter(
    (item) => isManualHighlightVisible(item, campusId, userGroups as string[], role),
  );

  const getDisplayDetails = (item: FlipCardItem) => {
    let displayTitle = item.title || '';
    let displayDesc = item.description || '';
    let displayBtn = item.buttonText || 'Read More';
    let displayLink = item.buttonLink || '#';
    let thumbnail: string | undefined = undefined;
    let isVideo = false;
    let mediaType: 'video' | 'photo' | 'event' | undefined = undefined;

    if (item.type === 'event') {
      const event = events.find(e => e.id === item.itemId);
      if (event) {
        displayTitle = event.title;
        displayDesc = event.description || '';
        displayLink = `/events`;
        displayBtn = 'View Event';
        thumbnail = event.image || undefined;
        mediaType = 'event';
      }
    } else if (item.type === 'announcement') {
      const ann = announcements.find(a => a.id === item.itemId);
      if (ann) {
        displayTitle = ann.title;
        displayDesc = ann.content;
        displayLink = `/announcements`;
        displayBtn = 'Read Announcement';
        thumbnail = ann.image || undefined;
      }
    } else if (item.type === 'sermon') {
      const sermon = sermons.find(s => s.id === item.itemId);
      if (sermon) {
        displayTitle = sermon.title;
        displayDesc = `${sermon.pastor} - ${new Date(sermon.date).toLocaleDateString()}`;
        displayLink = sermonWatchHref(sermon);
        displayBtn = 'Watch Sermon';
        if (sermon.videoId) {
          thumbnail = youtubeThumbnailUrl(sermon.videoId);
          isVideo = true;
          mediaType = 'video';
        }
      }
    } else if (item.type === 'worship_video') {
      const video = worshipVideos.find(v => v.id === item.itemId);
      if (video) {
        displayTitle = video.title;
        displayDesc = video.artist ? `By ${video.artist}` : 'Join us in worship';
        displayLink = `https://youtube.com/watch?v=${video.videoId}`;
        displayBtn = 'Watch Video';
        if (video.videoId) {
          thumbnail = youtubeThumbnailUrl(video.videoId);
          isVideo = true;
          mediaType = 'video';
        }
      }
    } else if (item.type === 'gallery') {
      const album = (sortedGalleryAlbums || []).find(a => a.id === item.itemId || a._id === item.itemId);
      if (album) {
        const ytId = extractYoutubeVideoId(album.videoUrl || album.url);
        const albumIsVideo = album.mediaType === 'videos' || Boolean(album.videoUrl) || Boolean(ytId);
        displayTitle = album.title;
        displayDesc = album.description || (albumIsVideo ? 'Watch video in gallery' : 'View photos in gallery');
        displayLink = `/gallery?album=${album.id}`;
        displayBtn = albumIsVideo ? 'Watch Video' : 'View Photos';
        thumbnail = album.coverImage || albumCovers[album.id] || (ytId ? youtubeThumbnailUrl(ytId) : undefined);
        isVideo = albumIsVideo;
        mediaType = albumIsVideo ? 'video' : 'photo';
      }
    } else if (item.type === 'note') {
      const note = (broadcasts || []).find((b: any) => b.id === item.itemId);
      if (note) {
        displayTitle = note.title;
        displayDesc = note.description || '';
        displayLink = `/broadcasts`;
        displayBtn = 'Open Note';
      }
    } else if (item.type === 'prayer') {
      const prayer = prayerRequests.find(p => p.id === item.itemId);
      if (prayer) {
        displayTitle = prayer.title;
        displayDesc = prayer.content;
        displayLink = `/prayer-wall`;
        displayBtn = 'Pray With Us';
      }
    } else if (item.type === 'custom') {
      if (item.buttonLink?.includes('/gallery')) {
        const albumMatch = item.buttonLink.match(/album=([^&]+)/);
        const albumId = albumMatch?.[1];
        if (albumId) {
          const album = (sortedGalleryAlbums || []).find(a => a.id === albumId || a._id === albumId);
          if (album) {
            const ytId = extractYoutubeVideoId(album.videoUrl || album.url);
            isVideo = album.mediaType === 'videos' || Boolean(album.videoUrl) || Boolean(ytId);
            thumbnail = album.coverImage || albumCovers[album.id] || (ytId ? youtubeThumbnailUrl(ytId) : undefined);
            mediaType = isVideo ? 'video' : 'photo';
          }
        }
      } else if (item.buttonLink?.includes('/sermon')) {
        const sermonMatch = item.buttonLink.match(/sermon=([^&]+)/);
        const sermonId = sermonMatch?.[1];
        if (sermonId) {
          const sermon = sermons.find(s => s.id === sermonId);
          if (sermon?.videoId) {
            thumbnail = youtubeThumbnailUrl(sermon.videoId);
            isVideo = true;
            mediaType = 'video';
          }
        }
      }
    }

    return { displayTitle, displayDesc, displayBtn, displayLink, thumbnail, isVideo, mediaType };
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcomingEvents = events
    .filter(e => new Date(e.date) >= today)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .slice(0, 5);

  const recentWorship = worshipVideos.slice(0, 5);

  return (
    <React.Fragment>
      <div
        className="flex flex-col min-h-screen text-[#3A2D27] pb-20 desktop:pb-16 font-sans relative w-full overflow-x-hidden bg-transparent"
      >

        {/* 1. Header — slides away on scroll down; global status frost covers the notch */}
        <div
          className="h-[calc(4rem+env(safe-area-inset-top))] shrink-0 desktop:hidden"
          aria-hidden
        />
        <header className="fixed inset-x-0 top-0 z-50 pt-[env(safe-area-inset-top)] desktop:hidden">
          {/* Liquid Glass Background Layers */}
          <div 
            className="pointer-events-none absolute inset-0 overflow-hidden"
            style={{ boxShadow: "0 6px 6px rgba(0, 0, 0, 0.2), 0 0 20px rgba(0, 0, 0, 0.1)" }}
          >
            {/* Clean hardware-accelerated frosted glass */}
            <div 
              className="absolute inset-0 z-10" 
              style={{ 
                background: "rgba(250, 247, 242, 0.88)",
                backdropFilter: "blur(16px)",
                WebkitBackdropFilter: "blur(16px)",
              }} 
            />
            <div className="absolute inset-0 z-20 overflow-hidden border-b border-black/5" />
          </div>

          <div className="relative z-30 flex h-16 items-center justify-between px-4">
            <Link
              href="/notifications"
              className="relative w-10 h-10 rounded-full bg-[#FAF7F2] border border-[#E5D5C5] flex items-center justify-center text-[#8B2323] shadow-sm shrink-0"
              aria-label="Notifications"
            >
              <Bell className={`w-5 h-5 ${unseenCount > 0 ? 'animate-jiggle origin-top' : ''}`} />
              {unseenCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 bg-red-600 rounded-full border border-white flex items-center justify-center px-1 text-[9px] font-bold text-white leading-none">
                  {unseenCount > 99 ? '99+' : unseenCount}
                </span>
              )}
            </Link>

            {/* Center Wordmark Typography */}
            <Link
              href="/"
              className="absolute left-1/2 -translate-x-1/2 flex items-center justify-center active:opacity-75 transition-opacity"
              aria-label="Grace Connect"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/Grace_Connect_Minimalist_Wordmark-removebg-preview.png"
                alt="Grace Connect"
                className="h-14 w-auto max-w-[235px] object-contain dark:invert"
              />
            </Link>

            {session ? (
              <ProfileSwitcher variant="avatar" className="shrink-0" />
            ) : (
              <Link
                href="/login"
                className="w-10 h-10 rounded-full bg-[#721515] flex items-center justify-center text-white border border-[#E5D5C5] shadow-sm shrink-0"
                aria-label="Log In"
              >
                <User className="w-5 h-5" />
              </Link>
            )}
          </div>
        </header>

        <div className="px-4 pt-3 space-y-8 desktop:max-w-6xl desktop:mx-auto desktop:px-8 desktop:pt-28">
          <ViewRegistrationPassButton className="w-full border-[#8B2323]/30 text-[#8B2323]" />

          <div className="flex flex-col gap-8 desktop:grid desktop:grid-cols-2 desktop:gap-8 desktop:items-start">
          {/* 2. Hero Card */}
          <div className="order-1 rounded-[2.5rem] bg-[#5C1111] text-white overflow-hidden shadow-xl relative desktop:col-start-1 desktop:row-start-1">
            {/* Background Logo */}
            <img src="/logo3.png" alt="" className="absolute top-0 right-0 w-56 h-56 object-contain opacity-60 pointer-events-none mix-blend-overlay" />

            <div className="relative z-10 p-8 space-y-6">
              <div className="space-y-3">
                <p className="text-white/80 text-sm font-medium">Welcome to</p>
                <h2 className="text-5xl font-serif font-bold leading-tight tracking-tight">
                  Grace <br />Community
                </h2>
              </div>

              <div className="flex gap-3 pt-2">
                <Button asChild className="flex-1 bg-[#8B2323] hover:bg-[#721515] active:scale-95 active:bg-[#5a1010] transition-all text-white rounded-full py-6 font-semibold shadow-md px-1">
                  <Link href="/visit">
                    <span className="text-sm tracking-tight">Join Sunday</span>
                  </Link>
                </Button>
                {isAnyLive ? (
                  <Button asChild variant="default" className="flex-1 bg-red-600 hover:bg-red-700 active:scale-95 transition-all text-white font-bold rounded-full py-6 shadow-[0_4px_16px_rgba(239,68,68,0.4)] relative overflow-hidden group border-0 px-1">
                    <Link href="/live">
                      <div className="absolute inset-0 bg-gradient-to-r from-red-600/0 via-white/20 to-red-600/0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-in-out" />
                      <span className="text-sm tracking-tight font-bold z-10 relative">LIVE NOW</span>
                      <div className="relative flex items-center justify-center w-3 h-3 shrink-0 z-10">
                        <span className="absolute w-3 h-3 bg-red-300 rounded-full animate-ping" />
                        <span className="relative w-3 h-3 bg-red-500 rounded-full shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
                      </div>
                    </Link>
                  </Button>
                ) : (
                  <Button asChild className="flex-1 bg-[#8B2323] hover:bg-[#721515] active:scale-95 active:bg-[#5a1010] transition-all text-white rounded-full py-6 font-semibold shadow-md px-1">
                    <Link href="/live">
                      <span className="text-sm tracking-tight">Watch Live</span>
                    </Link>
                  </Button>
                )}
              </div>
            </div>

            <div className="relative z-10 grid grid-cols-3 border-t border-white/10 bg-black/20">
              <div className="p-5 text-center border-r border-white/10">
                <div className="text-2xl font-bold font-sans"><AnimatedNumber end={systemSettings?.statsMembers || 2500} delay={2600} /></div>
                <div className="text-[11px] text-white/80 uppercase tracking-wide font-semibold mt-1">Members</div>
              </div>
              <div className="p-5 text-center border-r border-white/10">
                <div className="text-2xl font-bold font-sans"><AnimatedNumber end={systemSettings?.statsGroups || 25} delay={2600} suffix="+" /></div>
                <div className="text-[11px] text-white/80 uppercase tracking-wide font-semibold mt-1">Groups</div>
              </div>
              <div className="p-5 text-center">
                <div className="text-2xl font-bold font-sans"><AnimatedNumber end={systemSettings?.statsYears || 15} delay={2600} /></div>
                <div className="text-[11px] text-white/80 uppercase tracking-wide font-semibold mt-1">Yrs Serving</div>
              </div>
            </div>
          </div>

          {/* 3. Quick Actions */}
          <div className="order-2 grid grid-cols-5 gap-1.5 px-1 desktop:order-3 desktop:col-span-2 desktop:gap-6 desktop:max-w-3xl desktop:mx-auto desktop:w-full">
            <Link href="/check-in" onClick={handleVisitCheckIn} className="flex flex-col items-center gap-2">
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F3EAE1] flex items-center justify-center text-[#8B2323] border border-[#E5D5C5] shadow-sm">
                <MapPin className="w-5 h-5 sm:w-6 sm:h-6" />
                {checkInCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-600 rounded-full border-2 border-[#FAF7F2] flex items-center justify-center px-1 text-[10px] font-bold text-white leading-none shadow-sm animate-in fade-in zoom-in duration-200">
                    {checkInCount > 99 ? '99+' : checkInCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-bold text-[#594536] whitespace-nowrap">Check-In</span>
            </Link>
            <Link href="/prayer-wall" onClick={handleVisitPrayerWall} className="flex flex-col items-center gap-2">
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F3EAE1] flex items-center justify-center text-[#8B2323] border border-[#E5D5C5] shadow-sm">
                <Heart className="w-5 h-5 sm:w-6 sm:h-6" />
                {prayerNotificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-600 rounded-full border-2 border-[#FAF7F2] flex items-center justify-center px-1 text-[10px] font-bold text-white leading-none shadow-sm animate-in fade-in zoom-in duration-200">
                    {prayerNotificationCount > 99 ? '99+' : prayerNotificationCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-bold text-[#594536] whitespace-nowrap text-center">Prayer</span>
            </Link>
            <Link href="/music" onClick={handleVisitWorship} className="flex flex-col items-center gap-2">
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F3EAE1] flex items-center justify-center text-[#8B2323] border border-[#E5D5C5] shadow-sm">
                <Music className="w-5 h-5 sm:w-6 sm:h-6" />
                {worshipNotificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-600 rounded-full border-2 border-[#FAF7F2] flex items-center justify-center px-1 text-[10px] font-bold text-white leading-none shadow-sm animate-in fade-in zoom-in duration-200">
                    {worshipNotificationCount > 99 ? '99+' : worshipNotificationCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-bold text-[#594536] whitespace-nowrap">Worship</span>
            </Link>
            <Link href="/broadcasts" className="flex flex-col items-center gap-2">
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F3EAE1] flex items-center justify-center text-[#8B2323] border border-[#E5D5C5] shadow-sm">
                <FileText className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <span className="text-[11px] font-bold text-[#594536] whitespace-nowrap">Notes</span>
            </Link>
            <Link href="/announcements" onClick={handleVisitAnnouncements} className="flex flex-col items-center gap-2">
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F3EAE1] flex items-center justify-center text-[#8B2323] border border-[#E5D5C5] shadow-sm">
                <Megaphone className="w-5 h-5 sm:w-6 sm:h-6" />
                {announcementNotificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-600 rounded-full border-2 border-[#FAF7F2] flex items-center justify-center px-1 text-[10px] font-bold text-white leading-none shadow-sm animate-in fade-in zoom-in duration-200">
                    {announcementNotificationCount > 99 ? '99+' : announcementNotificationCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-bold text-[#594536] whitespace-nowrap">News</span>
            </Link>
            <Link href="/" className="hidden desktop:flex flex-col items-center gap-2">
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F3EAE1] flex items-center justify-center text-[#8B2323] border border-[#E5D5C5] shadow-sm">
                <Home className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <span className="text-[11px] font-bold text-[#594536] whitespace-nowrap">Home</span>
            </Link>
            <Link href="/sermons" className="hidden desktop:flex flex-col items-center gap-2">
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F3EAE1] flex items-center justify-center text-[#8B2323] border border-[#E5D5C5] shadow-sm">
                <PlayCircle className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <span className="text-[11px] font-bold text-[#594536] whitespace-nowrap">Sermons</span>
            </Link>
            <Link href="/search" className="hidden desktop:flex flex-col items-center gap-2">
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F3EAE1] flex items-center justify-center text-[#8B2323] border border-[#E5D5C5] shadow-sm">
                <Search className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <span className="text-[11px] font-bold text-[#594536] whitespace-nowrap">Search</span>
            </Link>
            <Link href="/library" className="hidden desktop:flex flex-col items-center gap-2">
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F3EAE1] flex items-center justify-center text-[#8B2323] border border-[#E5D5C5] shadow-sm">
                <BookOpen className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <span className="text-[11px] font-bold text-[#594536] whitespace-nowrap">Library</span>
            </Link>
            <Link href="/events" className="hidden desktop:flex flex-col items-center gap-2">
              <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#F3EAE1] flex items-center justify-center text-[#8B2323] border border-[#E5D5C5] shadow-sm">
                <CalendarHeart className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <span className="text-[11px] font-bold text-[#594536] whitespace-nowrap">Events</span>
            </Link>
          </div>

          {/* 4. Highlight Morphing Card Stack */}
          <div className="order-3 desktop:order-2 desktop:col-start-2 desktop:row-start-1">
          {(() => {
            // Build the card data array
            const allCards: { type: string; id: string; data: any; tag: string }[] = [
              { type: 'verse', id: 'verse-card', data: verse, tag: 'Daily Verse' }
            ];

            // Approved: Daily Verse + all admin-uploaded highlight cards
            // Guests and pending members: Daily Verse + Welcome to Grace
            if (isApprovedMember && flipCardConfig.isActive) {
              flipItems.forEach((item, idx) => {
                const tagMap: Record<string, string> = {
                  event: 'Event', announcement: 'News', sermon: 'Sermon',
                  worship_video: 'Worship', prayer: 'Prayer', note: 'Note', custom: 'Featured',
                  gallery: 'Gallery',
                };
                const details = getDisplayDetails(item);
                let tag = tagMap[item.type] || 'Highlight';
                if (item.type === 'gallery') {
                  tag = details.isVideo ? 'Video' : 'Photos';
                }
                allCards.push({
                  type: 'admin',
                  id: item.id || `admin-${idx}`,
                  data: item,
                  tag,
                });
              });
            } else if (!isApprovedMember) {
              allCards.push({
                type: 'admin',
                id: GUEST_HIGHLIGHT_CARD.id,
                data: GUEST_HIGHLIGHT_CARD,
                tag: 'Featured'
              });
              flipItems.filter(isGuestSermonHighlight).forEach((item, idx) => {
                const details = getDisplayDetails(item);
                const tag = item.type === 'gallery' ? (details.isVideo ? 'Video' : 'Photos') : 'Sermon';
                allCards.push({
                  type: 'admin',
                  id: item.id || `guest-${idx}`,
                  data: item,
                  tag,
                });
              });
            }

            const totalCards = allCards.length;

            // Empty state
            if (totalCards === 0) {
              return (
                <div className="py-10 text-center">
                  <div className="highlights-icon-tile mx-auto mb-3">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <p className="text-sm text-muted-foreground">No highlights at the moment.</p>
                </div>
              );
            }

            return (
              <HighlightsCardStack
                allCards={allCards}
                activeIdx={activeIdx}
                setActiveIdx={setActiveIdx}
                verse={verse}
                christianIcons={christianIcons}
                getDisplayDetails={getDisplayDetails}
              />
            );
          })()}
          </div>
          </div>

          {isApprovedMember ? (
            <>

              {/* Note Share */}
              <div className="-mx-4 mt-8">
                <div className="px-4">
                  <NoteShareSection />
                </div>
              </div>

              {/* Community Prayers Section */}
              <div className="mt-8">
                <div className="mb-4">
                  <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Community Prayers</h2>
                </div>
                
                {/* Prayer Wall CTA */}
                <div className="rounded-3xl bg-gradient-to-r from-[#8B2323] to-[#5C1111] p-5 text-white relative overflow-hidden mb-6">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl" />
                  <div className="absolute bottom-0 left-0 w-24 h-24 bg-black/20 rounded-full blur-xl" />

                  <div className="relative z-10 flex flex-col gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 shrink-0 bg-white/10 rounded-xl flex items-center justify-center backdrop-blur-sm shadow-inner">
                        <Heart className="w-6 h-6 text-white fill-white/20" />
                      </div>
                      <div>
                        <h3 className="text-2xl font-serif font-bold mb-0.5">Prayer Wall</h3>
                        <p className="text-white/80 text-xs leading-snug">
                          Let us know how we can pray and support you this week.
                        </p>
                      </div>
                    </div>

                    <Link href="/prayer-wall" className="w-full">
                      <Button variant="outline" className="w-full border-white/30 text-white hover:bg-white/10 bg-white/5 rounded-xl h-11 font-semibold border-2 text-sm">
                        Submit Prayer Request
                      </Button>
                    </Link>
                  </div>
                </div>

                {/* Recent Prayers */}
                {publicPrayers && publicPrayers.length > 0 && (
                  <>
                    <div className="flex flex-col gap-4">
                      {publicPrayers
                        .filter(p => p.status === 'approved' || p.status === undefined)
                        .slice(0, 3)
                        .map(prayer => (
                          <div key={prayer.id} className="w-full">
                            <PrayerCard prayer={prayer} session={session} />
                          </div>
                        ))
                      }
                    </div>
                    <div className="mt-4 flex justify-center">
                      <Link href="/prayer-wall" className="text-[#8B2323] text-sm font-bold flex items-center hover:underline">
                        See all <ChevronRight className="w-4 h-4 ml-1" />
                      </Link>
                    </div>
                  </>
                )}
              </div>

              {/* Announcements */}
              <div className="mt-8">
                <div className="mb-4">
                  <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Church Announcements</h2>
                </div>
                <div className="-mx-4">
                  <AnnouncementsSection preview={true} />
                </div>
              </div>

              {/* Events */}
              {upcomingEvents && upcomingEvents.length > 0 && (
                <div className="mt-8">
                  <div className="flex justify-between items-end mb-4">
                    <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Upcoming Events</h2>
                  <Link href="/events" className="text-[#8B2323] text-sm font-bold flex items-center">
                    See all <ChevronRight className="w-4 h-4 ml-1" />
                  </Link>
                </div>

                <div className="flex gap-4 overflow-x-auto pb-4 -mr-4 pr-4 snap-x no-scrollbar">
                  {upcomingEvents.map(event => {
                    const eventDate = new Date(event.date);
                    return (
                      <Component
                        key={event.id}
                        expanded={expandedEventId === event.id}
                        onToggle={() => setExpandedEventId(prev => prev === event.id ? null : event.id)}
                        expandDirection="both"
                        expandBehavior="replace"
                        initialDelay={0}
                        className="min-w-[280px] w-[280px] snap-start"
                      >
                        {({ isExpanded }) => (
                          <ExpandableTrigger>
                            <ExpandableCard
                              className="w-full relative rounded-3xl shadow-sm border transition-colors bg-[#FAF7F2] border-[#E5D5C5]"
                              collapsedSize={{ width: 280, height: 96 }}
                              expandedSize={{ width: 280, height: 200 }}
                              hoverToExpand={false}
                            >
                              <ExpandableCardHeader className={cn("p-4", isExpanded ? "pb-2" : "pb-4")}>
                                <motion.div layout className={cn("flex", isExpanded ? "flex-col" : "gap-4")}>
                                  {!isExpanded && (
                                    <motion.div layoutId={`date-wrapper-${event.id}`} className="flex flex-col items-center gap-2 shrink-0">
                                      <div className="w-16 h-16 rounded-2xl bg-[#FFF5F5] flex flex-col items-center justify-center border border-red-50">
                                        <motion.span layoutId={`date-num-${event.id}`} className="text-xl font-bold text-[#8B2323] leading-none">{eventDate.getDate()}</motion.span>
                                        <motion.span layoutId={`date-month-${event.id}`} className="text-xs font-bold text-[#8B2323] mt-1">{eventDate.toLocaleDateString('en-US', { month: 'short' })}</motion.span>
                                      </div>
                                    </motion.div>
                                  )}
                                  {isExpanded && (
                                    <motion.div layoutId={`date-wrapper-${event.id}`} className="mb-2">
                                      <p className="flex items-baseline gap-1 text-[#8B2323]">
                                        <motion.span layoutId={`date-num-${event.id}`} className="text-xl font-bold leading-none">{eventDate.getDate()}</motion.span>
                                        <motion.span layoutId={`date-month-${event.id}`} className="text-xs font-bold">{eventDate.toLocaleDateString('en-US', { month: 'short' })}</motion.span>
                                      </p>
                                    </motion.div>
                                  )}
                                  <motion.div layoutId={`title-container-${event.id}`} className={cn("flex flex-col justify-center", isExpanded ? "w-full" : "flex-1 pr-2")}>
                                    <div className="flex items-start justify-between gap-2 mb-1.5">
                                      <motion.h4 layoutId={`title-${event.id}`} className={cn("font-bold text-[#1A202C] leading-snug", isExpanded ? "text-sm" : "line-clamp-1 mb-2")}>{event.title}</motion.h4>
                                    </div>

                                    <motion.div layout className="space-y-1.5 text-xs text-[#7A6150]">
                                      <motion.div layoutId={`time-${event.id}`} className={cn("flex items-center", isExpanded ? "gap-1.5 font-medium" : "text-xs text-[#7A6150] font-medium")}>
                                        <Clock className={cn(isExpanded ? "w-3.5 h-3.5 shrink-0 text-[#8B2323]/70" : "w-3 h-3 mr-1.5")} />
                                        <span>
                                          {event.time}
                                          {event.endTime ? ` – ${event.endTime}` : ''}
                                        </span>
                                      </motion.div>
                                    </motion.div>
                                  </motion.div>
                                </motion.div>
                              </ExpandableCardHeader>
                              <ExpandableContent preset="fade">
                                <ExpandableCardContent className="p-4 pt-0">
                                  <div className="mt-2 space-y-2.5">
                                    {(() => {
                                      const label = event.location || 'Grace Community';
                                      const mapsOptions = {
                                        mapUrl: event.mapUrl,
                                        location: event.location,
                                        latitude: event.attendanceConfig?.latitude,
                                        longitude: event.attendanceConfig?.longitude,
                                      };
                                      const mapsHref = getMapsUrl(mapsOptions);
                                      if (!mapsHref) {
                                        return (
                                          <div className="flex items-center gap-1.5 text-[#7A6150]">
                                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                                            <span className="line-clamp-1 text-xs font-medium">{label}</span>
                                          </div>
                                        );
                                      }
                                      return (
                                        <div className="inline-flex min-w-0 max-w-full -space-x-px rounded-lg shadow-sm shadow-black/5" onClick={(e) => e.stopPropagation()}>
                                          <Button asChild variant="outline" className="flex-1 min-w-0 justify-start rounded-none shadow-none first:rounded-s-lg last:rounded-e-lg focus-visible:z-10 h-7 px-2 text-[11px] font-medium text-[#1A202C] border-[#E5D5C5] bg-white hover:bg-[#F3EAE1]">
                                            <a href={mapsHref} target="_blank" rel="noopener noreferrer" onClick={onOpenMaps(mapsOptions)}>
                                              <span className="truncate">{label}</span>
                                            </a>
                                          </Button>
                                          <Button asChild variant="outline" size="icon" className="rounded-none shadow-none first:rounded-s-lg last:rounded-e-lg focus-visible:z-10 h-7 w-7 shrink-0 border-[#E5D5C5] bg-white hover:bg-[#F3EAE1] p-0 [&_img]:!size-4">
                                            <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center" onClick={onOpenMaps(mapsOptions)}>
                                              <MapsPinIcon className="w-4 h-4" />
                                            </a>
                                          </Button>
                                        </div>
                                      );
                                    })()}

                                    <button
                                      type="button"
                                      className="w-full h-8 flex items-center justify-center text-xs rounded-xl bg-[#8B2323] hover:bg-[#721515] text-white font-semibold shadow-sm transition-colors"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setRsvpEvent(event);
                                      }}
                                    >
                                      RSVP <ArrowRight className="w-3.5 h-3.5 ml-1" />
                                    </button>
                                  </div>
                                </ExpandableCardContent>
                              </ExpandableContent>
                            </ExpandableCard>
                          </ExpandableTrigger>
                        )}
                      </Component>
                    );
                  })}
                </div>
              </div>
              )}

              {/* 5. Latest Sermons */}
              {sermons && sermons.length > 0 && (
                <div>
                  <div className="flex justify-between items-end mb-4">
                    <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Latest Sermons</h2>
                    <Link href="/sermons" className="text-[#8B2323] text-sm font-bold flex items-center">
                      See all <ChevronRight className="w-4 h-4 ml-1" />
                    </Link>
                  </div>

                  <div className="flex gap-4 overflow-x-auto pb-4 -mr-4 pr-4 snap-x no-scrollbar">
                    {sermons.slice(0, 5).map(sermon => (
                      <Link href={sermonWatchHref(sermon)} key={sermon.id} className="min-w-[280px] w-[280px] h-[160px] rounded-3xl overflow-hidden relative shadow-sm snap-start group block">
                        <img src={`https://img.youtube.com/vi/${sermon.videoId}/mqdefault.jpg`} alt={sermon.title} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-4">
                          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-red-600/90 backdrop-blur-sm text-white flex items-center justify-center pl-1 shadow-lg">
                            <Play className="w-5 h-5 fill-current" />
                          </div>
                          <span
                            title={sermon.pastor}
                            className="bg-white/20 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-1 rounded-full self-start mb-2 max-w-[150px] truncate block"
                          >
                            {truncateText(sermon.pastor, 18)}
                          </span>
                          <h4 className="text-white font-bold leading-tight line-clamp-1 text-sm">{sermon.title}</h4>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}



              {/* 6. Worship Focus */}
              {recentWorship && recentWorship.length > 0 && (
                <div>
                  <div className="flex justify-between items-end mb-4">
                    <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Worship Focus</h2>
                  <Link href="/music" className="text-[#8B2323] text-sm font-bold flex items-center">
                    See all <ChevronRight className="w-4 h-4 ml-1" />
                  </Link>
                </div>

                <div className="flex gap-4 overflow-x-auto pb-4 -mr-4 pr-4 snap-x no-scrollbar">
                  {recentWorship.map(video => (
                    <a href={`https://youtube.com/watch?v=${video.videoId}`} target="_blank" rel="noopener noreferrer" key={video.id} className="min-w-[280px] w-[280px] h-[160px] rounded-3xl overflow-hidden relative shadow-sm snap-start group block">
                      <img src={`https://img.youtube.com/vi/${video.videoId}/mqdefault.jpg`} alt={video.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-4">
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center pl-1 shadow-lg">
                          <Play className="w-5 h-5 fill-current" />
                        </div>
                        <h4 className="text-white font-bold leading-tight line-clamp-1 text-sm">{video.title}</h4>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
              )}



              {/* Gallery */}
              {sortedGalleryAlbums.length > 0 && (
                <div className="mt-8">
                  <div className="flex justify-between items-end mb-3">
                    <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Gallery</h2>
                    <Link href="/gallery" className="text-[#8B2323] text-sm font-bold flex items-center">
                      See all <ChevronRight className="w-4 h-4 ml-1" />
                    </Link>
                  </div>

                  <div className="flex gap-4 overflow-x-auto pb-4 -mr-4 pr-4 snap-x no-scrollbar">
                    {sortedGalleryAlbums.slice(0, 6).map(album => {
                      const ytId = extractYoutubeVideoId(album.videoUrl || album.url);
                      const cover = album.coverImage || albumCovers[album.id] || (ytId ? youtubeThumbnailUrl(ytId) : undefined);
                      const isVideo = album.mediaType === 'videos' || !!album.videoUrl || Boolean(ytId);

                      return (
                      <Link href={`/gallery?album=${album.id}`} key={album.id} className="min-w-[220px] w-[220px] h-[220px] rounded-3xl overflow-hidden relative shadow-sm snap-start group block">
                        {cover ? (
                          <img src={cover} alt={album.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        ) : (
                          <div className="w-full h-full bg-[#E5D5C5] flex items-center justify-center">
                            {isVideo ? <Film className="w-10 h-10 text-[#7A6150]/30" /> : <ImageIcon className="w-10 h-10 text-[#7A6150]/30" />}
                          </div>
                        )}

                        {/* Top-right Media Badge (only for videos) */}
                        {isVideo && (
                          <div className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-white border border-white/20 text-[10px] font-bold flex items-center gap-1 shadow-sm">
                            <Play className="w-2.5 h-2.5 fill-white" />
                            <span>Video</span>
                          </div>
                        )}

                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex flex-col justify-end p-4">
                          <h4 className="text-white font-bold leading-tight line-clamp-2 text-sm">{album.title}</h4>
                        </div>
                      </Link>
                      );
                    })}
                  </div>
                </div>
              )}


              {/* 8. Live Stream Widget */}
              <div className="mt-8">
                <div className="flex justify-between items-end mb-4">
                  <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Live Worship</h2>
                </div>
                <div className="-mx-4">
                  <LiveStreamSection variant="widget" />
                </div>
              </div>






              <div className="mt-8">
                <div className="mb-4">
                  <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Your Campus Location</h2>
                </div>
                <div className="-mx-4">
                  <CampusDetails />
                </div>
              </div>

            </>
          ) : (
            <>

              {/* 5. Latest Sermons */}
              {sermons && sermons.length > 0 && (
                <div>
                  <div className="flex justify-between items-end mb-4">
                    <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Latest Sermons</h2>
                    <Link href="/sermons" className="text-[#8B2323] text-sm font-bold flex items-center">
                      See all <ChevronRight className="w-4 h-4 ml-1" />
                    </Link>
                  </div>

                  <div className="flex gap-4 overflow-x-auto pb-4 -mr-4 pr-4 snap-x no-scrollbar">
                    {sermons.slice(0, 5).map(sermon => (
                      <Link href={sermonWatchHref(sermon)} key={sermon.id} className="min-w-[280px] w-[280px] h-[160px] rounded-3xl overflow-hidden relative shadow-sm snap-start group block">
                        <img src={`https://img.youtube.com/vi/${sermon.videoId}/mqdefault.jpg`} alt={sermon.title} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-4">
                          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-red-600/90 backdrop-blur-sm text-white flex items-center justify-center pl-1 shadow-lg">
                            <Play className="w-5 h-5 fill-current" />
                          </div>
                          <span
                            title={sermon.pastor}
                            className="bg-white/20 backdrop-blur-sm text-white text-[10px] font-bold px-2 py-1 rounded-full self-start mb-2 max-w-[150px] truncate block"
                          >
                            {truncateText(sermon.pastor, 18)}
                          </span>
                          <h4 className="text-white font-bold leading-tight line-clamp-1 text-sm">{sermon.title}</h4>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}



              {/* 6. Worship Focus */}
              {recentWorship && recentWorship.length > 0 && (
                <div>
                  <div className="flex justify-between items-end mb-4">
                    <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Worship Focus</h2>
                  <Link href="/music" className="text-[#8B2323] text-sm font-bold flex items-center">
                    See all <ChevronRight className="w-4 h-4 ml-1" />
                  </Link>
                </div>

                <div className="flex gap-4 overflow-x-auto pb-4 -mr-4 pr-4 snap-x no-scrollbar">
                  {recentWorship.map(video => (
                    <a href={`https://youtube.com/watch?v=${video.videoId}`} target="_blank" rel="noopener noreferrer" key={video.id} className="min-w-[280px] w-[280px] h-[160px] rounded-3xl overflow-hidden relative shadow-sm snap-start group block">
                      <img src={`https://img.youtube.com/vi/${video.videoId}/mqdefault.jpg`} alt={video.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-4">
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center pl-1 shadow-lg">
                          <Play className="w-5 h-5 fill-current" />
                        </div>
                        <h4 className="text-white font-bold leading-tight line-clamp-1 text-sm">{video.title}</h4>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
              )}



              {/* 8. Live Stream Widget */}
              <div className="mt-8">
                <div className="flex justify-between items-end mb-4">
                  <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Live Worship</h2>
                </div>
                <div className="-mx-4">
                  <LiveStreamSection variant="widget" />
                </div>
              </div>

              {sessionMember?.status === 'pending' && (
                <div className="mt-8 pb-4">
                  <PendingMemberEpass />
                </div>
              )}

              {sessionMember?.status !== 'pending' && (
              <div className="mt-8 -mx-4 px-4">
                <AuthGate
                  title="Community Features"
                  description="These features are exclusive to Grace Community members. Please sign in or register to access this content."
                  showBack={false}
                  variant="embed"
                >
                  <div className="flex flex-col space-y-8">
                    {/* 2. Announcements */}
                    <div className="mt-8">
                      <div className="mb-4">
                        <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Church Announcements</h2>
                      </div>
                      <div className="-mx-4">
                        <AnnouncementsSection preview={true} />
                      </div>
                    </div>


                    {/* 3. Upcoming Events */}
                    {upcomingEvents && upcomingEvents.length > 0 && (
                      <div>

                        <div className="flex justify-between items-end mb-4">
                          <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Upcoming Events</h2>
                        <Link href="/events" className="text-[#8B2323] text-sm font-bold flex items-center">
                          See all <ChevronRight className="w-4 h-4 ml-1" />
                        </Link>
                      </div>

                      <div className="flex gap-4 overflow-x-auto pb-4 -mr-4 pr-4 snap-x no-scrollbar">
                        {upcomingEvents.map(event => {
                          const eventDate = new Date(event.date);
                          return (
                            <Component
                              key={event.id}
                              expandDirection="both"
                              expandBehavior="replace"
                              initialDelay={0}
                              className="min-w-[280px] w-[280px] snap-start"
                            >
                              {({ isExpanded }) => (
                                <ExpandableTrigger>
                                  <ExpandableCard
                                    className="w-full relative rounded-3xl shadow-sm border transition-colors bg-[#FAF7F2] border-[#E5D5C5]"
                                    collapsedSize={{ width: 280, height: 96 }}
                                    expandedSize={{ width: 280, height: 216 }}
                                    hoverToExpand={false}
                                  >
                                    <ExpandableCardHeader className={cn("p-4", isExpanded ? "pb-2" : "pb-4")}>
                                      <div className={cn("flex", isExpanded ? "flex-col" : "gap-4")}>
                                        {!isExpanded && (
                                          <motion.div layoutId={`date-block-${event.id}`} className="flex flex-col items-center gap-2 shrink-0">
                                            <div className="w-16 h-16 rounded-2xl bg-[#FFF5F5] flex flex-col items-center justify-center border border-red-50">
                                              <span className="text-xl font-bold text-[#8B2323] leading-none">{eventDate.getDate()}</span>
                                              <span className="text-xs font-bold text-[#8B2323] mt-1">{eventDate.toLocaleDateString('en-US', { month: 'short' })}</span>
                                            </div>
                                          </motion.div>
                                        )}
                                        {isExpanded && (
                                          <motion.div layoutId={`date-text-${event.id}`} className="mb-1">
                                            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8B2323]/80">
                                              {eventDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                                            </p>
                                          </motion.div>
                                        )}
                                        <motion.div layoutId={`title-container-${event.id}`} className={cn("flex flex-col justify-center", isExpanded ? "w-full" : "flex-1 pr-2")}>
                                          <div className="flex items-start justify-between gap-2 mb-1.5">
                                            <h4 className={cn("font-bold text-[#1A202C] leading-snug", isExpanded ? "text-sm" : "line-clamp-1 mb-2")}>{event.title}</h4>
                                            {isExpanded && (
                                              <Badge variant="outline" className="shrink-0 text-[9px] px-2 py-0 font-semibold border border-[#E5D5C5] bg-[#FFF5F5] text-[#8B2323]">
                                                Upcoming
                                              </Badge>
                                            )}
                                          </div>
                                          {isExpanded && event.category && (
                                            <div className="flex flex-wrap items-center gap-1.5 mb-2">
                                              <Badge variant="outline" className="bg-[#FFF5F5] text-[#8B2323] border-[#8B2323]/30 text-[9px] px-1.5 py-0">
                                                {event.category}
                                              </Badge>
                                            </div>
                                          )}
                                          <div className="space-y-1.5 text-xs text-[#7A6150]">
                                            <div className={cn("flex items-center", isExpanded ? "gap-1.5 font-medium" : "text-xs text-[#7A6150] font-medium")}>
                                              <Clock className={cn(isExpanded ? "w-3.5 h-3.5 shrink-0 text-[#8B2323]/70" : "w-3 h-3 mr-1.5")} />
                                              <span>
                                                {event.time}
                                                {isExpanded && event.endTime ? ` – ${event.endTime}` : ''}
                                              </span>
                                            </div>
                                          </div>
                                        </motion.div>
                                      </div>
                                    </ExpandableCardHeader>
                                    <ExpandableContent preset="fade">
                                      <ExpandableCardContent className="p-4 pt-0">
                                        <div className="mt-2 space-y-2.5">
                                          {(() => {
                                            const label = event.location || 'Grace Community';
                                            const mapsOptions = {
                                              mapUrl: event.mapUrl,
                                              location: event.location,
                                              latitude: event.attendanceConfig?.latitude,
                                              longitude: event.attendanceConfig?.longitude,
                                            };
                                            const mapsHref = getMapsUrl(mapsOptions);
                                            if (!mapsHref) {
                                              return <span className="line-clamp-1 text-xs font-medium text-[#7A6150]">{label}</span>;
                                            }
                                            return (
                                              <div className="inline-flex min-w-0 max-w-full -space-x-px rounded-lg shadow-sm shadow-black/5" onClick={(e) => e.stopPropagation()}>
                                                <Button asChild variant="outline" className="flex-1 min-w-0 justify-start rounded-none shadow-none first:rounded-s-lg last:rounded-e-lg focus-visible:z-10 h-7 px-2 text-[11px] font-medium text-[#1A202C] border-[#E5D5C5] bg-white hover:bg-[#F3EAE1]">
                                                  <a href={mapsHref} target="_blank" rel="noopener noreferrer" onClick={onOpenMaps(mapsOptions)}>
                                                    <span className="truncate">{label}</span>
                                                  </a>
                                                </Button>
                                                <Button asChild variant="outline" size="icon" className="rounded-none shadow-none first:rounded-s-lg last:rounded-e-lg focus-visible:z-10 h-7 w-7 shrink-0 border-[#E5D5C5] bg-white hover:bg-[#F3EAE1] p-0 [&_img]:!size-4">
                                                  <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center" onClick={onOpenMaps(mapsOptions)}>
                                                    <MapsPinIcon className="w-4 h-4" />
                                                  </a>
                                                </Button>
                                              </div>
                                            );
                                          })()}

                                          <button
                                            type="button"
                                            className="w-full h-8 flex items-center justify-center text-xs rounded-xl bg-[#8B2323] hover:bg-[#721515] text-white font-semibold shadow-sm transition-colors"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setRsvpEvent(event);
                                            }}
                                          >
                                            RSVP <ArrowRight className="w-3.5 h-3.5 ml-1" />
                                          </button>
                                        </div>
                                      </ExpandableCardContent>
                                    </ExpandableContent>
                                  </ExpandableCard>
                                </ExpandableTrigger>
                              )}
                            </Component>
                          );
                        })}
                      </div>

                    </div>
                    )}


                    {/* Community Prayers Section */}
                    <div className="mt-8">
                      <div className="mb-4">
                        <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Community Prayers</h2>
                      </div>

                      {/* Prayer Wall CTA */}
                      <div className="rounded-3xl bg-gradient-to-r from-[#8B2323] to-[#5C1111] p-5 text-white relative overflow-hidden mb-6">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl" />
                        <div className="absolute bottom-0 left-0 w-24 h-24 bg-black/20 rounded-full blur-xl" />

                        <div className="relative z-10 flex flex-col gap-4">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 shrink-0 bg-white/10 rounded-xl flex items-center justify-center backdrop-blur-sm shadow-inner">
                              <Heart className="w-6 h-6 text-white fill-white/20" />
                            </div>
                            <div>
                              <h3 className="text-2xl font-serif font-bold mb-0.5">Prayer Wall</h3>
                              <p className="text-white/80 text-xs leading-snug">
                                Let us know how we can pray and support you this week.
                              </p>
                            </div>
                          </div>

                          <Link href="/prayer-wall" className="w-full">
                            <Button variant="outline" className="w-full border-white/30 text-white hover:bg-white/10 bg-white/5 rounded-xl h-11 font-semibold border-2 text-sm">
                              Submit Prayer Request <ArrowRightIcon className="w-4 h-4 ml-2" />
                            </Button>
                          </Link>
                        </div>
                      </div>

                      {/* Recent Prayers */}
                      {publicPrayers && publicPrayers.length > 0 && (
                        <>
                          <div className="flex flex-col gap-4">
                            {publicPrayers
                              .filter(p => p.status === 'approved' || p.status === undefined)
                              .slice(0, 3)
                              .map(prayer => (
                                <div key={prayer.id} className="w-full">
                                  <PrayerCard prayer={prayer} session={session} />
                                </div>
                              ))
                            }
                          </div>
                          <div className="mt-4 flex justify-center">
                            <Link href="/prayer-wall" className="text-[#8B2323] text-sm font-bold flex items-center hover:underline">
                              See all <ChevronRight className="w-4 h-4 ml-1" />
                            </Link>
                          </div>
                        </>
                      )}
                    </div>


                    {/* 7. Gallery */}
                    {sortedGalleryAlbums.length > 0 && (
                      <div className="mt-8">

                        <div className="flex justify-between items-end mb-3">
                          <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Gallery</h2>
                          <Link href="/gallery" className="text-[#8B2323] text-sm font-bold flex items-center">
                            See all <ChevronRight className="w-4 h-4 ml-1" />
                          </Link>
                        </div>

                        <div className="flex gap-4 overflow-x-auto pb-4 -mr-4 pr-4 snap-x no-scrollbar">
                          {sortedGalleryAlbums.slice(0, 6).map(album => {
                            const ytId = extractYoutubeVideoId(album.videoUrl || album.url);
                            const cover = album.coverImage || albumCovers[album.id] || (ytId ? youtubeThumbnailUrl(ytId) : undefined);
                            const isVideo = album.mediaType === 'videos' || !!album.videoUrl || Boolean(ytId);

                            return (
                            <Link href={`/gallery?album=${album.id}`} key={album.id} className="min-w-[220px] w-[220px] h-[220px] rounded-3xl overflow-hidden relative shadow-sm snap-start group block">
                              {cover ? (
                                <img src={cover} alt={album.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                              ) : (
                                <div className="w-full h-full bg-[#E5D5C5] flex items-center justify-center">
                                  {isVideo ? <Film className="w-10 h-10 text-[#7A6150]/30" /> : <ImageIcon className="w-10 h-10 text-[#7A6150]/30" />}
                                </div>
                              )}

                              {/* Top-right Media Badge (only for videos) */}
                              {isVideo && (
                                <div className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-white border border-white/20 text-[10px] font-bold flex items-center gap-1 shadow-sm">
                                  <Play className="w-2.5 h-2.5 fill-white" />
                                  <span>Video</span>
                                </div>
                              )}

                              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex flex-col justify-end p-4">
                                <h4 className="text-white font-bold leading-tight line-clamp-2 text-sm">{album.title}</h4>
                              </div>
                            </Link>
                            );
                          })}
                        </div>

                      </div>
                    )}


                    <div className="mt-8">
                      <div className="mb-4">
                        <h2 className="text-2xl font-serif font-bold text-[#1A202C] border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none">Your Campus Location</h2>
                      </div>
                      <div className="-mx-4">
                        <CampusDetails />
                      </div>
                    </div>


                  </div>
                </AuthGate>
              </div>
              )}


            </>
          )}</div>
      </div>
      {rsvpEvent && (
        <EventRSVPModal event={rsvpEvent} onClose={() => setRsvpEvent(null)} />
      )}
    </React.Fragment>
  );
}

function PrayerCard({ prayer, session }: { prayer: any, session: any }) {
  const [prayedCount, setPrayedCount] = useState(prayer.prayedCount || 0);
  const [hasPrayed, setHasPrayed] = useState(
    prayer.prayedBy && session && prayer.prayedBy.includes(session.memberId)
  );

  const handlePray = async () => {
    const next = !hasPrayed;
    setHasPrayed(next);
    setPrayedCount(prev => Math.max(0, prev + (next ? 1 : -1)));

    try {
      const res = await fetch(`/api/prayers/${prayer.id}/pray`, { method: 'POST' });

      if (!res.ok) {
        setHasPrayed(!next);
        setPrayedCount(prev => Math.max(0, prev + (next ? -1 : 1)));
        return;
      }

      const data = await res.json();
      setHasPrayed(Boolean(data.prayed));
        setPrayedCount(data.prayedCount);
    } catch (err) {
      setHasPrayed(!next);
      setPrayedCount(prev => Math.max(0, prev + (next ? -1 : 1)));
    }
  };

  return (
    <div className="bg-white rounded-3xl p-5 shadow-sm border border-[#F3EAE1]">
      <div className="flex justify-between items-start mb-2">
        <h4 className="font-bold text-[#1A202C] leading-tight">{prayer.title}</h4>
        <span className="text-[10px] text-[#7A6150] font-medium bg-[#F1E8DC] px-2 py-1 rounded-full whitespace-nowrap ml-2">
          {formatDateMonthTime(prayer.createdAt || Date.now())}
        </span>
      </div>
      <p className="text-[#7A6150] text-sm line-clamp-2 mb-3">{prayer.content}</p>

      <div className="flex items-center justify-between border-t border-[#F3EAE1] pt-3 mt-1">
        <div className="flex items-center text-xs font-semibold text-[#8B2323]">
          <User className="w-3.5 h-3.5 mr-1.5" />
          {prayer.authorName || 'Anonymous'}
        </div>

        <button
          onClick={handlePray}
          className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full transition-colors ${hasPrayed
            ? 'bg-[#FBE8E8] text-[#8B2323]'
            : 'bg-[#F3EAE1] text-[#7A6150] hover:bg-[#E5D5C5]'
            }`}
        >
          <Heart className={`w-3.5 h-3.5 ${hasPrayed ? 'fill-current' : ''}`} />
          {hasPrayed ? 'Prayed' : 'I Prayed'} • {prayedCount}
        </button>
      </div>
    </div>
  );
}

function ArrowRightIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}
