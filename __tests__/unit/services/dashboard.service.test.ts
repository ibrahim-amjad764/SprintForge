// __tests__/unit/services/dashboard.service.test.ts
//
// getDashboardData: scope resolution, parallel counts, attention
// query contract, and empty-workspace behavior.

import { describe, it, expect, beforeAll, beforeEach, jest } from '@jest/globals';

jest.mock('@/models/Task', () => ({
  __esModule: true,
  default: {
    countDocuments: jest.fn(),
    find: jest.fn(),
  },
}));

jest.mock('@/models/Project', () => ({
  __esModule: true,
  default: {
    find: jest.fn(),
    countDocuments: jest.fn(),
  },
}));

jest.mock('@/models/WorkspaceMember', () => ({
  __esModule: true,
  default: {
    countDocuments: jest.fn(),
  },
}));

jest.mock('@/lib/authorization', () => ({
  getUserWorkspaceIds: jest.fn(),
  getUserProjectIds: jest.fn(),
}));

type Svc = typeof import('@/services/dashboard.service');

let getDashboardData: Svc['getDashboardData'];
let getDashboardStats: Svc['getDashboardStats'];
let mockTaskCount: jest.Mock;
let mockTaskFind: jest.Mock;
let mockProjectFind: jest.Mock;
let mockProjectCount: jest.Mock;
let mockMemberCount: jest.Mock;
let mockWorkspaceIds: jest.Mock;
let mockProjectIds: jest.Mock;

// Chainable query stub for Task.find().populate().populate().sort().limit().lean()
function taskFindChain(result: unknown[]) {
  const chain: Record<string, jest.Mock> = {};
  chain.populate = jest.fn(() => chain);
  chain.sort = jest.fn(() => chain);
  chain.limit = jest.fn(() => chain);
  chain.lean = jest.fn(async () => result);
  return chain;
}

beforeAll(async () => {
  const svc = await import('@/services/dashboard.service');
  getDashboardData = svc.getDashboardData;
  getDashboardStats = svc.getDashboardStats;
  const Task = (await import('@/models/Task')).default as unknown as {
    countDocuments: jest.Mock;
    find: jest.Mock;
  };
  const Project = (await import('@/models/Project')).default as unknown as {
    find: jest.Mock;
    countDocuments: jest.Mock;
  };
  const WorkspaceMember = (await import('@/models/WorkspaceMember')).default as unknown as {
    countDocuments: jest.Mock;
  };
  const auth = await import('@/lib/authorization');
  mockTaskCount = Task.countDocuments as jest.Mock;
  mockTaskFind = Task.find as jest.Mock;
  mockProjectFind = Project.find as jest.Mock;
  mockProjectCount = Project.countDocuments as jest.Mock;
  mockMemberCount = WorkspaceMember.countDocuments as jest.Mock;
  mockWorkspaceIds = auth.getUserWorkspaceIds as jest.Mock;
  mockProjectIds = auth.getUserProjectIds as jest.Mock;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockWorkspaceIds.mockResolvedValue(['ws-1']);
  mockProjectIds.mockResolvedValue(['p-1']);
  mockProjectFind.mockReturnValue({
    select: jest.fn(() => ({ lean: jest.fn(async () => [{ _id: 'p-1' }]) })),
  });
  // Simulate Mongo semantics: an $in: [] scope matches nothing → 0
  const scoped = (n: number) =>
    jest.fn(async (arg: { $in?: unknown[] } | Record<string, unknown>) =>
      JSON.stringify(arg).includes('"$in":[]') ? 0 : n,
    );
  mockTaskCount.mockImplementation(scoped(10));
  mockProjectCount.mockImplementation(scoped(3));
  mockMemberCount.mockImplementation(scoped(4));
  mockTaskFind.mockReturnValue(taskFindChain([]));
});

describe('getDashboardData', () => {
  it('returns stats, counts, attention and primary workspace', async () => {
    mockTaskFind.mockReturnValue(taskFindChain([{ _id: 't-1', title: 'Fix bug' }]));
    const data = await getDashboardData('user-1');

    expect(data.stats).toEqual({ total: 10, completed: 10, pending: 10, overdue: 10 });
    expect(data.projects).toBe(3);
    expect(data.members).toBe(4);
    expect(data.primaryWorkspaceId).toBe('ws-1');
    expect(data.attention).toHaveLength(1);
  });

  it('scopes every query to the user workspace/project ids', async () => {
    await getDashboardData('user-1');

    expect(mockProjectFind).toHaveBeenCalledWith({
      workspace: { $in: ['ws-1'] },
    });
    expect(mockTaskCount).toHaveBeenCalledWith({
      project: { $in: ['p-1'] },
    });
    expect(mockProjectCount).toHaveBeenCalledWith({
      workspace: { $in: ['ws-1'] },
    });
    expect(mockMemberCount).toHaveBeenCalledWith({
      workspace: { $in: ['ws-1'] },
    });
    // Attention query must exclude completed tasks and require a dueDate window
    const attentionArg = mockTaskFind.mock.calls[0][0];
    expect(attentionArg.status).toEqual({ $ne: 'COMPLETED' });
    expect(attentionArg.$or).toHaveLength(2);
  });

  it('returns empty data when user has no workspaces', async () => {
    mockWorkspaceIds.mockResolvedValue([]);
    mockProjectFind.mockReturnValue({
      select: jest.fn(() => ({ lean: jest.fn(async () => []) })),
    });
    const data = await getDashboardData('user-1');

    expect(data.projects).toBe(0);
    expect(data.members).toBe(0);
    expect(data.primaryWorkspaceId).toBeNull();
    expect(data.attention).toEqual([]);
    // Task scope is an empty $in — counts still issued but match nothing
    expect(mockTaskCount).toHaveBeenCalledWith({ project: { $in: [] } });
  });
});

describe('getDashboardStats (legacy)', () => {
  it('still returns the four task counts', async () => {
    const stats = await getDashboardStats('user-1');
    expect(stats).toEqual({ total: 10, completed: 10, pending: 10, overdue: 10 });
    expect(mockProjectIds).toHaveBeenCalledWith('user-1');
  });
});
