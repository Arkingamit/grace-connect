"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAdminData, type Event } from '@/lib/admin-data-context';
import { audienceCampusId } from '@/lib/audience-campus';
import { useAuth } from '@/lib/auth-context';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Calendar, Clock, MapPin, Users, ArrowRight, Building2, Images, X, Loader2, ExternalLink, ChevronLeft, CheckCircle2, QrCode } from 'lucide-react';
import { getMapsUrl, onOpenMaps } from '@/lib/maps';
import { MapsPinIcon } from '@/components/ui/maps-pin-icon';
import { EventMonthCalendar } from '@/components/ui/event-month-calendar';
import { AnimatedTicket } from '@/components/ui/ticket-confirmation-card';
import { CelebrationRibbon } from '@/components/ui/celebration-ribbon';
import {
  eventPassQrValue,
  eventTicketId,
  loadEventRegistrationPass,
  saveEventRegistrationPass,
  type EventRegistrationPass,
} from '@/lib/event-registration-pass';
import { formatDDMMYYYY } from '@/lib/date-utils';
import { EVENT_FIELD_LIMITS, FIELD_LIMITS, clampEventResponses, eventAnswerLimit } from '@/lib/field-limits';
import { useKeyboardAwareDialogPosition } from '@/hooks/useKeyboardInset';
import { cn } from '@/lib/utils';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';

