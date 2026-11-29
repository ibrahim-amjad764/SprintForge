// app/api/workspaces/[id]/members/[memberId]/route.ts
import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import WorkspaceMember from '@/models/WorkspaceMember';
import { updateWorkspaceMember, removeWorkspaceMember } from '@/services/workspace.service';
import { successResponse, errorResponse } from '@/utils/response';
import { requireSession } from '@/lib/session';
import { getWorkspaceMembership } from '@/lib/authorization';
import type { WorkspaceRole } from '@/models/WorkspaceMember';
import { apiError } from '@/utils/error-handler';
import { recordActivity } from '@/services/activity.service';
import User from '@/models/User';

const VALID_ROLES: WorkspaceRole[] = ['OWNER', 'ADMIN', 'EDITOR', 'COMMENTER', 'VIEWER'];
const ADMIN_ROLES: WorkspaceRole[] = ['OWNER', 'ADMIN'];

/*
    Resolve the member document and verify it belongs to the
    workspace in the URL — prevents cross-workspace memberId IDOR.
*/
async function getAuthorizedMember(
  workspaceId: string,
  memberId: string,
  userId: string,
) {
  const membership = await getWorkspaceMembership(workspaceId, userId);
  if (!membership || !ADMIN_ROLES.includes(membership.role)) {
    return null;
  }

  const member = await WorkspaceMember.findById(memberId)
    .select('workspace role user')
    .lean();

  if (!member || String(member.workspace) !== workspaceId) {
    return null;
  }

  return member;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const auth = await requireSession(request);
    if (auth.response) return auth.response;
    const userId = auth.user.userId;

    await connectDB();
    const { id, memberId } = await context.params;
    const body = await request.json();

    const member = await getAuthorizedMember(id, memberId, userId);
    if (!member) {
      return errorResponse('Forbidden', 403);
    }

    // Never trust client-supplied role — validate against the enum
    const role = VALID_ROLES.includes(body.role) ? body.role : member.role;
    if (role === 'OWNER') {
      const caller = await getWorkspaceMembership(id, userId);
      if (caller?.role !== 'OWNER') {
        return errorResponse('Forbidden', 403);
      }
    }

    const updated = await updateWorkspaceMember(memberId, role);

    void Promise.resolve()
      .then(() => User.findById(member.user).select('name').lean())
      .then((u) => {
        recordActivity({
          workspace: id,
          user: userId,
          category: 'member',
          action: 'updated',
          message: `updated ${u?.name ?? 'a member'}'s role to ${role}`,
          resourceName: u?.name,
        });
      })
      .catch(() => {});

    return successResponse(updated, 'Member role updated');
  } catch (error) {
    return apiError(error, 'Server error');
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> }
) {
  try {
    const auth = await requireSession(request);
    if (auth.response) return auth.response;
    const userId = auth.user.userId;

    await connectDB();
    const { id, memberId } = await context.params;

    const member = await getAuthorizedMember(id, memberId, userId);
    if (!member) {
      return errorResponse('Forbidden', 403);
    }

    // An admin cannot remove the workspace owner
    if (member.role === 'OWNER') {
      const caller = await getWorkspaceMembership(id, userId);
      if (caller?.role !== 'OWNER') {
        return errorResponse('Forbidden', 403);
      }
    }

    await removeWorkspaceMember(memberId);

    void Promise.resolve()
      .then(() => User.findById(member.user).select('name').lean())
      .then((u) => {
        recordActivity({
          workspace: id,
          user: userId,
          category: 'member',
          action: 'removed',
          message: `removed ${u?.name ?? 'a member'} from the workspace`,
          resourceName: u?.name,
        });
      })
      .catch(() => {});

    return successResponse(null, 'Member removed');
  } catch (error) {
    return apiError(error, 'Server error');
  }
}
