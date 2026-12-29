import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ sessionUserId: null as string | null, user: null as Record<string, unknown> | null }));

vi.mock('react', async (importOriginal) => ({ ...(await importOriginal<typeof import('react')>()), cache: <T,>(fn: T) => fn }));
vi.mock('@/lib/auth', () => ({ auth: async () => (state.sessionUserId ? { user: { id: state.sessionUserId } } : null) }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: async () => state.user } } }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

import { getAdminUser, requireAdminAction, requireAdminPage } from '@/lib/admin/session';

/** テスト用の運営ユーザー（DB の行） */
function dbUser(overrides: Record<string, unknown> = {}) {
  return { id: 'u1', name: 'スタッフ', role: 'STAFF', status: 'ACTIVE', staffRole: { name: '受付スタッフ', permissions: ['members.view'] }, ...overrides };
}

// ログイン中の運営ユーザーと権限の確認
describe('getAdminUser', () => {
  beforeEach(() => {
    state.sessionUserId = 'u1';
    state.user = dbUser();
  });

  it('運営スタッフはロール名と、ロールの権限を持つ', async () => {
    expect(await getAdminUser()).toEqual({ id: 'u1', name: 'スタッフ', role: 'STAFF', roleLabel: '受付スタッフ', permissions: ['members.view'] });
  });

  it('運営管理者はすべての権限を持つ', async () => {
    state.user = dbUser({ role: 'ADMIN', staffRole: null });
    const user = await getAdminUser();
    expect(user?.roleLabel).toBe('運営管理者');
    expect(user?.permissions).toContain('pricing.manage');
  });

  it('会員・停止中・未ログインは運営ユーザーにならない', async () => {
    state.user = dbUser({ role: 'MEMBER' });
    expect(await getAdminUser()).toBeNull();
    state.user = dbUser({ status: 'SUSPENDED' });
    expect(await getAdminUser()).toBeNull();
    state.sessionUserId = null;
    expect(await getAdminUser()).toBeNull();
  });
});

// 画面と操作の権限
describe('requireAdminPage と requireAdminAction', () => {
  beforeEach(() => {
    state.sessionUserId = 'u1';
    state.user = dbUser();
  });

  it('権限があれば運営ユーザーを返す', async () => {
    await expect(requireAdminPage({ permission: 'members.view' })).resolves.toMatchObject({ id: 'u1' });
    await expect(requireAdminAction({ permission: 'members.view' })).resolves.toMatchObject({ id: 'u1' });
  });

  it('権限がない画面はダッシュボードで E0010 を出す', async () => {
    await expect(requireAdminPage({ permission: 'members.suspend' })).rejects.toThrow('REDIRECT:/admin?msg=E0010');
  });

  it('権限がない操作は FORBIDDEN', async () => {
    await expect(requireAdminAction({ permission: 'members.suspend' })).rejects.toThrow('FORBIDDEN');
    await expect(requireAdminAction({ adminOnly: true })).rejects.toThrow('FORBIDDEN');
  });

  it('未ログインならログイン画面へ、操作は UNAUTHORIZED', async () => {
    state.sessionUserId = null;
    await expect(requireAdminPage()).rejects.toThrow('REDIRECT:/admin/login');
    await expect(requireAdminAction()).rejects.toThrow('UNAUTHORIZED');
  });
});
