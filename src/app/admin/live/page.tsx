"use client";

import React, { useState, useEffect } from 'react';
import { useAdminData, canPublishAllCampuses, canManageLiveFrequency, type LiveStream } from '@/lib/admin-data-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Radio, CheckCircle2, ChevronLeft, ChevronRight, Save, EyeOff, Plus, Trash2 } from 'lucide-react';
import { SendNotificationOption } from '@/components/admin/send-notification-option';
import { getAutoCheckers, newAutoChecker, syncLegacyAutoFields, type LiveAutoChecker } from '@/lib/live-auto-checkers';

type CheckResult = { isLive?: boolean; videoId?: string; error?: string };

export default function AdminLiveStreamsPage() {
  const { liveStreams, updateLiveStream, currentUser, campuses } = useAdminData();
  const [selectedCampus, setSelectedCampus] = useState('');
  const [formData, setFormData] = useState<Partial<LiveStream>>({});
  const [autoCheckers, setAutoCheckers] = useState<LiveAutoChecker[]>([]);
  const [isSaved, setIsSaved] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [checkResults, setCheckResults] = useState<Record<string, CheckResult>>({});
  const [panel, setPanel] = useState<'home' | 'broadcast' | 'checkers'>('home');
  const [openCheckerId, setOpenCheckerId] = useState<string | null>(null);

  const canManageAll = canPublishAllCampuses(currentUser.role);
  const canManageFrequency = canManageLiveFrequency(currentUser.role);

  useEffect(() => {
    const stream = liveStreams.find((ls) => ls.campusId === selectedCampus);
    if (stream) {
      setFormData({
        videoId: stream.videoId,
        isLive: stream.isLive,
        title: stream.title,
        description: stream.description,
        notifyWhenLive: !!stream.notifyWhenLive,
        liveSource: stream.liveSource || 'manual',
      });
      setAutoCheckers(getAutoCheckers(stream));
    } else {
      setFormData({
        videoId: '',
        isLive: false,
        title: '',
        description: '',
        notifyWhenLive: false,
        liveSource: 'manual',
      });
      setAutoCheckers([]);
    }
    setCheckResults({});
  }, [selectedCampus, liveStreams]);

  useEffect(() => {
    const ids = new Set(campuses.map((campus) => campus.id));
    if (ids.size === 0) return;
    if (selectedCampus && ids.has(selectedCampus)) return;
    const ownCampus = currentUser.campusId && ids.has(currentUser.campusId) ? currentUser.campusId : '';
    const homeCampus = currentUser.homeCampusId && ids.has(currentUser.homeCampusId) ? currentUser.homeCampusId : '';
    const next = ownCampus || homeCampus;
    if (next) setSelectedCampus(next);
  }, [campuses, currentUser.campusId, currentUser.homeCampusId, selectedCampus]);

  useEffect(() => {
    setPanel('home');
    setOpenCheckerId(null);
  }, [selectedCampus]);

  const handleSave = () => {
    updateLiveStream(selectedCampus, {
      ...formData,
      ...syncLegacyAutoFields(autoCheckers),
    });
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const handleCheckNow = async (checker: LiveAutoChecker) => {
    if (!checker.youtubeChannelId) return;
    setCheckingId(checker.id);
    setCheckResults((prev) => ({ ...prev, [checker.id]: {} }));
    try {
      const res = await fetch(`/api/youtube/check-live?channelId=${encodeURIComponent(checker.youtubeChannelId)}`);
      if (res.ok) {
        const data = await res.json();
        setCheckResults((prev) => ({ ...prev, [checker.id]: data }));
        if (data.isLive && data.videoId) {
          setFormData((prev) => ({
            ...prev,
            isLive: true,
            videoId: data.videoId,
            liveSource: 'auto',
          }));
        }
      } else {
        setCheckResults((prev) => ({ ...prev, [checker.id]: { error: 'Failed to check status' } }));
      }
    } catch {
      setCheckResults((prev) => ({ ...prev, [checker.id]: { error: 'Network error' } }));
    } finally {
      setCheckingId(null);
    }
  };

  const updateChecker = (id: string, updates: Partial<LiveAutoChecker>) => {
    setAutoCheckers((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
  };

  const campusName = campuses.find((campus) => campus.id === selectedCampus)?.name || 'This campus';
  const openChecker = autoCheckers.find((checker) => checker.id === openCheckerId) || null;
  const enabledCheckers = autoCheckers.filter((checker) => checker.enabled).length;

  const saveBar = (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 text-sm">
        {isSaved && (
          <span className="flex items-center gap-1 font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" /> Saved
          </span>
        )}
      </div>
      <Button onClick={handleSave} className="h-10 shrink-0 rounded-full bg-[#8B2323] hover:bg-[#721515]">
        <Save className="mr-1.5 h-4 w-4" /> Save
      </Button>
    </div>
  );

  return (
    <div className="mx-auto max-w-xl space-y-4 pb-12 text-[#3A2D27]">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          {panel !== 'home' ? (
            <button
              type="button"
              onClick={() => {
                if (openCheckerId) setOpenCheckerId(null);
                else setPanel('home');
              }}
              className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[#7A6150]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {openCheckerId ? 'Checkers' : 'Live'}
            </button>
          ) : null}
          <h1 className="text-2xl font-bold tracking-tight">
            {openChecker ? (openChecker.name || 'Checker') : panel === 'broadcast' ? 'Broadcast' : panel === 'checkers' ? 'Checkers' : 'Live'}
          </h1>
          <p className="mt-0.5 text-xs text-[#7A6150]">
            {formData.isLive ? 'Live now' : 'Offline'}
            {formData.title ? ` · ${formData.title}` : ''}
          </p>
        </div>
        {canManageAll && panel === 'home' && (
          <Select value={selectedCampus} onValueChange={setSelectedCampus}>
            <SelectTrigger className="h-9 w-[160px] rounded-xl border-[#E5D5C5] bg-white">
              <SelectValue placeholder="Campus" />
            </SelectTrigger>
            <SelectContent>
              {campuses.map((campus) => (
                <SelectItem key={campus.id} value={campus.id}>{campus.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {panel === 'home' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-2xl border border-[#E5D5C5] bg-white px-3 py-2.5">
            {formData.isLive ? (
              <Badge className="bg-red-600 text-white hover:bg-red-600">
                <Radio className="mr-1 h-3 w-3 animate-pulse" /> Live
              </Badge>
            ) : (
              <Badge variant="secondary" className="gap-1">
                <EyeOff className="h-3 w-3" /> Offline
              </Badge>
            )}
            <span className="min-w-0 flex-1 truncate text-sm">{campusName}</span>
          </div>
          {formData.isLive && formData.videoId ? (
            <div className="overflow-hidden rounded-2xl border border-[#E5D5C5] bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${formData.videoId}?autoplay=0&mute=1`}
                title="Preview"
                className="aspect-video w-full border-0"
                allowFullScreen
              />
            </div>
          ) : null}
          <div className="overflow-hidden rounded-2xl border border-[#E5D5C5] bg-white">
            <button type="button" onClick={() => setPanel('broadcast')} className="flex w-full items-center gap-3 border-b border-[#E5D5C5] px-3 py-3 text-left hover:bg-[#FAF7F2]">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Broadcast</span>
                <span className="block truncate text-xs text-[#7A6150]">
                  {formData.isLive ? 'On' : 'Off'}
                  {formData.notifyWhenLive ? ' · Notifies members' : ''}
                  {formData.videoId ? ` · ${formData.videoId}` : ''}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#BCA99A]" />
            </button>
            <button type="button" onClick={() => { setOpenCheckerId(null); setPanel('checkers'); }} className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-[#FAF7F2]">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Auto checkers</span>
                <span className="block text-xs text-[#7A6150]">
                  {autoCheckers.length === 0 ? 'None' : `${enabledCheckers} on · ${autoCheckers.length} total`}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#BCA99A]" />
            </button>
          </div>
          {saveBar}
        </div>
      )}

      {panel === 'broadcast' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5D5C5] bg-white px-3 py-3">
            <div>
              <p className="text-sm font-medium">Manual broadcast</p>
              <p className="text-xs text-[#7A6150]">Turn this on and paste a video id.</p>
            </div>
            <Switch
              checked={formData.isLive || false}
              onCheckedChange={(on) => setFormData({
                ...formData,
                isLive: on,
                liveSource: on ? 'manual' : formData.liveSource,
              })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="videoId">YouTube video id</Label>
            <Input
              id="videoId"
              placeholder="jfKfPfyJRdk"
              value={formData.videoId || ''}
              onChange={(event) => setFormData({ ...formData, videoId: event.target.value })}
              className="h-10 rounded-xl border-[#E5D5C5] bg-white"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              placeholder="Sunday Morning Worship"
              value={formData.title || ''}
              onChange={(event) => setFormData({ ...formData, title: event.target.value })}
              className="h-10 rounded-xl border-[#E5D5C5] bg-white"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder="Join our live service"
              value={formData.description || ''}
              onChange={(event) => setFormData({ ...formData, description: event.target.value })}
              rows={3}
              className="rounded-xl border-[#E5D5C5] bg-white"
            />
          </div>
          <SendNotificationOption
            checked={!!formData.notifyWhenLive}
            onChange={(send) => setFormData({ ...formData, notifyWhenLive: send })}
            description="Members get a push when this campus goes live. Leave unchecked to go live quietly."
          />
          {saveBar}
        </div>
      )}

      {panel === 'checkers' && !openChecker && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-8 rounded-full border-[#E5D5C5]"
              onClick={() => {
                const checker = newAutoChecker({ name: `Checker ${autoCheckers.length + 1}` });
                setAutoCheckers((prev) => [...prev, checker]);
                setOpenCheckerId(checker.id);
              }}
            >
              <Plus className="mr-1 h-4 w-4" /> Add
            </Button>
          </div>
          {autoCheckers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#E5D5C5] bg-white/70 px-3 py-6 text-center text-sm text-[#7A6150]">
              No checkers yet. Add one to watch a YouTube channel on a schedule.
            </p>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[#E5D5C5] bg-white">
              {autoCheckers.map((checker) => (
                <button
                  key={checker.id}
                  type="button"
                  onClick={() => setOpenCheckerId(checker.id)}
                  className="flex w-full items-center gap-3 border-b border-[#E5D5C5] px-3 py-2.5 text-left last:border-b-0 hover:bg-[#FAF7F2]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{checker.name || 'Checker'}</span>
                    <span className="block truncate text-xs text-[#7A6150]">{checkerSummary(checker)}</span>
                  </span>
                  <span className={`shrink-0 text-xs font-semibold ${checker.enabled ? 'text-emerald-700' : 'text-[#A59D94]'}`}>
                    {checker.enabled ? 'On' : 'Off'}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#BCA99A]" />
                </button>
              ))}
            </div>
          )}
          {saveBar}
        </div>
      )}

      {panel === 'checkers' && openChecker && (
        <div className="space-y-3">
          <AutoCheckerCard
            checker={openChecker}
            index={autoCheckers.findIndex((checker) => checker.id === openChecker.id)}
            canManageFrequency={canManageFrequency}
            isChecking={checkingId === openChecker.id}
            checkResult={checkResults[openChecker.id]}
            onChange={(updates) => updateChecker(openChecker.id, updates)}
            onCheck={() => handleCheckNow(openChecker)}
            onRemove={() => {
              setAutoCheckers((prev) => prev.filter((checker) => checker.id !== openChecker.id));
              setOpenCheckerId(null);
            }}
          />
          {saveBar}
        </div>
      )}
    </div>
  );
}

function checkerSummary(checker: LiveAutoChecker) {
  const when = checker.recurrencePattern === 'custom_monthly'
    ? `${checker.recurrenceWeekOfMonth || '1st'} ${checker.recurrenceDay || 'Sunday'}`
    : (checker.recurrenceDay || 'Sunday');
  const channel = checker.youtubeChannelId ? ` · ${checker.youtubeChannelId}` : '';
  return `${when} ${checker.time || '10:00'}${channel}`;
}

function AutoCheckerCard({
  checker,
  index,
  canManageFrequency,
  isChecking,
  checkResult,
  onChange,
  onCheck,
  onRemove,
}: {
  checker: LiveAutoChecker;
  index: number;
  canManageFrequency: boolean;
  isChecking: boolean;
  checkResult?: CheckResult;
  onChange: (updates: Partial<LiveAutoChecker>) => void;
  onCheck: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="space-y-4 p-5 bg-muted/30 rounded-xl border border-border">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 space-y-2">
          <Label>Checker name</Label>
          <Input
            placeholder={`Checker ${index + 1}`}
            value={checker.name || ''}
            onChange={(e) => onChange({ name: e.target.value })}
          />
        </div>
        <div className="flex items-center gap-2 pt-7">
          <Switch
            checked={checker.enabled}
            onCheckedChange={(enabled) => onChange({ enabled })}
          />
          <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label="Remove checker">
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {checker.enabled && (
        <div className="grid gap-4 pt-2 border-t border-border">
          <div className="space-y-2">
            <Label>YouTube Channel Handle</Label>
            <div className="flex flex-col sm:flex-row items-stretch gap-2">
              <div className="flex items-center flex-1">
                <span className="text-muted-foreground bg-muted px-3 py-2 rounded-l-md border border-r-0 text-sm whitespace-nowrap">youtube.com/</span>
                <Input
                  className="rounded-l-none"
                  placeholder="e.g. @Grace"
                  value={checker.youtubeChannelId || ''}
                  onChange={(e) => onChange({ youtubeChannelId: e.target.value })}
                />
              </div>
              <Button
                variant="secondary"
                onClick={onCheck}
                disabled={isChecking || !checker.youtubeChannelId}
                className="shrink-0"
              >
                {isChecking ? 'Checking...' : 'Check Now'}
              </Button>
            </div>
            {checkResult && (checkResult.error || checkResult.isLive !== undefined) && (
              <div className={`text-sm mt-2 p-3 rounded-md border ${checkResult.error ? 'bg-destructive/10 text-destructive border-destructive/20' : checkResult.isLive ? 'bg-green-500/10 text-green-600 border-green-500/20' : 'bg-muted border-border'}`}>
                {checkResult.error
                  ? checkResult.error
                  : checkResult.isLive
                    ? `Live broadcast found! ID: ${checkResult.videoId}`
                    : 'No active live broadcast found right now.'}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Recurrence</Label>
              <Select
                value={checker.recurrencePattern || 'weekly'}
                onValueChange={(val: 'weekly' | 'custom_monthly') => onChange({ recurrencePattern: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pattern" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="custom_monthly">Custom Monthly (e.g. 1st Sunday)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {checker.recurrencePattern !== 'custom_monthly' && (
              <div className="space-y-2">
                <Label>Day of Week</Label>
                <Select
                  value={checker.recurrenceDay || 'Sunday'}
                  onValueChange={(val) => onChange({ recurrenceDay: val })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Day" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Sunday">Sunday</SelectItem>
                    <SelectItem value="Monday">Monday</SelectItem>
                    <SelectItem value="Tuesday">Tuesday</SelectItem>
                    <SelectItem value="Wednesday">Wednesday</SelectItem>
                    <SelectItem value="Thursday">Thursday</SelectItem>
                    <SelectItem value="Friday">Friday</SelectItem>
                    <SelectItem value="Saturday">Saturday</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {checker.recurrencePattern === 'custom_monthly' && (
              <div className="col-span-2 grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Week of Month</Label>
                  <Select
                    value={checker.recurrenceWeekOfMonth || '1st'}
                    onValueChange={(val) => onChange({ recurrenceWeekOfMonth: val })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Week" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1st">First</SelectItem>
                      <SelectItem value="2nd">Second</SelectItem>
                      <SelectItem value="3rd">Third</SelectItem>
                      <SelectItem value="4th">Fourth</SelectItem>
                      <SelectItem value="last">Last</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Day of Week</Label>
                  <Select
                    value={checker.recurrenceDay || 'Sunday'}
                    onValueChange={(val) => onChange({ recurrenceDay: val })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Day" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Sunday">Sunday</SelectItem>
                      <SelectItem value="Monday">Monday</SelectItem>
                      <SelectItem value="Tuesday">Tuesday</SelectItem>
                      <SelectItem value="Wednesday">Wednesday</SelectItem>
                      <SelectItem value="Thursday">Thursday</SelectItem>
                      <SelectItem value="Friday">Friday</SelectItem>
                      <SelectItem value="Saturday">Saturday</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Check Time</Label>
            <Input
              type="time"
              value={checker.time || '10:00'}
              onChange={(e) => onChange({ time: e.target.value })}
            />
          </div>

          {canManageFrequency ? (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Check every</Label>
                <Select
                  value={String(checker.checkIntervalSeconds || 30)}
                  onValueChange={(val) => onChange({ checkIntervalSeconds: Number(val) })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Interval" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="15">15 seconds</SelectItem>
                    <SelectItem value="30">30 seconds</SelectItem>
                    <SelectItem value="45">45 seconds</SelectItem>
                    <SelectItem value="60">1 minute</SelectItem>
                    <SelectItem value="120">2 minutes</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>For this long</Label>
                <Select
                  value={String(checker.checkWindowMinutes || 30)}
                  onValueChange={(val) => onChange({ checkWindowMinutes: Number(val) })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Window" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="15">15 minutes</SelectItem>
                    <SelectItem value="30">30 minutes</SelectItem>
                    <SelectItem value="45">45 minutes</SelectItem>
                    <SelectItem value="60">1 hour</SelectItem>
                    <SelectItem value="90">90 minutes</SelectItem>
                    <SelectItem value="120">2 hours</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : null}

          <p className="text-xs text-muted-foreground">
            This checker looks for a live video every {checker.checkIntervalSeconds || 30} seconds for {checker.checkWindowMinutes || 30} minutes around this time (India / Ahmedabad).
            {canManageFrequency ? '' : ' Ask IT Team to change the frequency.'}
          </p>
        </div>
      )}
    </div>
  );
}
