'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { AssignGroupsPicker } from '@/components/admin/assign-groups-picker';
import { AdminStepFooter, AdminStepHeader, AdminStepOption } from '@/components/admin/admin-step-flow';
import type { Group } from '@/lib/types';

type CampusLike = { id?: string; _id?: string; name?: string };
type Access = 'member' | 'fasl' | 'core';
type Step = 'access' | 'groups' | 'appoint' | 'receive';

export type ApproveAccessUpdate = {
  role: string;
  campusId?: string;
  homeCampusId?: string;
  leaderGroups?: string[];
};

const RECEIVES = 'Events, notes, announcements, sermons, gallery, prayer requests, and live alerts sent to these groups, with their notifications.';

export function ApproveMemberSteps({
  summary,
  memberCampusId,
  memberHomeCampusId,
  groups,
  campuses,
  canAssignAccess,
  canAssignCore,
  busy,
  onApprove,
}: {
  summary: ReactNode;
  memberCampusId?: string;
  memberHomeCampusId?: string;
  groups: Group[];
  campuses: CampusLike[];
  canAssignAccess: boolean;
  canAssignCore: boolean;
  busy?: boolean;
  onApprove: (groups: string[], access?: ApproveAccessUpdate) => void;
}) {
  const [access, setAccess] = useState<Access>('member');
  const [step, setStep] = useState<Step>(canAssignAccess ? 'access' : 'groups');
  const [memberGroups, setMemberGroups] = useState<string[]>([]);
  const [leadGroups, setLeadGroups] = useState<string[]>([]);

  const homeCampusId = memberCampusId === 'global' ? memberHomeCampusId : memberCampusId;
  const campusName = campuses.find((campus) => campus.id === homeCampusId || campus._id === homeCampusId)?.name || 'this campus';
  const isLeader = access !== 'member';
  const roleName = access === 'core' ? 'Core Leader' : 'FASL Leader';

  const steps: Step[] = !canAssignAccess
    ? ['groups']
    : isLeader
      ? ['access', 'appoint', 'receive']
      : ['access', 'groups'];
  const stepIndex = Math.max(0, steps.indexOf(step));
  const isLast = stepIndex === steps.length - 1;

  const leadOptions = useMemo(
    () => (access === 'core'
      ? groups.filter((group) => group.scope === 'global')
      : groups.filter((group) => group.scope === homeCampusId)),
    [access, groups, homeCampusId],
  );

  const receiveOptions = useMemo(() => {
    const led = new Set(leadGroups);
    const ledIds = new Set(
      groups.filter((group) => led.has(group.name) && group.id).map((group) => String(group.id)),
    );
    return groups.filter(
      (group) => !led.has(group.name) && !(group.coreGroupId && ledIds.has(String(group.coreGroupId))),
    );
  }, [groups, leadGroups]);

  const toggle = (setter: (update: (prev: string[]) => string[]) => void) => (name: string) =>
    setter((prev) => (prev.includes(name) ? prev.filter((g) => g !== name) : [...prev, name]));

  const chooseAccess = (value: Access) => {
    if (value !== access) {
      setLeadGroups([]);
      setMemberGroups([]);
    }
    setAccess(value);
  };

  const ready =
    step === 'access' ||
    step === 'receive' ||
    (step === 'groups' ? memberGroups.length > 0 : leadGroups.length > 0);

  const finish = () => {
    if (!canAssignAccess) {
      onApprove(memberGroups);
      return;
    }
    if (!isLeader) {
      onApprove(memberGroups, { role: 'member' });
      return;
    }
    const all = Array.from(new Set([...leadGroups, ...memberGroups]));
    onApprove(
      all,
      access === 'core'
        ? { role: 'group_leader', campusId: 'global', homeCampusId, leaderGroups: leadGroups }
        : { role: 'group_leader', leaderGroups: leadGroups },
    );
  };

  const title = {
    access: 'Approve member',
    groups: 'Content they receive',
    appoint: `Appoint ${roleName}`,
    receive: 'Content they receive',
  }[step];

  return (
    <div className="space-y-4">
      <AdminStepHeader
        title={title}
        stepIndex={stepIndex}
        stepCount={steps.length}
        hint={step === 'receive' ? 'Optional' : undefined}
      />
      {step === 'access' && summary}

      {step === 'access' && (
        <div className="space-y-2">
          <AdminStepOption
            selected={access === 'member'}
            title="Member"
            description="Receives content from the groups you choose."
            onClick={() => chooseAccess('member')}
          />
          <AdminStepOption
            selected={access === 'fasl'}
            title="FASL Leader"
            description={`Leads and broadcasts to groups at ${campusName}.`}
            onClick={() => chooseAccess('fasl')}
          />
          {canAssignCore && (
            <AdminStepOption
              selected={access === 'core'}
              title="Core Leader"
              description="Leads and broadcasts to groups at every campus."
              onClick={() => chooseAccess('core')}
            />
          )}
        </div>
      )}

      {step === 'groups' && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{RECEIVES}</p>
          <AssignGroupsPicker
            groups={groups}
            campuses={campuses}
            memberCampusId={memberCampusId}
            selected={memberGroups}
            onToggle={toggle(setMemberGroups)}
            globalTitle="Groups"
            globalHint="Shared by every campus"
          />
        </div>
      )}

      {step === 'appoint' && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {access === 'core'
              ? 'Choose the groups they lead at every campus. They can broadcast to these groups and manage their members.'
              : `Choose the groups they lead at ${campusName}. They can broadcast to these groups and manage their members.`}
          </p>
          {leadOptions.length > 0 ? (
            <AssignGroupsPicker
              key={access}
              groups={leadOptions}
              campuses={campuses}
              memberCampusId={access === 'core' ? 'global' : homeCampusId}
              selected={leadGroups}
              onToggle={toggle(setLeadGroups)}
              globalTitle="Groups"
              globalHint="Shared by every campus"
            />
          ) : (
            <p className="text-xs italic text-muted-foreground">No groups to lead yet. Create one in Settings first.</p>
          )}
        </div>
      )}

      {step === 'receive' && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            They already receive content from the groups they lead. Add any other groups they belong to as a member.
          </p>
          <p className="text-[11px] text-muted-foreground">{RECEIVES}</p>
          {receiveOptions.length > 0 ? (
            <AssignGroupsPicker
              groups={receiveOptions}
              campuses={campuses}
              memberCampusId={memberCampusId}
              selected={memberGroups}
              onToggle={toggle(setMemberGroups)}
              globalTitle="Groups"
              globalHint="Shared by every campus"
            />
          ) : (
            <p className="text-xs italic text-muted-foreground">No other groups to add.</p>
          )}
        </div>
      )}

      <AdminStepFooter
        stepIndex={stepIndex}
        isLast={isLast}
        ready={ready}
        busy={busy}
        onBack={() => setStep(steps[stepIndex - 1])}
        onNext={() => (isLast ? finish() : setStep(steps[stepIndex + 1]))}
        lastLabel={isLeader && canAssignAccess ? 'Approve & Appoint' : 'Approve'}
        busyLabel="Approving..."
      />
    </div>
  );
}
