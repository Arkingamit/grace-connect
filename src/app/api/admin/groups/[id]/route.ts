import { NextResponse } from 'next/server';
import { requireAdmin, requireAdminWithScope } from '@/lib/api-auth';
import connectToDatabase from '@/lib/db';
import Group from '@/models/Group';
import { logActivityFromAdmin } from '@/lib/activity-logger';

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminWithScope();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (admin.role === 'group_leader') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    await connectToDatabase();
    const { id } = await params;
    const body = await req.json();
    const group = await Group.findById(id);
    if (!group) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 });
    }

    if (admin.role === 'campus_leader' && group.scope !== admin.campusId) {
      return NextResponse.json({ error: 'Forbidden: Different campus' }, { status: 403 });
    }

    const oldName = group.name;
    group.name = body.name || group.name;
    if (admin.role !== 'campus_leader') {
      group.scope = body.scope || group.scope;
    }
    
    if (body.coreGroupId !== undefined) {
      if (body.coreGroupId === null || body.coreGroupId === '') {
        group.coreGroupId = null;
      } else {
        const coreGroup = await Group.findById(body.coreGroupId);
        if (!coreGroup || coreGroup.scope !== 'global') {
          return NextResponse.json({ error: 'Invalid core group' }, { status: 400 });
        }
        group.coreGroupId = body.coreGroupId;
      }
    }
    
    await group.save();

    if (oldName !== group.name) {
      const User = (await import('@/models/User')).default;
      await User.updateMany(
        { groups: oldName },
        { $set: { "groups.$": group.name } }
      );
    }
    
    if (body.leaderId) {
      const User = (await import('@/models/User')).default;
      const leader = await User.findById(body.leaderId);
      if (leader) {
        const canElevate = leader.role === 'member' || leader.role === 'group_leader';
        const leaderCampusId = group.scope === 'global' ? 'global' : group.scope;
        const nextGroups = Array.from(new Set([...(leader.groups || []), group.name]));
        
        const update: Record<string, unknown> = { groups: nextGroups };
        if ((leader.leaderGroups || []).length > 0) {
          update.leaderGroups = Array.from(new Set([...(leader.leaderGroups || []), group.name]));
        }
        if (canElevate && leader.role === 'member') {
          update.role = 'group_leader';
          update.campusId = leaderCampusId;
        }
        
        await User.findByIdAndUpdate(body.leaderId, update);
      }
    }

    await logActivityFromAdmin(admin, {
      action: 'UPDATE',
      entityType: 'group',
      entityId: id,
      entityTitle: group.name || 'Group',
      campusId: group.scope !== 'global' ? group.scope : '',
      details: {
        nameChanged: oldName !== group.name,
        oldName,
        newName: group.name,
        scope: group.scope,
      },
    });

    return NextResponse.json(group);
  } catch (error: any) {
    if (error.code === 11000) {
      return NextResponse.json({ error: 'A group with this name already exists' }, { status: 409 });
    }
    console.error('Error updating group:', error);
    return NextResponse.json({ error: 'Failed to update group' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdminWithScope();
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (admin.role === 'group_leader') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    await connectToDatabase();
    const { id } = await params;
    const group = await Group.findById(id);

    if (!group) {
      return NextResponse.json({ error: 'Group not found' }, { status: 404 });
    }

    if (admin.role === 'campus_leader' && group.scope !== admin.campusId) {
      return NextResponse.json({ error: 'Forbidden: Different campus' }, { status: 403 });
    }

    const deleteLinked = new URL(req.url).searchParams.get('deleteLinked') === '1';
    const deleted: { id: string; name: string }[] = [];

    if (group.scope === 'global' && deleteLinked) {
      const linked = await Group.find({ coreGroupId: group._id });
      if (linked.length > 0) {
        await Group.deleteMany({ coreGroupId: group._id });
        for (const campusGroup of linked) {
          deleted.push({ id: String(campusGroup._id), name: campusGroup.name });
        }
      }
    } else if (group.scope === 'global') {
      await Group.updateMany({ coreGroupId: group._id }, { $set: { coreGroupId: null } });
    }

    await Group.findByIdAndDelete(id);
    deleted.push({ id, name: group.name || 'Group' });

    await logActivityFromAdmin(admin, {
      action: 'DELETE',
      entityType: 'group',
      entityId: id,
      entityTitle: group.name || 'Group',
      campusId: group.scope !== 'global' ? group.scope : '',
      details: { deleteLinked, removed: deleted.length },
    });

    return NextResponse.json({ message: 'Group deleted successfully', deleted });
  } catch (error: any) {
    console.error('Error deleting group:', error);
    return NextResponse.json({ error: 'Failed to delete group' }, { status: 500 });
  }
}
