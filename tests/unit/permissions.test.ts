import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSIONS,
  can,
  isAllowed,
  isPermission,
  normalizePermissions,
  permissionLabel,
  permissionsFor,
  togglePermission,
  type PermissionHolder,
} from '@/lib/admin/permissions';

/** テスト用の運営スタッフ */
function staff(...permissions: Parameters<typeof normalizePermissions>[0][number][]): PermissionHolder {
  return { role: 'STAFF', permissions: normalizePermissions(permissions) };
}

const admin: PermissionHolder = { role: 'ADMIN', permissions: [] };

// 権限の一覧
describe('ALL_PERMISSIONS', () => {
  it('キーに重複がない', () => {
    expect(new Set(ALL_PERMISSIONS).size).toBe(ALL_PERMISSIONS.length);
  });

  it('すべてに表示名がある', () => {
    for (const p of ALL_PERMISSIONS) expect(permissionLabel(p)).not.toBe(p);
  });
});

// 保存されている権限の整理
describe('normalizePermissions', () => {
  it('知らないキーや文字列以外は捨てる', () => {
    expect(normalizePermissions(['movies.view', 'unknown', 1, null])).toEqual(['movies.view']);
  });

  it('編集する権限には見る権限が付く', () => {
    expect(normalizePermissions(['movies.edit'])).toEqual(['movies.view', 'movies.edit']);
    expect(normalizePermissions(['facilities.edit'])).toEqual(['facilities.view', 'facilities.inspect', 'facilities.edit']);
    expect(normalizePermissions(['members.suspend'])).toEqual(['members.view', 'members.suspend']);
  });

  it('重複を除き、定義の順に並べる', () => {
    expect(normalizePermissions(['sales.view', 'movies.view', 'sales.view'])).toEqual(['movies.view', 'sales.view']);
  });
});

// 運営ユーザーの権限
describe('permissionsFor', () => {
  it('運営管理者はロールに関係なくすべて持つ', () => {
    expect(permissionsFor('ADMIN', [])).toEqual(ALL_PERMISSIONS);
  });

  it('運営スタッフはロールの権限だけ。ロールがなければ何もない', () => {
    expect(permissionsFor('STAFF', ['schedules.view'])).toEqual(['schedules.view']);
    expect(permissionsFor('STAFF', null)).toEqual([]);
  });
});

// 権限の確認
describe('can と isAllowed', () => {
  it('運営管理者はすべて許す', () => {
    expect(can(admin, 'pricing.manage')).toBe(true);
    expect(isAllowed(admin, { adminOnly: true })).toBe(true);
  });

  it('運営スタッフは持っている権限だけ許す', () => {
    const user = staff('movies.view');
    expect(can(user, 'movies.view')).toBe(true);
    expect(can(user, 'movies.edit')).toBe(false);
    expect(isAllowed(user, { permission: 'movies.edit' })).toBe(false);
  });

  it('運営管理者だけの画面は、どんな権限を持っていても運営スタッフには許さない', () => {
    expect(isAllowed(staff(...ALL_PERMISSIONS), { adminOnly: true })).toBe(false);
  });

  it('権限を並べたときは、どれか1つを持っていれば許す', () => {
    expect(isAllowed(staff('schedules.edit'), { permission: ['announcements.manage', 'schedules.edit'] })).toBe(true);
    expect(isAllowed(staff('movies.view'), { permission: ['announcements.manage', 'schedules.edit'] })).toBe(false);
  });

  it('条件がなければ、ログインしている運営ユーザーなら許す', () => {
    expect(isAllowed(staff())).toBe(true);
  });
});

// フォームでの付け外し
describe('togglePermission', () => {
  it('編集する権限を付けると見る権限も付く', () => {
    expect(togglePermission([], 'schedules.edit', true)).toEqual(['schedules.view', 'schedules.edit']);
  });

  it('見る権限を外すと、それを前提にした権限も外れる', () => {
    expect(togglePermission(['facilities.view', 'facilities.inspect', 'facilities.edit', 'sales.view'], 'facilities.view', false)).toEqual(['sales.view']);
  });

  it('編集する権限だけを外すと、見る権限は残る', () => {
    expect(togglePermission(['movies.view', 'movies.edit'], 'movies.edit', false)).toEqual(['movies.view']);
  });
});

// 権限のキーか
describe('isPermission', () => {
  it('定義にあるキーだけ true', () => {
    expect(isPermission('sales.view')).toBe(true);
    expect(isPermission('accounts.manage')).toBe(false);
  });
});
