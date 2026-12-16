'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { AssignGroupsPicker } from '@/components/admin/assign-groups-picker';
import { AdminStepFooter, AdminStepHeader, AdminStepOption } from '@/components/admin/admin-step-flow';
import type { Group } from '@/lib/types';

type CampusLike = { id?: string; _id?: string; name?: string };
type Access = 'member' | 'fasl' | 'core';
type Step = 'access' | 'groups' | 'appoint';

export type ApproveAccessUpdate = { role: string; campusId?: string; homeCampusId?: string };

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

  const steps: Step[] = canAssignAccess
    ? ['access', access === 'member' ? 'groups' : 'appoint']
    : ['groups'];
  const stepIndex = Math.max(0, steps.indexOf(step));
  const isLast = stepIndex === steps.length - 1;

  const leadOptions = useMemo(
    () => (access === 'core'
      ? groups.filter((group) => group.scope === 'global')
      : groups.filter((group) => group.scope === homeCampusId)),
    [access, groups, homeCampusId],
  );

  const toggle = (setter: (update: (prev: string[]) => string[]) => void) => (name: string) =>
    setter((prev) => (prev.includes(name) ? prev.filter((g) => g !== name) : [...prev, name]));

  const chooseAccess = (value: Access) => {
    if (value !== access) setLeadGroups([]);
    setAccess(value);
  };

  const ready = step === 'access' || (step === 'groups' ? memberGroups.length > 0 : leadGroups.length > 0);

  const finish = () => {
    if (!canAssignAccess) {
      onApprove(memberGroups);
      return;
    }
    if (access === 'member') {
      onApprove(memberGroups, { role: 'member' });
    } else if (access === 'core') {
      onApprove(leadGroups, { role: 'group_leader', campusId: 'global', homeCampusId });
    } else {
      onApprove(leadGroups, { role: 'group_leader' });
    }
  };

  const title = step === 'access'
    ? 'Approve member'
    : step === 'appoint'
      ? `Appoint ${access === 'core' ? 'Core Leader' : 'FASL Leader'}`
      : 'Choose groups';

  return (
    <div className="space-y-4">
      <AdminStepHeader title={title} stepIndex={stepIndex} stepCount={steps.length} />
      {summary}

      {step === 'access' && (
        <div className="space-y-2">
          <AdminStepOption
            selected={access === 'member'}
            title="Member"
            description="Takes part in the groups you choose."
            onClick={() => chooseAccess('member')}
          />
          <AdminStepOption
            selected={access === 'fasl'}
            title="FASL Leader"
            description={`Leads groups at ${campusName}.`}
            onClick={() => chooseAccess('fasl')}
          />
          {canAssignCore && (
            <AdminStepOption
              selected={access === 'core'}
              title="Core Leader"
              description="Leads groups at every campus."
              onClick={() => chooseAccess('core')}
            />
          )}
        </div>
      )}

      {step === 'groups' && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">This member will receive content sent to the groups you select.</p>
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
              ? 'Choose the groups this person leads at every campus. They can broadcast to these groups and receive their content.'
              : `Choose the groups this person leads at ${campusName}. They can broadcast to these groups and receive their content.`}
          </p>
          {leadOptions.length > 0 ? (
            <AssignGroupsPicker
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

      <AdminStepFooter
        stepIndex={stepIndex}
        isLast={isLast}
        ready={ready}
        busy={busy}
        onBack={() => setStep(steps[stepIndex - 1])}
        onNext={() => (isLast ? finish() : setStep(steps[stepIndex + 1]))}
        lastLabel={access === 'member' || !canAssignAccess ? 'Approve' : 'Approve & Appoint'}
        busyLabel="Approving..."
      />
    </div>
  );
}
