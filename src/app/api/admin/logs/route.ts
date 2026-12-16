import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/db';
import ActivityLog from '@/models/ActivityLog';
import { requireAdmin } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Only IT Team (super_admin / it_team), Admin, or users with logs permission can access audit logs
  const isAuthorized =
    admin.role === 'super_admin' ||
    admin.role === 'it_team' ||
    admin.role === 'admin' ||
    (Array.isArray(admin.permissions) && admin.permissions.some((p: string) => p.startsWith('logs:')));

  if (!isAuthorized) {
    return NextResponse.json({ error: 'Forbidden: IT Team or Admin access required' }, { status: 403 });
  }

  try {
    await connectToDatabase();
    const url = new URL(req.url);

    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '25', 10)));
    const entityType = url.searchParams.get('entityType');
    const action = url.searchParams.get('action');
    const search = url.searchParams.get('search');
    const startDate = url.searchParams.get('startDate');
    const endDate = url.searchParams.get('endDate');

    const query: any = {};

    if (entityType && entityType !== 'all') {
      query.entityType = entityType;
    }

    if (action && action !== 'all') {
      query.action = action;
    }

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        query.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    if (search && search.trim()) {
      const q = search.trim();
      query.$or = [
        { entityTitle: { $regex: q, $options: 'i' } },
        { userName: { $regex: q, $options: 'i' } },
        { userEmail: { $regex: q, $options: 'i' } },
        { action: { $regex: q, $options: 'i' } },
        { entityType: { $regex: q, $options: 'i' } },
      ];
    }

    const skip = (page - 1) * limit;

    const [logs, total, totalAll, todayCount, creates, updates, deletes, approvals] = await Promise.all([
      ActivityLog.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      ActivityLog.countDocuments(query),
      ActivityLog.countDocuments({}),
      ActivityLog.countDocuments({
        createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      }),
      ActivityLog.countDocuments({ action: { $in: ['CREATE', 'PUBLISH'] } }),
      ActivityLog.countDocuments({ action: 'UPDATE' }),
      ActivityLog.countDocuments({ action: 'DELETE' }),
      ActivityLog.countDocuments({ action: { $in: ['APPROVE', 'ROLE_CHANGE'] } }),
    ]);

    return NextResponse.json({
      logs,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      stats: {
        totalAll,
        todayCount,
        creates,
        updates,
        deletes,
        approvals,
      },
    });
  } catch (error: any) {
    console.error('Error fetching activity logs:', error);
    return NextResponse.json({ error: 'Failed to fetch activity logs' }, { status: 500 });
  }
}
