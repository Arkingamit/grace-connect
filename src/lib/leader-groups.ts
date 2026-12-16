/** Groups a FASL / Core leader may lead and broadcast to. Older leaders lead every group they belong to. */
export function leadingGroups(user: { role?: string; groups?: string[] | null; leaderGroups?: string[] | null }): string[] {
  const groups = user.groups || [];
  if (user.role !== 'group_leader') return groups;
  const led = user.leaderGroups || [];
  return led.length > 0 ? led : groups;
}
