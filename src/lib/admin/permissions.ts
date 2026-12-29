/** 運営スタッフに割り当てられる権限（ロールに保存するキー）。運営管理者はすべてを持つ */

export const PERMISSION_GROUPS = [
  {
    label: '映画',
    items: [
      { key: 'movies.view', label: '映画の一覧・詳細を見る' },
      { key: 'movies.edit', label: '映画を登録・編集・削除する' },
    ],
  },
  { label: '人物', items: [{ key: 'people.manage', label: '人物を見る・登録・編集・削除する' }] },
  {
    label: '上映スケジュール',
    items: [
      { key: 'schedules.view', label: '上映スケジュールを見る' },
      { key: 'schedules.edit', label: '上映を登録・変更・中止し、並べ替える' },
    ],
  },
  { label: 'スクリーン', items: [{ key: 'screens.manage', label: 'スクリーンを見る・編集する' }] },
  {
    label: '設備',
    items: [
      { key: 'facilities.view', label: '設備の一覧・詳細を見る' },
      { key: 'facilities.inspect', label: '点検・修理・故障を記録する' },
      { key: 'facilities.edit', label: '設備を登録・編集・削除する' },
    ],
  },
  {
    label: '会員',
    items: [
      { key: 'members.view', label: '会員の一覧・詳細を見る' },
      { key: 'members.suspend', label: '会員の利用を停止・再開する' },
    ],
  },
  {
    label: 'お知らせ',
    items: [
      { key: 'announcements.manage', label: '会員へお知らせを配信する' },
      { key: 'siteNews.manage', label: 'サイトのお知らせを掲載する' },
    ],
  },
  { label: '売上', items: [{ key: 'sales.view', label: '売上サマリー・予約一覧を見る（CSV を含む）' }] },
  { label: '館内フード', items: [{ key: 'concessions.manage', label: '売り切れを切り替える' }] },
  { label: '料金設定', items: [{ key: 'pricing.manage', label: '料金を変更する' }] },
  { label: '操作履歴', items: [{ key: 'auditLogs.view', label: '操作履歴を見る' }] },
] as const;

export type Permission = (typeof PERMISSION_GROUPS)[number]['items'][number]['key'];

export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key));

/** 上位の権限を持つと、自動で付く権限（編集できる人は見られる） */
const IMPLIES: Partial<Record<Permission, Permission[]>> = {
  'movies.edit': ['movies.view'],
  'schedules.edit': ['schedules.view'],
  'facilities.edit': ['facilities.inspect', 'facilities.view'],
  'facilities.inspect': ['facilities.view'],
  'members.suspend': ['members.view'],
};

/** 権限のキーか */
export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && (ALL_PERMISSIONS as string[]).includes(value);
}

/** 保存されている値を、正しいキーだけ・自動で付く権限を足して・定義の順にそろえる */
export function normalizePermissions(raw: readonly unknown[]): Permission[] {
  const set = new Set<Permission>();
  for (const value of raw) {
    if (!isPermission(value)) continue;
    set.add(value);
    for (const implied of IMPLIES[value] ?? []) set.add(implied);
  }
  return ALL_PERMISSIONS.filter((p) => set.has(p));
}

/** フォームでの権限の付け外し（付けると見る権限も付き、見る権限を外すとそれを前提にした権限も外れる） */
export function togglePermission(current: readonly string[], key: string, checked: boolean): Permission[] {
  if (checked) return normalizePermissions([...current, key]);
  return normalizePermissions(current).filter((p) => p !== key && !normalizePermissions([p]).includes(key as Permission));
}

/** 運営ユーザーの権限の一覧（運営管理者はすべて、運営スタッフはロールの権限。ロールがなければなし） */
export function permissionsFor(role: 'ADMIN' | 'STAFF', rolePermissions: readonly unknown[] | null | undefined): Permission[] {
  if (role === 'ADMIN') return [...ALL_PERMISSIONS];
  return normalizePermissions(rolePermissions ?? []);
}

/** 権限の表示名 */
export function permissionLabel(key: Permission): string {
  for (const g of PERMISSION_GROUPS) {
    const found = g.items.find((i) => i.key === key);
    if (found) return `${g.label}：${found.label}`;
  }
  return key;
}

export interface PermissionHolder {
  role: 'ADMIN' | 'STAFF';
  permissions: readonly Permission[];
}

/** 画面や操作の条件（権限のどれか1つ、または運営管理者だけ） */
export interface AccessRule {
  permission?: Permission | readonly Permission[];
  adminOnly?: boolean;
}

/** その権限を持っているか */
export function can(user: PermissionHolder, permission: Permission): boolean {
  return user.role === 'ADMIN' || user.permissions.includes(permission);
}

/** 条件を満たすか（permission が配列なら、どれか1つを持っていればよい） */
export function isAllowed(user: PermissionHolder, rule: AccessRule = {}): boolean {
  if (user.role === 'ADMIN') return true;
  if (rule.adminOnly) return false;
  if (!rule.permission) return true;
  const list: readonly Permission[] = typeof rule.permission === 'string' ? [rule.permission] : rule.permission;
  return list.some((p) => user.permissions.includes(p));
}
