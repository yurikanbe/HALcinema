import { Bone, SkeletonRegion } from '@/components/ui/Skeleton';

/** 01 管理者ログインの読み込み中（入力欄とボタンだけを骨組みにする） */
export default function Loading() {
  return (
    <SkeletonRegion as="main" className="adm-auth" label="ログイン画面を読み込んでいます">
      <div className="adm-auth__card">
        <p className="adm-auth__brand">HAL CINEMA 管理</p>
        <h1 className="adm-auth__title">管理者ログイン</h1>
        <div className="adm-auth__form" aria-hidden="true">
          {['メールアドレス', 'パスワード'].map((label) => (
            <div key={label} className="adm-field">
              <span className="adm-label">{label}</span>
              <Bone w="100%" h={38} r={2} />
            </div>
          ))}
          <Bone w="100%" h={38} r={2} />
          <div className="adm-auth__foot">
            <Bone w={120} h={12} />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}
