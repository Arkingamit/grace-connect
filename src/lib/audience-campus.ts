/** Campus used when deciding who is in an audience. Core leaders keep a home campus. */
export function audienceCampusId(user: { campusId?: string; homeCampusId?: string }) {
  if (user.campusId === 'global' && user.homeCampusId) return user.homeCampusId;
  return user.campusId || '';
}
