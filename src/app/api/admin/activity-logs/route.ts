import { NextResponse } from 'next/server';
import { requireAdminWithScope } from '@/lib/api-auth';
import connectToDatabase from '@/lib/db';
import ActivityLog from '@/models/ActivityLog';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await requireAdminWithScope();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const isFullAdmin = admin.role === 'admin' || admin.role === 'super_admin' || admin.role === 'it_team';
  const logPerms = (admin.permissions || []).filter((permission) => permission.startsWith('logs:'));
  if (!isFullAdmin && logPerms.length === 0) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  try {
    await connectToDatabase();
    const { searchParams } = new URL(req.url);
    const action = searchParams.get('action') || '';
    const entityType = searchParams.get('entityType') || '';
    const q = (searchParams.get('q') || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const limit = Math.min(200, Math.max(1, Number(searchParams.get('limit')) || 80));

    const query: Record<string, unknown> = {};
    if (!isFullAdmin && !logPerms.includes('logs:global')) {
      const campusIds = logPerms.map((permission) => permission.slice('logs:'.length)).filter(Boolean);
      query.campusId = { $in: campusIds.length ? campusIds : [admin.campusId] };
    }
    if (action && action !== 'all') query.action = action;
    if (entityType && entityType !== 'all') query.entityType = entityType;
    if (q) {
      query.$or = [
        { userName: { $regex: q, $options: 'i' } },
        { entityTitle: { $regex: q, $options: 'i' } },
        { userEmail: { $regex: q, $options: 'i' } },
      ];
    }

    const logs = await ActivityLog.find(query).sort({ createdAt: -1 }).limit(limit).lean();
    return NextResponse.json(logs.map((log) => ({
      id: String(log._id),
      userName: log.userName,
      userRole: log.userRole,
      action: log.action,
      entityType: log.entityType,
      entityTitle: log.entityTitle,
      campusName: log.campusName || '',
      createdAt: log.createdAt,
    })));
  } catch {
    return NextResponse.json({ error: 'Failed to load activity logs' }, { status: 500 });
  }
}
