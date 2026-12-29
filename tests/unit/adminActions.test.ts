import { beforeEach, describe, expect, it, vi } from 'vitest';

const actor = vi.hoisted(() => ({ current: { id: 'admin1', name: '管理者', role: 'ADMIN', roleLabel: '運営管理者', permissions: [] as string[] } as Record<string, unknown> | null }));
const db = vi.hoisted(() => ({
  roleRow: [{ name: '受付スタッフ' }] as { name: string }[],
  usersWithRole: 0,
  deletedRoles: [] as bigint[],
  facility: { name: '映写機', lastInspectedOn: new Date('2026-12-01T00:00:00Z'), inspectionIntervalDays: 30 } as Record<string, unknown> | null,
  facilityUpdates: [] as Record<string, unknown>[],
  logs: [] as Record<string, unknown>[],
  staffRole: { id: BigInt(5), name: '受付スタッフ' } as { id: bigint; name: string } | null,
  createdUsers: [] as Record<string, unknown>[],
}));
const audits = vi.hoisted(() => [] as { action: string; summary: string }[]);

vi.mock('@/lib/admin/session', () => ({
  requireAdminAction: async (rule: { permission?: string; adminOnly?: boolean } = {}) => {
    const user = actor.current;
    if (!user) throw new Error('UNAUTHORIZED');
    const perms = user.permissions as string[];
    if (user.role !== 'ADMIN' && (rule.adminOnly || (rule.permission && !perms.includes(rule.permission)))) throw new Error('FORBIDDEN');
    return user;
  },
}));
vi.mock('@/lib/admin/auditLog', () => ({ recordAudit: async (_a: unknown, entry: { action: string; summary: string }) => audits.push(entry) }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock('@/lib/api/authPayload', () => ({ createMemberId: () => 'M0001' }));
vi.mock('bcryptjs', () => ({ default: { hash: async () => 'hashed' } }));
vi.mock('@/lib/prisma', () => {
  const tx = {
    $queryRaw: async () => db.roleRow,
    user: { count: async () => db.usersWithRole },
    staffRole: {
      delete: async ({ where }: { where: { id: bigint } }) => db.deletedRoles.push(where.id),
    },
    facility: {
      findUnique: async () => db.facility,
      update: async ({ data }: { data: Record<string, unknown> }) => db.facilityUpdates.push(data),
    },
    facilityMaintenanceLog: { create: async ({ data }: { data: Record<string, unknown> }) => db.logs.push(data) },
  };
  return {
    prisma: {
      $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
      staffRole: { findUnique: async () => db.staffRole },
      user: {
        findFirst: async () => null,
        create: async ({ data }: { data: Record<string, unknown> }) => {
          db.createdUsers.push(data);
          return { id: 'new1' };
        },
      },
    },
  };
});

import { deleteRole } from '@/app/admin/(console)/roles/actions';
import { addFacilityLog } from '@/app/admin/(console)/facilities/actions';
import { createAccount } from '@/app/admin/(console)/accounts/actions';

/** 運営スタッフとしてログインしている状態にする */
function loginAsStaff(...permissions: string[]) {
  actor.current = { id: 'staff1', name: 'スタッフ', role: 'STAFF', roleLabel: '受付', permissions };
}

beforeEach(() => {
  actor.current = { id: 'admin1', name: '管理者', role: 'ADMIN', roleLabel: '運営管理者', permissions: [] };
  db.roleRow = [{ name: '受付スタッフ' }];
  db.usersWithRole = 0;
  db.deletedRoles = [];
  db.facility = { name: '映写機', lastInspectedOn: new Date('2026-12-01T00:00:00Z'), inspectionIntervalDays: 30 };
  db.facilityUpdates = [];
  db.logs = [];
  db.staffRole = { id: BigInt(5), name: '受付スタッフ' };
  db.createdUsers = [];
  audits.length = 0;
});

// ロールの削除
describe('deleteRole', () => {
  it('アカウントに割り当て中のロールは消さない', async () => {
    db.usersWithRole = 2;
    const result = await deleteRole('5');
    expect(result.errors._form).toContain('2件のアカウント');
    expect(db.deletedRoles).toEqual([]);
  });

  it('使われていなければ消して操作履歴を残す', async () => {
    await expect(deleteRole('5')).rejects.toThrow('REDIRECT:/admin/roles?msg=I0002');
    expect(db.deletedRoles).toEqual([BigInt(5)]);
    expect(audits[0]).toMatchObject({ action: 'ROLE_DELETE' });
  });

  it('運営スタッフは、どんな権限があっても消せない', async () => {
    loginAsStaff('facilities.edit', 'members.suspend');
    await expect(deleteRole('5')).rejects.toThrow('FORBIDDEN');
  });

  it('ID が数字でなければ何もしない', async () => {
    expect((await deleteRole('5; drop')).errors._form).toBeDefined();
  });
});

// 設備の点検・故障の記録
describe('addFacilityLog', () => {
  const inspection = { kind: 'INSPECTION', performedOn: '2026-12-20', statusAfter: 'OPERATIONAL', summary: '異常なし' };

  it('点検を記録すると、前回の点検日と次の点検日を進める', async () => {
    await expect(addFacilityLog('9', inspection)).rejects.toThrow('REDIRECT:/admin/facilities/9?msg=I0001');
    expect(db.logs[0]).toMatchObject({ kind: 'INSPECTION', actorId: 'admin1', summary: '異常なし' });
    expect(db.facilityUpdates[0]).toEqual({
      status: 'OPERATIONAL',
      lastInspectedOn: new Date('2026-12-20T00:00:00Z'),
      nextInspectionOn: new Date('2027-01-19T00:00:00Z'),
    });
  });

  it('前回より古い点検や故障の記録では、点検日を変えず状態だけ変える', async () => {
    await expect(addFacilityLog('9', { ...inspection, performedOn: '2026-11-01' })).rejects.toThrow('REDIRECT');
    await expect(addFacilityLog('9', { kind: 'TROUBLE', performedOn: '2026-12-20', statusAfter: 'BROKEN', summary: '映らない' })).rejects.toThrow('REDIRECT');
    expect(db.facilityUpdates).toEqual([{ status: 'OPERATIONAL' }, { status: 'BROKEN' }]);
  });

  it('記録する権限のない運営スタッフは記録できない', async () => {
    loginAsStaff('facilities.view');
    await expect(addFacilityLog('9', inspection)).rejects.toThrow('FORBIDDEN');
    loginAsStaff('facilities.view', 'facilities.inspect');
    await expect(addFacilityLog('9', inspection)).rejects.toThrow('REDIRECT');
  });

  it('入力に誤りがあれば記録しない', async () => {
    const result = await addFacilityLog('9', { ...inspection, summary: '' });
    expect(result.errors.summary).toBeDefined();
    expect(db.logs).toEqual([]);
  });

  it('設備がなければエラー', async () => {
    db.facility = null;
    expect((await addFacilityLog('9', inspection)).errors._form).toBeDefined();
  });
});

// アカウントの登録（ロールの割り当て）
describe('createAccount', () => {
  const input = { name: '新人', email: 'new@example.com', role: 'STAFF', status: 'ACTIVE', staffRoleId: '5', password: 'abcd1234' };

  it('運営スタッフにはロールを割り当てて登録する', async () => {
    await expect(createAccount(input)).rejects.toThrow('REDIRECT:/admin/accounts?msg=I0001');
    expect(db.createdUsers[0]).toMatchObject({ role: 'STAFF', staffRoleId: BigInt(5) });
    expect(audits[0].summary).toContain('運営スタッフ（受付スタッフ）');
  });

  it('ないロールは選べない', async () => {
    db.staffRole = null;
    expect((await createAccount(input)).errors.staffRoleId).toBeDefined();
    expect(db.createdUsers).toEqual([]);
  });

  it('運営管理者にはロールを付けない', async () => {
    await expect(createAccount({ ...input, role: 'ADMIN', staffRoleId: '' })).rejects.toThrow('REDIRECT');
    expect(db.createdUsers[0]).toMatchObject({ role: 'ADMIN', staffRoleId: null });
  });
});
