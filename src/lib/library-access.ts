import { verifySession } from '@/lib/auth-utils';
import connectToDatabase from '@/lib/db';
import User from '@/models/User';

export async function requireLibraryStaff() {
  const session = await verifySession();
  if (!session.isAuth || !session.userId) return null;
  if (session.status === 'pending' || session.status === 'rejected') return null;

  await connectToDatabase();
  const user = await User.findById(session.userId).select('role permissions name campusId').lean() as any;
  if (!user) return null;

  const campuses = (Array.isArray(user.permissions) ? user.permissions : [])
    .filter((permission: string) => permission.startsWith('library:') && !permission.endsWith(':global'))
    .map((permission: string) => permission.slice('library:'.length))
    .filter(Boolean);
  const isAdmin = ['admin', 'super_admin', 'it_team'].includes(String(user.role));
  if (!isAdmin && campuses.length === 0) return null;

  return {
    userId: String(session.userId),
    role: String(user.role),
    name: String(user.name || ''),
    campuses,
  };
}
