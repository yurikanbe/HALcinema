import { Bone, SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import form from '@/components/auth/LoginForm.module.css';
import shared from '@/styles/shared.module.css';
import s from '../login/page.module.css';

/** パスワード再設定の読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="パスワード再設定画面を読み込んでいます">
      <PageHeroSk hint="Password Reset" title="パスワード再設定" />
      <section className={`${shared.section} ${s.section}`}>
        <div className={form.formWrap}>
          <div className={form.form}>
            <Bone w="40%" h={13} />
            <Bone w="100%" h={42} r={8} />
            <Bone w="100%" h={44} r={2} />
            <Bone w="40%" h={12} style={{ margin: '0 auto' }} />
          </div>
        </div>
      </section>
    </SkeletonRegion>
  );
}
