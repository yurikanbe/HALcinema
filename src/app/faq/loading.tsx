import { Bone, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import { FilterPillsSk, PageHeroSk, SectionHeadSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import styles from './page.module.css';

/** お問い合わせ・FAQの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="よくある質問を読み込んでいます">
      <PageHeroSk hint="FAQ & Support" title="お問い合わせ・FAQ" lead="よくあるご質問とサポート窓口のご案内です。お気軽にお問い合わせください。" />
      <section className={shared.section}>
        <SectionHeadSk hint="FAQ" title="よくあるご質問" />
        <FilterPillsSk widths={[52, 96, 96, 80, 64, 80]} />
        <div className={styles.faqList} style={{ marginTop: 18 }}>
          {repeat(6, (i) => (
            <div key={i} className={styles.faqItem}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '16px 20px' }}>
                <Bone w={22} h={22} shape="circle" />
                <Bone w={['62%', '48%', '70%', '56%', '66%', '44%'][i]} h={14} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </SkeletonRegion>
  );
}
