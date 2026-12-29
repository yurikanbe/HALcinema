import { describe, expect, it } from 'vitest';
import { ADMIN_MENU, adminRoutes, visibleMenu } from '@/lib/admin/routes';
import { normalizePermissions } from '@/lib/admin/permissions';

/** メニューの表示名の一覧 */
const labels = (items: ReturnType<typeof visibleMenu>) => items.map((i) => i.label);

// 権限に合わせたサイドメニュー
describe('visibleMenu', () => {
  it('運営管理者にはすべて出す', () => {
    expect(labels(visibleMenu(ADMIN_MENU, { role: 'ADMIN', permissions: [] }))).toEqual(ADMIN_MENU.map((i) => i.label));
  });

  it('権限のない運営スタッフにはダッシュボードだけ出す', () => {
    expect(labels(visibleMenu(ADMIN_MENU, { role: 'STAFF', permissions: [] }))).toEqual(['ダッシュボード']);
  });

  it('運営スタッフには、どんな権限でもアカウントの項目を出さない', () => {
    const all = normalizePermissions(ADMIN_MENU.flatMap((i) => [i.permission, ...(i.children ?? []).map((c) => c.permission)]).flat());
    expect(labels(visibleMenu(ADMIN_MENU, { role: 'STAFF', permissions: all }))).not.toContain('アカウント');
  });

  it('子の項目も絞り、親のリンク先は残った最初の子にする', () => {
    const [news] = visibleMenu(ADMIN_MENU, { role: 'STAFF', permissions: ['siteNews.manage'] }).filter((i) => i.label === 'お知らせ');
    expect(news.children?.map((c) => c.label)).toEqual(['サイトのお知らせ']);
    expect(news.href).toBe(adminRoutes.siteNews());
  });

  it('子が1つも残らない親は出さない', () => {
    expect(labels(visibleMenu(ADMIN_MENU, { role: 'STAFF', permissions: ['movies.view'] }))).not.toContain('お知らせ');
  });
});

// 画面の URL
describe('adminRoutes', () => {
  it('空の値はクエリに付けない', () => {
    expect(adminRoutes.scheduleNew({ movieId: '3', screenId: '' })).toBe('/admin/schedules/new?movieId=3');
    expect(adminRoutes.scheduleNew()).toBe('/admin/schedules/new');
  });

  it('設備とロールの画面', () => {
    expect(adminRoutes.facilityDetail(BigInt(5))).toBe('/admin/facilities/5');
    expect(adminRoutes.roleEdit('2')).toBe('/admin/roles/2/edit');
  });
});
