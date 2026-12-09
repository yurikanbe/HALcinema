import { Bone, BoneText, repeat } from '@/components/ui/Skeleton';
import shared from '@/styles/shared.module.css';
import s from './AfterMovieExperience.module.css';

/**
 * 鑑賞後画面（2本目のおすすめ）の骨組み。
 * 見出しは本物と同じ文言を出し、アンケートと上映回のカードを骨組みにする。
 */
export default function AfterMovieSkeleton() {
  return (
    <div className={s.wrap} aria-hidden="true">
      <div className={s.hero}>
        <div className={shared.sectionHint}>Stay &amp; Watch More</div>
        <h1 className={s.title}>もう1本観ませんか？</h1>
        <BoneText widths={['82%', '54%']} />
      </div>

      <section className={s.surveyPanel}>
        <h2 className={s.surveyTitle}>鑑賞アンケート</h2>
        <Bone w="64%" h={12} />
        {repeat(2, (i) => (
          <div key={i} className={s.surveyField} style={{ border: 0, padding: 0, margin: 0 }}>
            <Bone w={['40%', '52%'][i]} h={14} style={{ marginBottom: 10 }} />
            <div className={s.surveyOptions}>
              {[56, 72, 64, 60].map((w, j) => (
                <Bone key={j} w={w} h={34} shape="pill" />
              ))}
            </div>
          </div>
        ))}
        <Bone w={200} h={44} r={2} />
      </section>

      <div className={s.list}>
        {repeat(2, (i) => (
          <article key={i} className={s.card}>
            <Bone w={120} r={10} style={{ aspectRatio: '2 / 3' }} />
            <div className={s.cardBody}>
              <Bone w={['58%', '46%'][i]} h={20} />
              <div className={s.metaGrid}>
                {['上映', 'スクリーン', '移動', '開始まで'].map((label) => (
                  <div key={label}>
                    <span className={s.metaLabel}>{label}</span>
                    <Bone w={72} h={14} style={{ marginTop: 4 }} />
                  </div>
                ))}
              </div>
              <Bone w="78%" h={11} />
              <div className={s.priceRow}>
                <Bone w={56} h={14} />
                <Bone w={84} h={22} />
              </div>
              <Bone w={168} h={42} r={2} />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
