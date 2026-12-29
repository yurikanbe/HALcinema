import { describe, expect, it } from 'vitest';
import { sanitizeRole, validateRole } from '@/app/admin/(console)/roles/validation';
import { validateAccount, type AccountInput } from '@/app/admin/(console)/accounts/validation';

// ロールの入力チェック
describe('validateRole', () => {
  it('ロール名と権限1つ以上が必須', () => {
    expect(Object.keys(validateRole({ name: '', description: '', permissions: [] })).sort()).toEqual(['name', 'permissions']);
  });

  it('知らない権限のキーは受け付けない', () => {
    expect(validateRole({ name: '受付', description: '', permissions: ['accounts.manage'] }).permissions).toBeDefined();
  });

  it('文字数の上限', () => {
    const e = validateRole({ name: 'あ'.repeat(51), description: 'い'.repeat(201), permissions: ['sales.view'] });
    expect(e.name).toContain('50文字');
    expect(e.description).toContain('200文字');
  });

  it('正しい入力ならエラーなし', () => {
    expect(validateRole({ name: '受付スタッフ', description: '', permissions: ['schedules.view'] })).toEqual({});
  });
});

// ロールの入力値の整え方
describe('sanitizeRole', () => {
  it('文字列以外の権限は捨て、前後の空白を取る', () => {
    expect(sanitizeRole({ name: ' 受付 ', permissions: ['sales.view', 3, null] })).toEqual({ name: '受付', description: '', permissions: ['sales.view'] });
    expect(sanitizeRole(null)).toEqual({ name: '', description: '', permissions: [] });
  });
});

// アカウントの入力チェック（ロール）
describe('validateAccount のロール', () => {
  const base: AccountInput = { name: '山田', email: 'yamada@example.com', role: 'STAFF', status: 'ACTIVE', staffRoleId: '1', password: '' };

  it('運営スタッフはロールが必須', () => {
    expect(validateAccount({ ...base, staffRoleId: '' }, false).staffRoleId).toBeDefined();
    expect(validateAccount(base, false)).toEqual({});
  });

  it('ロールの ID が数字でなければエラー', () => {
    expect(validateAccount({ ...base, staffRoleId: '1 or 1=1' }, false).staffRoleId).toBeDefined();
  });

  it('運営管理者はロールを選ばなくてよい', () => {
    expect(validateAccount({ ...base, role: 'ADMIN', staffRoleId: '' }, false)).toEqual({});
  });
});
