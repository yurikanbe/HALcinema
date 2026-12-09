import { Bone, SkeletonRegion, repeat } from '@/components/ui/Skeleton';

/** ヘッダー・サイドメニューごと読み込むときの骨組み */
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
        {/* 本文はどの画面か分からないので、見出しの位置だけ示す */}
        <main className="adm-main">
          <SkeletonRegion label="画面を読み込んでいます">
            <Bone w={160} h={11} />
            <Bone w={220} h={24} style={{ marginTop: 10 }} />
          </SkeletonRegion>
        </main>
      </div>
    </>
  );
}
