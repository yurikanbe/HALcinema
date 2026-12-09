import { Bone, SkeletonRegion } from '@/components/ui/Skeleton';

/** 02 パスワード再設定の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion as="main" className="adm-auth" label="パスワード再設定画面を読み込んでいます">
      <div className="adm-auth__card">
        <p className="adm-auth__brand">HAL CINEMA 管理</p>
        <h1 className="adm-auth__title">パスワード再設定</h1>
        <div className="adm-auth__form" aria-hidden="true">
          <Bone w="92%" h={12} />
          <Bone w="68%" h={12} />
          <div className="adm-field">
            <Bone w={96} h={12} />
            <Bone w="100%" h={38} r={2} />
          </div>
          <Bone w="100%" h={38} r={2} />
          <div className="adm-auth__foot">
            <Bone w={140} h={12} />
          </div>
        </div>
      </div>
    </SkeletonRegion>
  );
}
