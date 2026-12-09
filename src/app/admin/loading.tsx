import { AdminPageSk } from '@/components/admin/Skeletons';
import { Bone, repeat } from '@/components/ui/Skeleton';
import { DashboardSk } from './(console)/_dashboard/DashboardSkeleton';

/**
 * ログイン直後など、ヘッダー・サイドメニューごと読み込むときの骨組み。
 * （ログイン後の画面どうしの移動では (console)/ 配下の各 loading.tsx が本文だけを差し替える）
 */
export default function AdminLoading() {
  return (
    <>
      <header className="adm-header">
        <span className="adm-header__brand">HAL CINEMA 管理</span>
        <div className="adm-header__user">
          <Bone w={150} h={12} dark />
          <Bone w={84} h={30} r={2} dark />
        </div>
      </header>
      <div className="adm-shell">
        <nav className="adm-side" aria-hidden="true">
          <div className="adm-side__label">メニュー</div>
          {repeat(10, (i) => (
            <div key={i} className="adm-side__link">
              <Bone w={[64, 120, 72, 56, 88, 64, 72, 56, 80, 96][i]} h={13} />
            </div>
          ))}
        </nav>
        <main className="adm-main">
          <AdminPageSk title="ダッシュボード" crumbs={['ダッシュボード']}>
            <DashboardSk />
          </AdminPageSk>
        </main>
      </div>
    </>
  );
}
