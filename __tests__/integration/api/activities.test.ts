// __tests__/integration/api/activities.test.ts
//
// Workspace-scoped activity feed: auth, IDOR, pagination contract,
// and legacy task-scoped compatibility.

import type { NextRequest } from 'next/server';
import { errorResponse } from '@/utils/response';
import type { AuthResult } from '@/lib/auth';

jest.mock('@/lib/session', () => ({
  requireSession: jest.fn(),
}));

jest.mock('@/lib/db', () => ({
  connectDB: jest.fn(async () => {}),
}));

jest.mock('@/lib/authorization', () => ({
  getWorkspaceMembership: jest.fn(async () => ({ workspaceId: 'ws-1', role: 'EDITOR' })),
  getMembershipForTask: jest.fn(async () => ({ workspaceId: 'ws-1', role: 'EDITOR' })),
}));

jest.mock('@/services/activity.service', () => ({
  getActivities: jest.fn(async () => [{ _id: 'a1' }]),
  getActivitiesByWorkspaces: jest.fn(async () => ({ items: [{ _id: 'w1' }], total: 1 })),
}));

import { requireSession } from '@/lib/session';
import {
  getWorkspaceMembership,
  getMembershipForTask,
} from '@/lib/authorization';
import {
  getActivities,
  getActivitiesByWorkspaces,
} from '@/services/activity.service';
import { GET } from '@/app/api/activities/route';

const mockRequireSession = requireSession as jest.Mock;
const mockWsMembership = getWorkspaceMembership as jest.Mock;
const mockTaskMembership = getMembershipForTask as jest.Mock;
const mockGetActivities = getActivities as jest.Mock;
const mockGetByWorkspaces = getActivitiesByWorkspaces as jest.Mock;

const authed: AuthResult = {
  user: { userId: 'user-1', role: 'USER' },
  response: null,
} as unknown as AuthResult;
const unauth: AuthResult = {
  user: null,
  response: errorResponse('Not authenticated', 401),
} as unknown as AuthResult;

function req(query = ''): NextRequest {
  return {
    nextUrl: { searchParams: new URLSearchParams(query) },
    headers: new Headers(),
    cookies: { get: () => null },
  } as unknown as NextRequest;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRequireSession.mockResolvedValue(authed);
  mockWsMembership.mockResolvedValue({ workspaceId: 'ws-1', role: 'EDITOR' });
  mockTaskMembership.mockResolvedValue({ workspaceId: 'ws-1', role: 'EDITOR' });
});

describe('GET /api/activities?workspace= — workspace feed', () => {
  it('returns paginated shape and scopes to the workspace', async () => {
    mockGetByWorkspaces.mockResolvedValue({
      items: Array.from({ length: 2 }, (_, i) => ({ _id: `a${i}` })),
      total: 5,
    });
    const res = await GET(req('workspace=ws-1&page=1&limit=2'));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data).toMatchObject({
      total: 5,
      page: 1,
      limit: 2,
      hasMore: true,
    });
    expect(json.data.items).toHaveLength(2);
    expect(mockGetByWorkspaces).toHaveBeenCalledWith(
      ['ws-1'],
      expect.objectContaining({ skip: 0, limit: 2 }),
    );
  });

  it('computes hasMore=false on the last page', async () => {
    mockGetByWorkspaces.mockResolvedValue({
      items: [{ _id: 'a4' }],
      total: 5,
    });
    const res = await GET(req('workspace=ws-1&page=3&limit=2'));
    const json = await res.json();
    expect(json.data.hasMore).toBe(false);
    expect(mockGetByWorkspaces).toHaveBeenCalledWith(
      ['ws-1'],
      expect.objectContaining({ skip: 4, limit: 2 }),
    );
  });

  it('defaults to page 1 / limit 20', async () => {
    const res = await GET(req('workspace=ws-1'));
    expect(res.status).toBe(200);
    expect(mockGetByWorkspaces).toHaveBeenCalledWith(
      ['ws-1'],
      expect.objectContaining({ skip: 0, limit: 20 }),
    );
  });

  it('rejects invalid pagination params with 400', async () => {
    const res = await GET(req('workspace=ws-1&page=0'));
    expect(res.status).toBe(400);
    expect(mockGetByWorkspaces).not.toHaveBeenCalled();
  });

  it('denies non-members with 403 before touching the service', async () => {
    mockWsMembership.mockResolvedValue(null);
    const res = await GET(req('workspace=ws-1'));
    expect(res.status).toBe(403);
    expect(mockGetByWorkspaces).not.toHaveBeenCalled();
  });

  it('returns 401 unauthenticated', async () => {
    mockRequireSession.mockResolvedValue(unauth);
    const res = await GET(req('workspace=ws-1'));
    expect(res.status).toBe(401);
  });
});

describe('GET /api/activities?task= — legacy task feed', () => {
  it('preserves the original array response', async () => {
    const res = await GET(req('task=task-1'));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(Array.isArray(json.data)).toBe(true);
    expect(mockGetActivities).toHaveBeenCalledWith('task-1');
    expect(mockGetByWorkspaces).not.toHaveBeenCalled();
  });

  it('denies users outside the task workspace', async () => {
    mockTaskMembership.mockResolvedValue(null);
    const res = await GET(req('task=task-1'));
    expect(res.status).toBe(403);
    expect(mockGetActivities).not.toHaveBeenCalled();
  });

  it('requires task or workspace param', async () => {
    const res = await GET(req(''));
    expect(res.status).toBe(400);
  });
});
