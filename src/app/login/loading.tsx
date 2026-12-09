import { Bone, SkeletonRegion } from '@/components/ui/Skeleton';
import { PageHeroSk } from '@/components/ui/PublicSkeletons';
import form from '@/components/auth/LoginForm.module.css';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** ログインの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="ログイン画面を読み込んでいます">
      <PageHeroSk hint="Member Login" title="ログイン" lead="会員登録済みのメールアドレスとパスワードでログインしてください。" />
      <section className={`${shared.section} ${s.section}`}>
        <div className={form.formWrap}>
          <div className={form.backRow}>
            <Bone w={72} h={14} />
          </div>
          <div className={form.form}>
            {['メールアドレス', 'パスワード'].map((label) => (
              <div key={label} className={form.field}>
                <span>{label}</span>
                <Bone w="100%" h={42} r={8} />
              </div>
            ))}
            <Bone w="100%" h={44} r={2} />
            <Bone w="36%" h={12} style={{ margin: '0 auto' }} />
            <Bone w="60%" h={12} style={{ margin: '0 auto' }} />
          </div>
        </div>
      </section>
    </SkeletonRegion>
  );
}