function EventLocationLink({
  location,
  mapUrl,
  latitude,
  longitude,
  className = '',
}: {
  location: string;
  mapUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  className?: string;
}) {
  const mapsOptions = { mapUrl, location, latitude, longitude };
  const href = getMapsUrl(mapsOptions);
  if (!href || !location?.trim()) {
    return <span className={`line-clamp-1 ${className}`}>{location || 'TBA'}</span>;
  }

  return (
    <div
      className={`inline-flex w-full min-w-0 max-w-full -space-x-px rounded-lg shadow-sm shadow-black/5 rtl:space-x-reverse ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <Button
        asChild
        variant="outline"
        className="flex-1 min-w-0 justify-start rounded-none shadow-none first:rounded-s-lg last:rounded-e-lg focus-visible:z-10 h-8 px-2.5 text-xs font-medium text-foreground border-border bg-background hover:bg-accent"
      >
        <a href={href} target="_blank" rel="noopener noreferrer" title="Open in Maps" onClick={onOpenMaps(mapsOptions)}>
          <span className="truncate">{location}</span>
        </a>
      </Button>
      <Button
        asChild
        variant="outline"
        size="icon"
        className="rounded-none shadow-none first:rounded-s-lg last:rounded-e-lg focus-visible:z-10 h-8 w-8 shrink-0 border-border bg-background hover:bg-accent p-0 [&_img]:!size-[18px]"
        aria-label="Open directions in Maps"
      >
        <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center" onClick={onOpenMaps(mapsOptions)}>
          <MapsPinIcon className="w-[18px] h-[18px]" />
        </a>
      </Button>
    </div>
  );
}

export const categoryColors: Record<string, string> = {
  Worship: "bg-primary/10 text-primary",
  Prayer: "bg-prayer/10 text-prayer",
  Youth: "bg-success/10 text-success",
  Study: "bg-accent/10 text-accent-foreground",
  Outreach: "bg-destructive/10 text-destructive",
  Fellowship: "bg-muted text-muted-foreground"
};

export const ticketColors: Record<string, string> = {
  Worship: "bg-primary text-primary-foreground",
  Prayer: "bg-prayer text-prayer-foreground",
  Youth: "bg-success text-success-foreground",
  Study: "bg-accent text-accent-foreground",
  Outreach: "bg-destructive text-destructive-foreground",
  Fellowship: "bg-secondary text-secondary-foreground"
};

const PREF_KEY = 'grace-user-prefs';

// ─── Event Photo Modal ──────────────────────────────────────────────────────
export function EventPhotoModal({ event, onClose }: { event: Event; onClose: () => void }) {
  const [photos, setPhotos] = useState<{ id: number; src: string; title: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPhoto, setSelectedPhoto] = useState<{ src: string; title: string } | null>(null);

  useEffect(() => {
    if (!event.googlePhotosUrl) return;

    const fetch5Photos = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/gallery/photos?url=${encodeURIComponent(event.googlePhotosUrl!)}`);
        const data = await res.json();
        if (data.photos) {
          setPhotos(data.photos.slice(0, 6));
        }
      } catch (err) {
        console.error('Failed to fetch event photos:', err);
      } finally {
        setLoading(false);
      }
    };

    fetch5Photos();
  }, [event.googlePhotosUrl]);

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-background rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div>
            <h3 className="font-bold text-lg">{event.title}</h3>
            <p className="text-sm text-muted-foreground">Event Photos</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Photos Grid */}
        <div className="p-5 overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <Loader2 className="w-10 h-10 text-primary animate-spin" />
              <p className="text-sm text-muted-foreground animate-pulse">Loading photos...</p>
            </div>
          ) : photos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <Images className="w-10 h-10 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">No photos could be loaded from this album.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  className="relative aspect-square rounded-xl overflow-hidden cursor-pointer group hover:ring-2 hover:ring-primary transition-all"
                  onClick={() => setSelectedPhoto(photo)}
                >
                  <img
                    src={photo.src}
                    alt={photo.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Showing {photos.length} preview photos</p>
          <a href={event.googlePhotosUrl} target="_blank" rel="noopener noreferrer">
            <Button size="sm" className="gap-2">
              View Full Album <ExternalLink className="w-3.5 h-3.5" />
            </Button>
          </a>
        </div>
      </div>

      {/* Lightbox for individual photo */}
      {selectedPhoto && (
        <div className="fixed inset-0 bg-black/90 z-[60] flex items-center justify-center p-4" onClick={() => setSelectedPhoto(null)}>
          <div className="relative max-w-4xl max-h-[90vh]">
            <Button
              variant="ghost"
              size="icon"
              className="absolute -top-12 right-0 text-white hover:bg-white/20"
              onClick={() => setSelectedPhoto(null)}
            >
              <X className="w-6 h-6" />
            </Button>
            <img src={selectedPhoto.src} alt={selectedPhoto.title} className="max-w-full max-h-[80vh] object-contain rounded-xl" />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Event RSVP Modal ───────────────────────────────────────────────────────
export function EventRSVPModal({ event, onClose }: { event: Event; onClose: () => void }) {
  const { addEventRegistration, updateEventRegistration, eventRegistrations, currentUser } = useAdminData();
  const { getSessionMember } = useAuth();
  const existingReg = currentUser ? eventRegistrations.find(r => r.eventId === event.id && r.userEmail === currentUser.email) : null;
  const [name, setName] = useState(currentUser?.name || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [responses, setResponses] = useState<Record<string, string | string[]>>({});

  useEffect(() => {
    if (existingReg) {
      setName(existingReg.userName);
      setEmail(existingReg.userEmail);
      if (existingReg.responses) setResponses(existingReg.responses);
    }
  }, [existingReg]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [viewingPass, setViewingPass] = useState(false);
  const [eventPass, setEventPass] = useState<EventRegistrationPass | null>(null);
  const dialogPosition = useKeyboardAwareDialogPosition(true);

  const isClosingRef = useRef(false);
  const hasPushedHistoryRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const safeClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    onCloseRef.current();
  }, []);

  useEffect(() => {
    // Push history state so mobile gesture back pops this modal without navigating away from the page
    if (typeof window !== "undefined") {
      window.history.pushState({ modal: "event-rsvp", eventId: event.id }, "");
      hasPushedHistoryRef.current = true;
    }

    const onPopState = () => {
      safeClose();
    };

    const onCloseOverlay = () => {
      safeClose();
    };

    window.addEventListener("popstate", onPopState);
    window.addEventListener("app:close-overlay", onCloseOverlay);

    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("app:close-overlay", onCloseOverlay);

      // If closed by button/submit rather than popstate, pop the history entry
      if (hasPushedHistoryRef.current && !isClosingRef.current) {
        if (typeof window !== "undefined" && window.history.state?.modal === "event-rsvp") {
          window.history.back();
        }
      }
    };
  }, [event.id, safeClose]);

  // Touch gesture back navigation: edge-swipe right or swipe-down to dismiss
  const touchStartRef = useRef<{ x: number; y: number; isEdge: boolean } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    const target = e.target as HTMLElement | null;
    if (target && ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName)) return;

    // Edge swipe from left (within 48px of left viewport edge)
    const isEdge = touch.clientX <= 48;
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      isEdge,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;

    // 1. Edge-swipe right to go back
    if (touchStartRef.current.isEdge && dx > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      touchStartRef.current = null;
      safeClose();
      return;
    }

    // 2. Swipe down from top of modal / header to dismiss
    const dialogEl = e.currentTarget as HTMLElement;
    if (dialogEl && dialogEl.scrollTop <= 0 && dy > 75 && Math.abs(dy) > Math.abs(dx) * 1.4) {
      touchStartRef.current = null;
      safeClose();
      return;
    }
  };

  const handleTouchEnd = () => {
    touchStartRef.current = null;
  };

  useEffect(() => {
    setEventPass(loadEventRegistrationPass(event.id));
  }, [event.id]);

  // Keep the focused RSVP field above the iOS/Android keyboard.
  useEffect(() => {
    const isField = (el: Element | null): el is HTMLElement => {
      if (!el) return false;
      const tag = (el as HTMLElement).tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    };

    const scrollFieldIntoView = (target: HTMLElement) => {
      window.setTimeout(() => {
        if (!target.isConnected) return;
        const dialog = target.closest('[role="dialog"]') as HTMLElement | null;
        if (dialog) {
          const dialogRect = dialog.getBoundingClientRect();
          const targetRect = target.getBoundingClientRect();
          // If the field is already comfortably visible, do not re-scroll or jolt
          const isVisible =
            targetRect.top >= dialogRect.top + 24 &&
            targetRect.bottom <= dialogRect.bottom - 24;
          if (isVisible) return;
        }
        target.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }, Capacitor.getPlatform() === "ios" ? 280 : 200);
    };

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!isField(target)) return;
      scrollFieldIntoView(target);
    };

    document.addEventListener("focusin", onFocusIn);

    const removals: Array<() => void> = [];
    if (Capacitor.isNativePlatform()) {
      Keyboard.addListener("keyboardDidShow", () => {
        const active = document.activeElement;
        if (isField(active)) scrollFieldIntoView(active);
      }).then((handle) => {
        removals.push(() => handle.remove());
      });
    }

    return () => {
      document.removeEventListener("focusin", onFocusIn);
      removals.forEach((remove) => remove());
    };
  }, []);

  const extraFieldsFromResponses = (resps: Record<string, string | string[]>) =>
    (event.formFields || []).map((field) => {
      const answer = resps[field.id];
      const value = Array.isArray(answer) ? answer.join(', ') : (answer || '—');
      return { label: field.label, value };
    });

  const buildAndSavePass = (resps: Record<string, string | string[]>) => {
    const member = getSessionMember();
    const pass: EventRegistrationPass = {
      eventId: event.id,
      eventTitle: event.title,
      location: event.location || 'TBA',
      eventDate: event.date,
      userName: name || currentUser?.name || member?.firstName || 'Member',
      userEmail: email || currentUser?.email || '',
      qrCode: eventPassQrValue(event.id, email || currentUser?.email || '', member?.qrCode),
      ticketId: eventTicketId(event.id),
      registeredAt: new Date().toISOString(),
      extraFields: extraFieldsFromResponses(resps),
    };
    saveEventRegistrationPass(pass);
    setEventPass(pass);
    return pass;
  };

  const handleCheckboxChange = (fieldId: string, optLabel: string, checked: boolean) => {
    setErrorMsg('');
    setFieldErrors(prev => ({ ...prev, [fieldId]: '' }));
    setResponses((prev) => {
      const current = (prev[fieldId] as string[]) || [];
      if (checked) {
        return { ...prev, [fieldId]: [...current, optLabel] };
      } else {
        return { ...prev, [fieldId]: current.filter((l) => l !== optLabel) };
      }
    });
  };

  const handleInputChange = (fieldId: string, value: string | string[], type?: string) => {
    setErrorMsg('');
    setFieldErrors(prev => ({ ...prev, [fieldId]: '' }));
    const max = eventAnswerLimit(type);
    const next = Array.isArray(value)
      ? value.map((item) => String(item).slice(0, max))
      : String(value).slice(0, max);
    setResponses(prev => ({ ...prev, [fieldId]: next }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFieldErrors({});

    let hasErrors = false;
    const newErrors: Record<string, string> = {};

    // Custom Validation
    if (event.formFields) {
      for (const field of event.formFields) {
        if (!field.required) continue;
        const answer = responses[field.id];
        if (answer === undefined || answer === '' || (Array.isArray(answer) && answer.length === 0)) {
          newErrors[field.id] = 'This is a required question';
          hasErrors = true;
        }
      }
    }

    if (hasErrors) {
      setFieldErrors(newErrors);
      setErrorMsg(`${Object.keys(newErrors).length} required field(s) need your attention.`);
      setTimeout(() => {
        const firstErrorId = Object.keys(newErrors)[0];
        const el = document.getElementById(`field-container-${firstErrorId}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
      return;
    }

    setSubmitting(true);
    setTimeout(async () => {
      try {
        const limitedResponses = clampEventResponses(responses, event.formFields);
        if (existingReg) {
          await updateEventRegistration(existingReg.id, {
            userName: name.slice(0, FIELD_LIMITS.name),
            userEmail: email.slice(0, FIELD_LIMITS.email),
            responses: limitedResponses,
          });
        } else {
          await addEventRegistration({
            eventId: event.id,
            userName: name.slice(0, FIELD_LIMITS.name),
            userEmail: email.slice(0, FIELD_LIMITS.email),
            responses: limitedResponses,
          });
        }
        buildAndSavePass(responses);
        setSubmitted(true);
      } catch (err) {
        // Error toast handled by hook
      } finally {
        setSubmitting(false);
      }
    }, 600);
  };

  if (submitted) {
    const pass = eventPass;
    if (!pass) return null;
    return (
      <>
        <CelebrationRibbon active />
        <Dialog open={true} onOpenChange={(open) => !open && safeClose()}>
          <DialogContent
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className="max-h-[90dvh] max-w-md overflow-y-auto border-0 bg-transparent p-0 shadow-none sm:rounded-2xl"
          >
            <DialogHeader className="sr-only">
              <DialogTitle>
                {existingReg ? 'Registration Updated!' : "You're Registered!"}
              </DialogTitle>
            </DialogHeader>
            <div className="flex flex-col items-center gap-3 px-2 py-4">
              <AnimatedTicket
                ticketId={pass.ticketId}
                date={new Date(pass.registeredAt)}
                cardHolder={pass.userName}
                barcodeValue={pass.qrCode}
                campusName={pass.location}
                email={pass.userEmail}
                eventTitle={pass.eventTitle}
                extraFields={pass.extraFields}
                statusLabel={existingReg ? 'Updated' : 'Registered'}
                celebrate={false}
              />
              <Button onClick={safeClose} className="w-full max-w-sm bg-[#8B2323] hover:bg-[#721515] text-white">
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <>
    <Dialog open={true} onOpenChange={(open) => !open && safeClose()}>
      <DialogContent
        data-keep-keyboard
        style={dialogPosition.style}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={cn(
          "min-w-0 overflow-x-hidden overflow-y-auto overscroll-contain",
          "max-w-xl w-[calc(100%-1.25rem)] p-4 gap-3 sm:p-6 sm:gap-4",
          "max-sm:w-[calc(100%-1rem)] max-sm:max-w-none max-sm:rounded-2xl",
          dialogPosition.lifted
            ? "max-sm:top-auto max-sm:translate-y-0 max-sm:max-h-none"
            : "max-sm:top-1/2 max-sm:-translate-y-1/2 max-h-[min(90dvh,90%)] max-sm:max-h-[min(92dvh,calc(100dvh-1rem))]",
        )}
      >
        <DialogHeader className="min-w-0 space-y-0 text-left">
          <DialogTitle className="pr-8 text-base sm:text-lg break-words text-left leading-snug">
            RSVP: {event.title}
          </DialogTitle>
        </DialogHeader>
        <div className="flex min-w-0 flex-col gap-2 rounded-xl bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground">
          <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
            <div className="flex min-w-0 items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{formatDDMMYYYY(event.date)}</span>
            </div>
            <div className="flex min-w-0 items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{event.time}</span>
            </div>
          </div>
          <div className="min-w-0 w-full">
            <EventLocationLink
              location={event.location}
              mapUrl={event.mapUrl}
              latitude={event.attendanceConfig?.latitude}
              longitude={event.attendanceConfig?.longitude}
            />
          </div>
        </div>

        {existingReg && !isEditing ? (
          <div className="min-w-0 space-y-4 sm:space-y-6">
            <div className="bg-success/10 text-success p-4 rounded-xl flex items-start gap-3 border border-success/20 min-w-0">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-semibold text-sm break-words">You have already filled the form for this event</p>
                {event.allowResponseEdits !== false ? (
                  <p className="text-xs mt-1 break-words">If you want to edit your responses, click the button below.</p>
                ) : (
                  <p className="text-xs mt-1 break-words">Your responses have been recorded and editing is closed.</p>
                )}
              </div>
            </div>

            <div className="min-w-0 space-y-4">
              <h4 className="font-semibold text-sm border-b pb-2">Your Information</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm min-w-0">
                <div className="min-w-0">
                  <p className="text-muted-foreground text-xs mb-1">Name</p>
                  <p className="font-medium break-words [overflow-wrap:anywhere]">{existingReg.userName}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground text-xs mb-1">Email</p>
                  <p className="font-medium break-words [overflow-wrap:anywhere]">{existingReg.userEmail}</p>
                </div>
              </div>
            </div>

            {event.formFields && event.formFields.length > 0 && (
              <div className="min-w-0 space-y-3 sm:space-y-4">
                <h4 className="font-semibold text-sm border-b pb-2">Your Responses</h4>
                <div className="space-y-3 min-w-0">
                  {event.formFields.map((field) => {
                    const answer = existingReg.responses?.[field.id];
                    const displayValue = Array.isArray(answer) ? answer.join(', ') : (answer || 'No response');
                    return (
                      <div key={field.id} className="min-w-0 text-sm p-3 bg-muted/20 rounded-lg border border-border">
                        <p className="text-muted-foreground text-xs mb-1 break-words">{field.label}</p>
                        <p className="font-medium break-words [overflow-wrap:anywhere]">{displayValue}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="pt-4 border-t border-border flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                className="w-full gap-2 border-[#8B2323]/30 text-[#8B2323]"
                onClick={() => {
                  if (!eventPass) {
                    setEventPass(buildAndSavePass(existingReg.responses || {}));
                  }
                  setViewingPass(true);
                }}
              >
                <QrCode className="w-4 h-4" />
                View confirmation card
              </Button>
              {event.allowResponseEdits !== false && (
                <Button onClick={() => setIsEditing(true)} className="w-full">Edit Registration</Button>
              )}
              <Button onClick={onClose} className="w-full" variant={event.allowResponseEdits !== false ? "outline" : "default"}>Close Window</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="min-w-0 space-y-4 sm:space-y-6">
            {/* Basic Info Removed - System uses currentUser data */}
            {/* Dynamic Forms */}
            {event.formFields && event.formFields.length > 0 && (
              <div className="min-w-0 space-y-4 sm:space-y-5">
                <h4 className="font-semibold text-sm border-b border-border pb-2">Event Questions</h4>
                {event.formFields.map((field) => {
                  const isError = !!fieldErrors[field.id];
                  return (
                    <div
                      key={field.id}
                      id={`field-container-${field.id}`}
                      className={cn(
                        "min-w-0 space-y-1.5 sm:space-y-3",
                        "sm:rounded-xl sm:border sm:p-4",
                        isError
                          ? "max-sm:rounded-lg max-sm:border max-sm:border-destructive max-sm:bg-destructive/5 max-sm:p-3 sm:border-destructive sm:bg-destructive/5"
                          : "sm:border-border sm:bg-muted/20",
                      )}
                    >
                      <div className="min-w-0">
                        <Label className="text-sm font-medium leading-snug break-words [overflow-wrap:anywhere]">
                          {field.label} {field.required && <span className="text-destructive">*</span>}
                        </Label>
                        {field.description && <p className="text-xs text-muted-foreground mt-0.5 break-words [overflow-wrap:anywhere]">{field.description}</p>}
                      </div>

                      {field.type === 'text' && (
                        <Input
                          value={(responses[field.id] as string) || ''}
                          maxLength={EVENT_FIELD_LIMITS.text}
                          onChange={e => handleInputChange(field.id, e.target.value, field.type)}
                          placeholder="Your answer"
                          className={cn('w-full min-w-0', isError && 'border-destructive focus-visible:ring-destructive')}
                        />
                      )}

                      {field.type === 'textarea' && (
                        <Textarea
                          value={(responses[field.id] as string) || ''}
                          maxLength={EVENT_FIELD_LIMITS.textarea}
                          onChange={e => handleInputChange(field.id, e.target.value, field.type)}
                          placeholder="Your answer"
                          rows={3}
                          className={cn('w-full min-w-0', isError && 'border-destructive focus-visible:ring-destructive')}
                        />
                      )}

                      {field.type === 'date' && (
                        <Input
                          type="date"
                          value={(responses[field.id] as string) || ''}
                          onChange={e => handleInputChange(field.id, e.target.value)}
                          className={cn('w-full min-w-0', isError && 'border-destructive focus-visible:ring-destructive')}
                        />
                      )}

                      {field.type === 'time' && (
                        <Input
                          type="time"
                          value={(responses[field.id] as string) || ''}
                          onChange={e => handleInputChange(field.id, e.target.value)}
                          className={cn('w-full min-w-0 sm:w-[150px]', isError && 'border-destructive focus-visible:ring-destructive')}
                        />
                      )}

                      {field.type === 'number' && (
                        <Input
                          type="number"
                          value={(responses[field.id] as string) || ''}
                          maxLength={EVENT_FIELD_LIMITS.number}
                          onChange={e => handleInputChange(field.id, e.target.value, field.type)}
                          className={cn('w-full min-w-0', isError && 'border-destructive focus-visible:ring-destructive')}
                          placeholder="0"
                        />
                      )}

                      {field.type === 'email' && (
                        <Input
                          type="email"
                          value={(responses[field.id] as string) || ''}
                          maxLength={EVENT_FIELD_LIMITS.email}
                          onChange={e => handleInputChange(field.id, e.target.value, field.type)}
                          className={cn('w-full min-w-0', isError && 'border-destructive focus-visible:ring-destructive')}
                          placeholder="email@example.com"
                        />
                      )}

                      {field.type === 'phone' && (
                        <Input
                          type="tel"
                          value={(responses[field.id] as string) || ''}
                          maxLength={EVENT_FIELD_LIMITS.phone}
                          onChange={e => handleInputChange(field.id, e.target.value, field.type)}
                          className={cn('w-full min-w-0', isError && 'border-destructive focus-visible:ring-destructive')}
                          placeholder="+1 (555) 000-0000"
                        />
                      )}

                      {field.type === 'select' && (
                        <Select
                          value={(responses[field.id] as string) || ''}
                          onValueChange={v => handleInputChange(field.id, v)}
                        >
                          <SelectTrigger className={cn('w-full min-w-0', isError && 'border-destructive focus:ring-destructive')}>
                            <SelectValue placeholder="Select an option" />
                          </SelectTrigger>
                          <SelectContent>
                            {(field.options || []).map(opt => (
                              <SelectItem key={opt.id} value={opt.label}>{opt.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}

                      {field.type === 'radio' && (
                        <RadioGroup
                          value={(responses[field.id] as string) || ''}
                          onValueChange={v => handleInputChange(field.id, v)}
                          className="space-y-1 mt-2 pl-1"
                        >
                          {(field.options || []).map(opt => (
                            <div key={opt.id} className="flex min-w-0 flex-wrap items-center gap-2">
                              <RadioGroupItem value={opt.label} id={`${field.id}-${opt.id}`} />
                              <Label htmlFor={`${field.id}-${opt.id}`} className="min-w-0 break-words font-normal cursor-pointer text-foreground">{opt.label}</Label>
                              {opt.label === 'Other' && (responses[field.id] === 'Other' || (responses[field.id] as string)?.startsWith('Other: ')) && (
                                <Input 
                                  className="h-7 w-full min-w-0 text-sm sm:ml-2 sm:w-auto sm:flex-1" 
                                  placeholder="Please specify..."
                                  maxLength={EVENT_FIELD_LIMITS.other}
                                  value={(responses[field.id] as string).replace('Other: ', '') === 'Other' ? '' : (responses[field.id] as string).replace('Other: ', '')}
                                  onChange={(e) => handleInputChange(field.id, `Other: ${e.target.value}`, 'other')}
                                  autoFocus
                                />
                              )}
                            </div>
                          ))}
                        </RadioGroup>
                      )}

                      {field.type === 'checkbox' && (
                        <div className="space-y-2 mt-2 pl-1">
                          {(field.options || []).map(opt => {
                            const isChecked = ((responses[field.id] as string[]) || []).includes(opt.label);
                            return (
                              <div key={opt.id} className="flex min-w-0 items-start space-x-2">
                                <Checkbox
                                  id={`${field.id}-${opt.id}`}
                                  checked={isChecked}
                                  onCheckedChange={(c) => handleCheckboxChange(field.id, opt.label, !!c)}
                                />
                                <Label htmlFor={`${field.id}-${opt.id}`} className="min-w-0 break-words font-normal cursor-pointer text-foreground">{opt.label}</Label>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {field.type === 'linear_scale' && (
                        <div className="pt-2">
                          <RadioGroup
                            value={(responses[field.id] as string) || ''}
                            onValueChange={v => handleInputChange(field.id, v)}
                            className="flex w-full min-w-0 items-start justify-between overflow-x-auto"
                          >
                            {Array.from({ length: (field.scaleMax || 5) - (field.scaleMin || 1) + 1 }).map((_, i) => {
                              const numVal = (field.scaleMin || 1) + i;
                              const val = String(numVal);
                              const isFirst = i === 0;
                              const isLast = i === ((field.scaleMax || 5) - (field.scaleMin || 1));
                              
                              // Get custom label for this specific step, falling back to min/max labels for legacy data
                              const stepLabel = field.scaleLabels?.[numVal] || (isFirst ? field.scaleMinLabel : isLast ? field.scaleMaxLabel : null);

                              return (
                                <div key={val} className="flex flex-col items-center gap-2 flex-1 px-1">
                                  <span className="text-xs font-medium">{val}</span>
                                  <RadioGroupItem value={val} id={`${field.id}-${val}`} />
                                  {stepLabel && (
                                    <span className="text-[10px] text-muted-foreground text-center leading-tight mt-1 break-words w-full">
                                      {stepLabel}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </RadioGroup>
                        </div>
                      )}

                      {isError && (
                        <div className="flex items-center gap-1.5 text-xs text-destructive mt-2 font-medium">
                          <X className="w-3.5 h-3.5" />
                          {fieldErrors[field.id]}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {errorMsg && (
              <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-md">
                {errorMsg}
              </div>
            )}

            <Button type="submit" className="h-11 w-full bg-primary sm:h-10" disabled={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {submitting 
                ? (existingReg ? 'Updating...' : 'Registering...') 
                : (existingReg ? 'Update Registration' : 'Confirm RSVP')}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
    {viewingPass && eventPass ? (
      <Dialog open={true} onOpenChange={setViewingPass}>
        <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto border-0 bg-transparent p-0 shadow-none sm:rounded-2xl">
          <DialogHeader className="sr-only">
            <DialogTitle>Registration confirmation</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3 px-2 py-4">
            <AnimatedTicket
              ticketId={eventPass.ticketId}
              date={new Date(eventPass.registeredAt)}
              cardHolder={eventPass.userName}
              barcodeValue={eventPass.qrCode}
              campusName={eventPass.location}
              email={eventPass.userEmail}
              eventTitle={eventPass.eventTitle}
              extraFields={eventPass.extraFields}
              statusLabel="Registered"
              celebrate={false}
            />
            <Button onClick={() => setViewingPass(false)} className="w-full max-w-sm">
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    ) : null}
    </>
  );
}

export const formatTime = (time: string) => {
  if (!time) return '';
  const [h, m] = time.split(':');
  const hour = parseInt(h);
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
};

export const getAvailabilityStatus = (registered: number, capacity: number) => {
  if (registered === 0) return { text: 'Open Registration', color: 'text-success' };
  const pct = (registered / capacity) * 100;
  if (pct >= 100) return { text: 'Full', color: 'text-destructive' };
  if (pct >= 90) return { text: 'Almost Full', color: 'text-accent' };
  if (pct >= 75) return { text: 'Filling Up', color: 'text-accent' };
  return { text: 'Available', color: 'text-success' };
};

// ─── Events Section ─────────────────────────────────────────────────────────


export function EventsSection({ variant = 'widget' }: { variant?: 'page' | 'widget' }) {
  if (variant === 'page') return <EventsPageLayout />;
  return <EventsWidgetLayout />;
}

function EventsWidgetLayout() {
  const { campuses, groups, getVisibleEvents } = useAdminData();
  const { getSessionMember, getEffectiveGroups } = useAuth();
  const [selectedCampus, setSelectedCampus] = useState('all');
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [albumEvent, setAlbumEvent] = useState<Event | null>(null);
  const [rsvpEvent, setRsvpEvent] = useState<Event | null>(null);

  // Load preferences
  useEffect(() => {
    try {
      const stored = localStorage.getItem(PREF_KEY);
      if (stored) {
        const prefs = JSON.parse(stored);
        if (prefs.campus) setSelectedCampus(prefs.campus);
        if (prefs.group) setSelectedGroup(prefs.group);
      }
    } catch { /* ignore */ }
  }, []);

  // Persist
  useEffect(() => {
    localStorage.setItem(PREF_KEY, JSON.stringify({ campus: selectedCampus, group: selectedGroup }));
  }, [selectedCampus, selectedGroup]);

  // Merge family member's groups into visibility filter
  const sessionMember = getSessionMember();
  const effectiveGroups = sessionMember ? getEffectiveGroups(sessionMember) : [];

  const isAdminOrLeader = sessionMember?.role === 'admin' || sessionMember?.role === 'super_admin' || sessionMember?.role === 'campus_leader';
  const allowedGroups = isAdminOrLeader
    ? groups
    : Array.from(new Set([...effectiveGroups, 'all']));

  const userGroups = selectedGroup === 'all'
    ? allowedGroups
    : (allowedGroups.includes(selectedGroup) || isAdminOrLeader ? [selectedGroup] : []);

  const visibleEvents = getVisibleEvents(
    selectedCampus === 'all' ? 'all' : selectedCampus,
    userGroups as string[]
  );

  return (
    <section id="events" className="py-10 sm:py-16 bg-muted/30">
      <div className="container mx-auto px-4">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="text-center space-y-5 mb-10">
            <span className="section-heading">Events</span>
            <h2 className="section-title">Upcoming Events</h2>
            <p className="section-subtitle">
              Join us for worship, fellowship, and community outreach
            </p>
          </div>

          {/* Campus & Group Selector */}
          <div className="flex flex-col sm:flex-row gap-3 justify-center mb-8">
            <div className="flex items-center gap-2 w-full sm:w-auto justify-center sm:justify-start">
              <Building2 className="w-4 h-4 text-primary shrink-0" />
              <Select value={selectedCampus} onValueChange={setSelectedCampus}>
                <SelectTrigger className="w-full sm:w-[180px] h-9 text-sm">
                  <SelectValue placeholder="Select Campus" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Campuses</SelectItem>
                  {campuses.map(c => {
                    const campusId = c.id || c._id;
                    return (
                      <SelectItem key={campusId} value={campusId}>{c.name}</SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-center sm:justify-start">
              <Users className="w-4 h-4 text-primary shrink-0" />
              <Select value={selectedGroup} onValueChange={setSelectedGroup}>
                <SelectTrigger className="w-full sm:w-[180px] h-9 text-sm">
                  <SelectValue placeholder="Select Group" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Groups</SelectItem>
                  {groups.map(g => (
                    <SelectItem key={g} value={g}>{g}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Events Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleEvents.map((event) => {
              const availability = getAvailabilityStatus(event.registered, event.capacity);
              const isPast = new Date(event.date) < new Date(new Date().setHours(0,0,0,0));

              return (
                <div key={event.id} className="relative bg-card shadow-sm rounded-[2rem] overflow-hidden hover:shadow-md transition-all duration-300 group border border-border p-5 flex flex-col gap-4">
                  <div className="flex gap-4">
                    {/* Date Bubble */}
                    <div className="flex flex-col items-center gap-2 shrink-0">
                      <div className={`w-16 h-16 rounded-2xl flex flex-col items-center justify-center border ${isPast ? 'bg-muted border-border opacity-50 grayscale' : 'bg-[#FFF5F5] border-red-50/50'}`}>
                        <span className={`text-xl font-bold leading-none ${isPast ? 'text-muted-foreground' : 'text-[#8B2323]'}`}>
                          {new Date(event.date).getDate()}
                        </span>
                        <span className={`text-xs font-bold mt-1 ${isPast ? 'text-muted-foreground' : 'text-[#8B2323]'}`}>
                          {new Date(event.date).toLocaleDateString('en-US', { month: 'short' })}
                        </span>
                      </div>
                    </div>
                    
                    {/* Title & Badges */}
                    <div className="flex-1 flex flex-col justify-center">
                      <h3 className={`text-lg font-bold leading-tight line-clamp-2 mb-1 ${isPast ? 'text-muted-foreground' : 'text-[#1A202C] group-hover:text-primary transition-colors'}`}>
                        {event.title}
                      </h3>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="outline" className={`${categoryColors[event.category] || ''} border-current opacity-90 text-[10px] px-2 py-0`}>
                          {event.category}
                        </Badge>
                        {event.recurring && <Badge variant="outline" className="text-[10px] px-2 py-0 border-border">Recurring</Badge>}
                        {isPast && <Badge variant="secondary" className="text-[10px] px-2 py-0">Ended</Badge>}
                      </div>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <div className="flex items-start gap-2">
                      <Clock className="w-4 h-4 shrink-0 mt-0.5 text-primary/70" />
                      <span>{formatTime(event.time)}</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-primary/70" />
                      <EventLocationLink
                        location={event.location}
                        mapUrl={event.mapUrl}
                        latitude={event.attendanceConfig?.latitude}
                        longitude={event.attendanceConfig?.longitude}
                      />
                    </div>
                    <div className="flex items-start gap-2">
                      <Users className="w-4 h-4 shrink-0 mt-0.5 text-primary/70" />
                      <span>
                        {event.capacity === 0 
                          ? (event.registered > 0 ? `${event.registered} registered (Unlimited)` : "Unlimited spots")
                          : (event.capacity - event.registered > 0 
                              ? `${event.capacity - event.registered} spots remaining (out of ${event.capacity})` 
                              : "Event full")
                        }
                      </span>
                    </div>
                  </div>

                  {/* Status & Actions */}
                  <div className="mt-auto pt-4 flex items-center justify-between border-t border-border">
                    <span className={`text-xs font-medium ${isPast ? 'text-muted-foreground' : availability.color}`}>
                      {isPast ? 'Event Ended' : availability.text}
                    </span>
                    
                    <div className="flex items-center gap-2">
                      {event.googlePhotosUrl && (
                        <Button variant="outline" size="icon" className="h-9 w-9 text-primary hover:bg-primary/10 rounded-xl" onClick={() => setAlbumEvent(event)} title="View Event Photos">
                          <Images className="w-4 h-4" />
                        </Button>
                      )}
                      <Button 
                        disabled={isPast || event.registered >= event.capacity}
                        onClick={() => setRsvpEvent(event)}
                        className="h-9 text-xs rounded-xl px-4"
                      >
                        {isPast ? 'Ended' : event.registered >= event.capacity ? 'Full' : 'RSVP'}
                        {!isPast && event.registered < event.capacity && <ArrowRight className="w-3.5 h-3.5 ml-1.5" />}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {visibleEvents.length === 0 && (
            <div className="text-center py-12">
              <p className="text-muted-foreground">No events for your selection.</p>
              <p className="text-sm text-muted-foreground mt-1">Try selecting a different campus or group.</p>
            </div>
          )}

          {/* View All */}
          <div className="text-center mt-12">
            <Link href="/events">
              <Button variant="outline" size="lg" className="gap-2">
                View Full Calendar
                <Calendar className="w-4 h-4" />
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Photo Album Modal */}
      {albumEvent && (
        <EventPhotoModal event={albumEvent} onClose={() => setAlbumEvent(null)} />
      )}

      {/* RSVP Modal */}
      {rsvpEvent && (
        <EventRSVPModal event={rsvpEvent} onClose={() => setRsvpEvent(null)} />
      )}
    </section>
  );
};

function matchEventId(event: Event, id: string) {
  return event.id === id || event._id === id || String(event._id) === id;
}

function EventsPageLayout() {
  const { events, eventRegistrations, currentUser, getVisibleEvents } = useAdminData();
  const { getSessionMember, getEffectiveGroups } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [albumEvent, setAlbumEvent] = useState<Event | null>(null);
  const [rsvpEvent, setRsvpEvent] = useState<Event | null>(null);

  const myRegisteredIds = useMemo(() => {
    if (!currentUser) return new Set<string>();
    return new Set(
      eventRegistrations
        .filter((reg) => reg.userEmail === currentUser.email)
        .map((reg) => String(reg.eventId))
    );
  }, [eventRegistrations, currentUser]);

  const visibleEvents = useMemo(() => {
    const sessionMember = getSessionMember();
    if (!sessionMember) {
      return getVisibleEvents('global', []);
    }
    const effectiveGroups = getEffectiveGroups(sessionMember);
    const isAdminOrLeader =
      sessionMember.role === 'admin' ||
      sessionMember.role === 'super_admin' ||
      sessionMember.role === 'campus_leader';
    const userGroups = isAdminOrLeader
      ? ['all']
      : Array.from(new Set([...effectiveGroups, 'all']));

    return getVisibleEvents(audienceCampusId(sessionMember) || 'all', userGroups, sessionMember.role);
  }, [getSessionMember, getEffectiveGroups, getVisibleEvents]);

  useEffect(() => {
    const rsvpId = searchParams.get('rsvp') || searchParams.get('event') || searchParams.get('id');
    if (!rsvpId) return;
    const cleanId = String(rsvpId).trim();
    const match = events.find((event) => matchEventId(event, cleanId))
      || visibleEvents.find((event) => matchEventId(event, cleanId));
    if (match) {
      setRsvpEvent(match);
      return;
    }

    // Direct fallback if events list is still loading or filtered
    let cancelled = false;
    fetch(`/api/admin/events`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (cancelled || !Array.isArray(data)) return;
        const found = data.find((e: any) => matchEventId(e, cleanId));
        if (found) setRsvpEvent(found);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [searchParams, events, visibleEvents]);

  const closeRsvp = () => {
    setRsvpEvent(null);
    if (searchParams.get('rsvp') || searchParams.get('event') || searchParams.get('id')) {
      router.replace('/events');
    }
  };

  return (
    <div className="w-full pb-12">
      <main className="flex-1">
        <div className="container mx-auto px-4 md:px-0">
          <div className="max-w-6xl mx-auto space-y-4">
            <div>
              <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-2 border-l-4 border-[#8B2323] pl-3 py-0.5 leading-none md:border-l-0 md:pl-0">
                Grace Calendar
              </h1>
              <p className="text-base text-muted-foreground">
                Stay connected with our community events, services, and gatherings.
              </p>
            </div>

            <EventMonthCalendar
              events={visibleEvents}
              registeredEventIds={myRegisteredIds}
              isSignedIn={!!currentUser}
              onRsvp={(event) => setRsvpEvent(event)}
              onOpenAlbum={(event) => setAlbumEvent(event)}
            />
          </div>
        </div>
      </main>

      {albumEvent && (
        <EventPhotoModal event={albumEvent} onClose={() => setAlbumEvent(null)} />
      )}

      {rsvpEvent && (
        <EventRSVPModal event={rsvpEvent} onClose={closeRsvp} />
      )}
    </div>
  );
}
