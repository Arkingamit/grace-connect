"use client";

import React, { useState } from 'react';
import { useAdminData, getAllowedCampuses, hasGlobalScope, isFasLeader } from '@/lib/admin-data-context';
import { AudienceTargeting, audienceNextDisabled, audienceStepBack, audienceStepNext, initialAudienceStep, type AudienceStep } from '@/components/admin/audience-targeting';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  Clock, CheckCircle, XCircle, Heart, User, Shield, MessageCircle, Trash2,
  Radio, EyeOff, UserCheck, ChevronLeft, ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';
import { SendNotificationOption } from '@/components/admin/send-notification-option';

export default function PrayerRequestsPage() {
  const { prayerRequests, campuses, currentUser, approvePrayerRequest, deletePrayerRequest } = useAdminData();

  const isGlobal = hasGlobalScope(currentUser, 'prayers');
  const allowedCampuses = getAllowedCampuses(currentUser, campuses, 'prayers');
  const allowedCampusIds = allowedCampuses.map(c => c.id);
  const isCampusLeader = currentUser.role === 'campus_leader' || (!isGlobal && allowedCampuses.length === 1);
  const campusLocked = currentUser.role === 'campus_leader' || isFasLeader(currentUser.role, currentUser.campusId);
  
  // Filter based on role & campus permissions
  const visiblePrayers = isGlobal
    ? prayerRequests
    : prayerRequests.filter(p => !p.campusId || allowedCampusIds.includes(p.campusId));

  const pendingPrayers = visiblePrayers.filter(p => p.status === 'pending');
  const approvedPrayers = visiblePrayers.filter(p => p.status === 'approved');

  const [rejectConfirm, setRejectConfirm] = useState<string | null>(null);
  const [notifyOnApprove, setNotifyOnApprove] = useState<Record<string, boolean>>({});
  const [audienceByPrayer, setAudienceByPrayer] = useState<Record<string, { step: AudienceStep; campuses: string[]; groups: string[] }>>({});

  const getAudience = (prayer: any) => {
    const saved = audienceByPrayer[prayer.id];
    if (saved) return saved;
    const existingGroups = (Array.isArray(prayer.targetGroups) ? prayer.targetGroups : []).filter((group: string) => group && group !== 'all');
    const existingCampuses = Array.isArray(prayer.targetCampuses) ? prayer.targetCampuses.filter(Boolean) : [];
    return {
      step: initialAudienceStep(campusLocked),
      campuses: existingCampuses.length ? existingCampuses : ['all'],
      groups: existingGroups.length ? existingGroups : ['all'],
    };
  };

  const updateAudience = (prayerId: string, prayer: any, next: Partial<{ step: AudienceStep; campuses: string[]; groups: string[] }>) => {
    setAudienceByPrayer((prev) => {
      const existingGroups = (Array.isArray(prayer.targetGroups) ? prayer.targetGroups : []).filter((group: string) => group && group !== 'all');
      const existingCampuses = Array.isArray(prayer.targetCampuses) ? prayer.targetCampuses.filter(Boolean) : [];
      const current = prev[prayerId] || {
        step: initialAudienceStep(campusLocked),
        campuses: existingCampuses.length ? existingCampuses : ['all'],
        groups: existingGroups.length ? existingGroups : ['all'],
      };
      return { ...prev, [prayerId]: { ...current, ...next } };
    });
  };

  const handleApprove = async (id: string) => {
    try {
      const prayer = prayerRequests.find(p => p.id === id);
      const audience = prayer ? getAudience(prayer) : { campuses: ['all'], groups: ['all'], step: 'review' as AudienceStep };
      const targetGroups = audience.groups.includes('all') ? [] : audience.groups.filter((group) => group !== 'all');
      const targetCampuses = audience.campuses;

      await approvePrayerRequest(id, {
        sendNotification: !!notifyOnApprove[id],
        targetGroups,
        targetCampuses,
      });

      toast.success(
        notifyOnApprove[id]
          ? (targetGroups.length > 0 ? `Prayer approved & broadcasted to ${targetGroups.join(', ')}` : 'Prayer approved & campus notified')
          : 'Prayer request approved'
      );

      setNotifyOnApprove((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (error) {
      toast.error('Failed to approve prayer request');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deletePrayerRequest(id);
      toast.success('Prayer request deleted');
    } catch (error) {
      toast.error('Failed to delete prayer request');
    }
    setRejectConfirm(null);
  };

  const formatDate = (d: string) => new Date(d).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'
  });

  const categoryColors: Record<string, string> = {
    Health: "bg-success/10 text-success border-success/20",
    Career: "bg-accent/10 text-accent-foreground border-accent/20",
    Relationships: "bg-rose-500/10 text-rose-500 border-rose-500/20",
    Church: "bg-primary/10 text-primary border-primary/20",
    Family: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    General: "bg-gray-100 text-gray-800 border-gray-200"
  };

  return (
    <div className="min-w-0 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Prayer Wall Management</h1>
        <p className="text-muted-foreground mt-1 text-sm sm:text-base">
          Review, approve, and manage prayer requests and broadcasts from your congregation
          {!isGlobal && allowedCampuses.length > 0 && (
            <span className="text-amber-500">
              {' · Showing requests for '}
              {allowedCampuses.map(c => c.name).join(', ')}
            </span>
          )}
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-2xl">
        <Card className="border-border bg-card/50">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center">
              <Clock className="w-5 h-5 text-amber-500" />
            </div>
            <div>
              <p className="text-2xl font-bold">{pendingPrayers.length}</p>
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Pending</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border bg-card/50">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-emerald-500" />
            </div>
            <div>
              <p className="text-2xl font-bold">{approvedPrayers.length}</p>
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Approved</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-2">
        {/* Pending Requests Column */}
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500" /> Needs Approval
            </h2>
            <Badge variant="outline" className="bg-amber-500/10 text-amber-500 border-amber-500/20">
              {pendingPrayers.length}
            </Badge>
          </div>

          {pendingPrayers.length === 0 ? (
            <div className="text-center py-16 bg-card/30 rounded-xl border border-dashed border-border">
              <Heart className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
              <p className="text-muted-foreground">No pending requests</p>
            </div>
          ) : (
            <div className="space-y-4">
              {pendingPrayers.map(prayer => {
                const audience = getAudience(prayer);
                const specificGroups = audience.groups.filter((group) => group !== 'all');
                return (
                  <Card key={prayer.id} className="min-w-0 border-amber-500/20 bg-amber-500/5 shadow-sm">
                    <CardContent className="space-y-4 p-4 sm:p-5">
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 mb-2">
                            <Badge variant="outline" className={categoryColors[prayer.category] || categoryColors.General}>
                              {prayer.category}
                            </Badge>
                            {prayer.privacy !== 'public' && (
                              <Badge variant="outline" className="gap-1 border-primary/20 bg-primary/5 text-primary">
                                <Shield className="w-3 h-3" />
                                {prayer.privacy === 'members' ? 'Members Only' : 'Staff Only'}
                              </Badge>
                            )}
                            {prayer.isAnonymous && (
                              <Badge variant="outline" className="gap-1 border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300">
                                <EyeOff className="w-3 h-3" /> Anonymous to Public
                              </Badge>
                            )}
                            {!isCampusLeader && (
                               <Badge variant="outline" className="text-[10px]">
                                 {campuses.find(c => c.id === prayer.campusId)?.name || 'Unknown Campus'}
                               </Badge>
                            )}
                          </div>
                          <h3 className="break-words font-bold text-lg leading-tight">{prayer.title}</h3>
                          <div className="space-y-1 text-sm text-muted-foreground">
                            <span className="flex min-w-0 items-start gap-1.5">
                              <User className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span className="min-w-0 break-words">{prayer.isAnonymous ? 'Anonymous (on wall)' : prayer.authorName}</span>
                            </span>
                            <span className="block pl-5">{formatDate(prayer.createdAt)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Submitter Details - Visible to Campus Leader during approval */}
                      {prayer.isAnonymous && (
                        <div className="bg-amber-500/10 dark:bg-amber-950/20 border border-amber-500/25 rounded-xl p-3 text-xs space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                              <UserCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                              Submitter Identity (Campus Leader View)
                            </span>
                            <Badge variant="secondary" className="text-[10px] py-0 px-1.5 bg-amber-500/20 text-amber-800 dark:text-amber-300 font-medium">
                              Hidden from public
                            </Badge>
                          </div>
                          <div className="text-foreground font-semibold text-sm">
                            {prayer.submitterName || 'Anonymous Submitter'}
                          </div>
                          {(prayer.submitterEmail || prayer.submitterPhone) && (
                            <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs pt-0.5">
                              {prayer.submitterEmail && <span>Email: <strong className="text-foreground/90 font-medium">{prayer.submitterEmail}</strong></span>}
                              {prayer.submitterPhone && <span>Phone: <strong className="text-foreground/90 font-medium">{prayer.submitterPhone}</strong></span>}
                            </div>
                          )}
                        </div>
                      )}
                      
                      <div className="break-words rounded-lg border border-border bg-background/50 p-3 text-sm text-foreground/80 whitespace-pre-wrap">
                        {prayer.content}
                      </div>

                      <div className="space-y-3">
                        <AudienceTargeting
                          scope="prayers"
                          step={audience.step}
                          targetCampuses={audience.campuses}
                          targetGroups={audience.groups}
                          onChange={({ targetCampuses, targetGroups }) => updateAudience(prayer.id, prayer, { campuses: targetCampuses, groups: targetGroups })}
                          exportPrefix="prayer-audience"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10 rounded-xl border-[#E5D5C5] bg-white text-[#3A2D27] hover:bg-[#F3EAE1]"
                            disabled={audienceStepBack(audience.step, campusLocked) === 'leave'}
                            onClick={() => {
                              const previous = audienceStepBack(audience.step, campusLocked);
                              if (previous !== 'leave') updateAudience(prayer.id, prayer, { step: previous });
                            }}
                          >
                            <ChevronLeft className="mr-1 h-4 w-4" /> Back
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            className="h-10 rounded-xl border-[#8B2323] bg-white text-[#8B2323] hover:bg-[#FBE8E8]"
                            disabled={audience.step === 'review' || audienceNextDisabled(audience.step, audience.campuses, audience.groups)}
                            onClick={() => {
                              const next = audienceStepNext(audience.step);
                              if (next !== 'done') updateAudience(prayer.id, prayer, { step: next });
                            }}
                          >
                            Next <ChevronRight className="ml-1 h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-3 pt-2">
                        <SendNotificationOption
                          id={`notify-prayer-${prayer.id}`}
                          checked={!!notifyOnApprove[prayer.id]}
                          onChange={(send) => setNotifyOnApprove((prev) => ({ ...prev, [prayer.id]: send }))}
                          description={
                            specificGroups.length > 0
                              ? `Members of ${specificGroups.length === 1 ? specificGroups[0] : `${specificGroups.length} groups`} will get a push broadcast. Leave unchecked to approve quietly.`
                              : "The chosen audience will get a push broadcast. Leave unchecked to approve quietly."
                          }
                        />
                        <div className="grid grid-cols-1 gap-2">
                        <Button
                          className="h-11 w-full gap-2 bg-emerald-500 text-white hover:bg-emerald-600"
                          onClick={() => handleApprove(prayer.id)}
                        >
                          <CheckCircle className="w-4 h-4 shrink-0" /> Approve & Broadcast
                        </Button>
                        <Button
                          variant="destructive"
                          className="h-11 w-full gap-2"
                          onClick={() => setRejectConfirm(prayer.id)}
                        >
                          <Trash2 className="w-4 h-4 shrink-0" /> Delete
                        </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Approved Requests Column */}
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-emerald-500" /> Active on Wall
            </h2>
            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20">
              {approvedPrayers.length}
            </Badge>
          </div>

          {approvedPrayers.length === 0 ? (
            <div className="text-center py-16 bg-card/30 rounded-xl border border-dashed border-border">
              <Heart className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
              <p className="text-muted-foreground">No active prayer requests</p>
            </div>
          ) : (
            <div className="space-y-4">
              {approvedPrayers.map(prayer => {
                const targetGrps = (Array.isArray(prayer.targetGroups) ? prayer.targetGroups : []).filter((group: string) => group && group !== 'all');
                return (
                  <Card key={prayer.id} className="min-w-0 border-border bg-card/30">
                    <CardContent className="space-y-4 p-4 sm:p-5">
                      <div className="flex min-w-0 items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 mb-2">
                            <Badge variant="outline" className={categoryColors[prayer.category] || categoryColors.General}>
                              {prayer.category}
                            </Badge>
                            {prayer.privacy !== 'public' && (
                              <Badge variant="outline" className="gap-1 border-primary/20 bg-primary/5 text-primary">
                                <Shield className="w-3 h-3" />
                                {prayer.privacy === 'members' ? 'Members Only' : 'Staff Only'}
                              </Badge>
                            )}
                            {prayer.isAnonymous && (
                              <Badge variant="outline" className="gap-1 border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300">
                                <EyeOff className="w-3 h-3" /> Anonymous to Public
                              </Badge>
                            )}
                            {targetGrps.length > 0 ? (
                              <Badge variant="outline" className="gap-1 border-primary/30 bg-primary/10 text-primary font-medium">
                                <Radio className="w-3 h-3" /> {targetGrps.length === 1 ? targetGrps[0] : `${targetGrps.length} groups`}
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                All Campus
                              </Badge>
                            )}
                            {!isCampusLeader && (
                               <Badge variant="outline" className="text-[10px]">
                                 {campuses.find(c => c.id === prayer.campusId)?.name || 'Unknown Campus'}
                               </Badge>
                            )}
                          </div>
                          <h3 className="break-words font-bold text-lg leading-tight">{prayer.title}</h3>
                          <div className="space-y-1 text-sm text-muted-foreground">
                            <span className="flex min-w-0 items-start gap-1.5">
                              <User className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span className="min-w-0 break-words">{prayer.isAnonymous ? 'Anonymous' : prayer.authorName}</span>
                            </span>
                            {prayer.isAnonymous && prayer.submitterName && (
                              <span className="block break-words pl-5 text-xs font-medium text-amber-600 dark:text-amber-400">
                                Leader view: {prayer.submitterName}
                              </span>
                            )}
                            <span className="block pl-5">{formatDate(prayer.createdAt)}</span>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 -mt-2 -mr-2"
                          onClick={() => setRejectConfirm(prayer.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                      
                      <div className="break-words rounded-lg border border-border bg-background/50 p-3 text-sm text-foreground/80 whitespace-pre-wrap">
                        {prayer.content}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <Heart className="w-4 h-4 text-rose-500" />
                          <span className="font-medium">{prayer.prayedCount}</span> prayed
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MessageCircle className="w-4 h-4" />
                          <span className="font-medium">{prayer.comments}</span> comments
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Delete/Reject Confirm */}
      <Dialog open={rejectConfirm !== null} onOpenChange={() => setRejectConfirm(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Delete Prayer Request?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete this prayer request? This action cannot be undone and it will be removed from the Prayer Wall immediately.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectConfirm(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => rejectConfirm && handleDelete(rejectConfirm)}>
              Delete Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
