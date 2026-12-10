'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { AdminStepFooter, AdminStepHeader, AdminStepOption, adminStepDialogClass } from '@/components/admin/admin-step-flow';

type ReminderWhen = 'before' | 'on' | 'after';
type ReminderRule = { id: string; when: ReminderWhen; days: number };

function reminderLabel(rule: ReminderRule) {
  if (rule.when === 'on') return 'On the day the book is due';
  const noun = rule.days === 1 ? 'day' : 'days';
  if (rule.when === 'before') return `${rule.days} ${noun} before the book is due`;
  return `${rule.days} ${noun} after it is overdue`;
}

function newRuleId() {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

export function LibraryReturnReminders() {
  const [reminders, setReminders] = useState<ReminderRule[]>([]);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderStep, setReminderStep] = useState(0);
  const [reminderWhen, setReminderWhen] = useState<ReminderWhen | ''>('');
  const [reminderDays, setReminderDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/library/settings');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || 'Could not load return reminders.');
      setLoaded(true);
      return;
    }
    setError('');
    setReminderTime(json.reminders?.time || '09:00');
    setReminders(Array.isArray(json.reminders?.rules) ? json.reminders.rules : []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (next: { time: string; rules: ReminderRule[] }, success: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/library/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reminders: next }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'That did not work.');
        return false;
      }
      toast.success(json.message || success);
      if (json.reminders) {
        setReminderTime(json.reminders.time || next.time);
        setReminders(Array.isArray(json.reminders.rules) ? json.reminders.rules : next.rules);
      } else {
        await load();
      }
      return true;
    } catch {
      toast.error('That did not work.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-4">
        <CardTitle className="text-xl flex items-center gap-2">
          <Bell className="w-5 h-5 text-primary" />
          Return reminders
        </CardTitle>
        <p className="text-sm text-muted-foreground mt-1">
          A reminder is sent only while the book is still out. It goes out on the day you choose, at this time.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? <p className="text-sm text-[#8B2323]">{error}</p> : null}
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="settings-reminder-time">Send at</Label>
            <Input
              id="settings-reminder-time"
              type="time"
              value={reminderTime}
              onChange={(event) => setReminderTime(event.target.value)}
              className="w-36"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            className="rounded-full"
            onClick={() => void save({ time: reminderTime, rules: reminders }, 'Reminder time saved')}
          >
            Save time
          </Button>
        </div>
        {!error && loaded && reminders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reminders yet. Add one for a week before, 15 days before, the due date, or any number of days overdue.</p>
        ) : null}
        {reminders.length > 0 ? (
          <ul className="space-y-2">
            {reminders.map((rule) => (
              <li key={rule.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3 py-2">
                <span className="text-sm">{reminderLabel(rule)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-8 rounded-full text-[#8B2323]"
                  disabled={busy}
                  onClick={() => void save(
                    { time: reminderTime, rules: reminders.filter((item) => item.id !== rule.id) },
                    'Reminder removed',
                  )}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <Button
          type="button"
          className="rounded-full bg-[#8B2323] hover:bg-[#721515]"
          onClick={() => {
            setReminderWhen('');
            setReminderDays('7');
            setReminderStep(0);
            setReminderOpen(true);
          }}
        >
          Add reminder
        </Button>
      </CardContent>

      <Dialog open={reminderOpen} onOpenChange={setReminderOpen}>
        <DialogContent className={adminStepDialogClass}>
          <DialogTitle className="sr-only">Add a return reminder</DialogTitle>
          {reminderStep === 0 ? (
            <div className="space-y-3">
              <AdminStepHeader
                title="When should this reminder go out?"
                stepIndex={0}
                stepCount={reminderWhen === 'before' || reminderWhen === 'after' ? 2 : 1}
              />
              <div className="space-y-2">
                <AdminStepOption
                  selected={reminderWhen === 'before'}
                  title="Before the due date"
                  description="A week before, 15 days before, or any number of days you choose."
                  onClick={() => setReminderWhen('before')}
                />
                <AdminStepOption
                  selected={reminderWhen === 'on'}
                  title="On the due date"
                  description="The day the book is due, if it has not been returned."
                  onClick={() => setReminderWhen('on')}
                />
                <AdminStepOption
                  selected={reminderWhen === 'after'}
                  title="After it is overdue"
                  description="Any number of days after the due date, while the book is still out."
                  onClick={() => setReminderWhen('after')}
                />
              </div>
              <AdminStepFooter
                stepIndex={0}
                isLast={reminderWhen === 'on'}
                ready={reminderWhen !== ''}
                busy={busy}
                lastLabel="Add reminder"
                onBack={() => setReminderOpen(false)}
                onNext={() => {
                  if (reminderWhen === 'on') {
                    void save({
                      time: reminderTime,
                      rules: [...reminders, { id: newRuleId(), when: 'on', days: 0 }],
                    }, 'Reminder added').then((ok) => {
                      if (ok) setReminderOpen(false);
                    });
                    return;
                  }
                  setReminderStep(1);
                }}
              />
            </div>
          ) : (
            <div className="space-y-3">
              <AdminStepHeader
                title={reminderWhen === 'before' ? 'How many days before it is due?' : 'How many days after it is overdue?'}
                stepIndex={1}
                stepCount={2}
                hint="From 1 to 180 days"
              />
              <div className="space-y-1.5">
                <Label htmlFor="settings-reminder-days">Days</Label>
                <Input
                  id="settings-reminder-days"
                  type="number"
                  min={1}
                  max={180}
                  value={reminderDays}
                  onChange={(event) => setReminderDays(event.target.value)}
                />
              </div>
              <AdminStepFooter
                stepIndex={1}
                isLast
                ready={Number.isInteger(Number(reminderDays)) && Number(reminderDays) >= 1 && Number(reminderDays) <= 180}
                busy={busy}
                lastLabel="Add reminder"
                onBack={() => setReminderStep(0)}
                onNext={() => {
                  if (reminderWhen !== 'before' && reminderWhen !== 'after') return;
                  const days = Number(reminderDays);
                  void save({
                    time: reminderTime,
                    rules: [...reminders, { id: newRuleId(), when: reminderWhen, days }],
                  }, 'Reminder added').then((ok) => {
                    if (ok) setReminderOpen(false);
                  });
                }}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
