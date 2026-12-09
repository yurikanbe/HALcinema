import { Bone, BoneText, SkeletonRegion, repeat } from '@/components/ui/Skeleton';
import { PageHeroSk, SectionHeadSk } from '@/components/ui/PublicSkeletons';
import shared from '@/styles/shared.module.css';
import s from './page.module.css';

/** 料金・メニューの読み込み中 */
export default function Loading() {
  return (
    <SkeletonRegion label="料金・メニューを読み込んでいます">
      <PageHeroSk hint="Pricing & Menu" title="料金・メニュー" lead="チケット料金とシアター内でお楽しみいただけるフード＆ドリンクのご案内です。" />
      <nav className={s.localNav}>
        <div className={s.localNavInner}>
          {[96, 120, 96].map((w, i) => (
            <Bone key={i} w={w} h={14} />
          ))}
        </div>
      </nav>
      <section className={shared.section}>
        <SectionHeadSk hint="Ticket Pricing" title="チケット料金" />
        <div className={s.ticketLayout}>
          <div className={shared.priceListPanel}>
            {repeat(5, (i) => (
              <div key={i} className={shared.priceListRow}>
                <div style={{ display: 'grid', gap: 6 }}>
                  <Bone w={['96px', '120px', '88px', '108px', '72px'][i]} h={15} />
                  <Bone w={140} h={11} />
                </div>
                <Bone w={64} h={22} />
              </div>
            ))}
          </div>
          <div className={s.ticketNotePanel}>
            <div className={s.ticketNotePanelEyebrow}>Notes</div>
            <h3 className={s.ticketNotePanelTitle}>ご購入前にご確認ください</h3>
            <BoneText widths={['100%', '90%', '96%', '72%', '84%']} />
          </div>
        </div>
      </section>
      <section className={shared.section}>
        <SectionHeadSk hint="Food & Drinks" title="フード＆ドリンク" />
        <div className={s.menuGrid}>
          {repeat(6, (i) => (
            <Bone key={i} w="100%" r={14} style={{ aspectRatio: '1 / 1' }} />
          ))}
        </div>
      </section>
    </SkeletonRegion>
  );
}
