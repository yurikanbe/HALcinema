import type { ReactNode } from 'react';
import shared from '@/styles/shared.module.css';
import { Bone, BoneText, repeat } from './Skeleton';

/**
 * 予約サイトの読み込み中に出す骨組みの共通部品。
 * 本物の画面と同じ shared.module.css のクラスで組み、見出しなどデータによらない文字はそのまま出す。
 */

/** ページ上部の見出し（英字の小見出し・タイトル・リード文）。固定の文言なのでそのまま表示する */
export function PageHeroSk({ hint, title, lead }: { hint: string; title: string; lead?: ReactNode }) {
  return (
    <section className={shared.pageHero}>
      <div className={shared.sectionHint}>{hint}</div>
      <h1 className={shared.pageHeroTitle}>{title}</h1>
      {lead && <p className={shared.pageHeroLead}>{lead}</p>}
    </section>
  );
}

/** セクションの見出し。link を渡すと右側の「すべて見る →」の位置に骨組みを置く */
export function SectionHeadSk({ hint, title, link = false }: { hint: string; title: string; link?: boolean }) {
  return (
    <div className={shared.sectionHead}>
      <div>
        <div className={shared.sectionHint}>{hint}</div>
        <h2 className={shared.sectionTitle}>{title}</h2>
      </div>
      {link && <Bone w={96} h={12} />}
    </div>
  );
}

/** 絞り込みボタン（丸いボタンの並び） */
export function FilterPillsSk({ widths = [52, 64, 72, 56], className }: { widths?: number[]; className?: string }) {
  return (
    <div className={className} style={className ? undefined : { display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {widths.map((w, i) => (
        <Bone key={i} w={w} h={29} shape="pill" />
      ))}
    </div>
  );
}

/** 作品カードの一覧（ポスター＋作品名＋上映時間など） */
export function FilmGridSk({ count = 8 }: { count?: number }) {
  return (
    <div className={shared.filmGrid}>
      {repeat(count, (i) => (
        <div key={i} className={shared.filmCard}>
          <Bone w="100%" h={160} r={0} />
          <div className={shared.filmCardBody}>
            <Bone w={['78%', '62%', '86%', '70%'][i % 4]} h={16} shape="text" />
            <div className={shared.filmCardFooter}>
              <Bone w={96} h={11} />
              <Bone w={36} h={11} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** 特徴を3つ並べたタイル（中身の文言を骨組みにする） */
export function FeatureTilesSk({ count = 3 }: { count?: number }) {
  return (
    <div className={shared.featureTiles}>
      {repeat(count, (i) => (
        <div key={i} className={shared.featureTile}>
          <Bone w={64} h={18} shape="pill" />
          <Bone w={['60%', '48%', '66%'][i % 3]} h={18} style={{ margin: '14px 0 10px' }} />
          <BoneText widths={['100%', '72%']} fontSize={13} />
        </div>
      ))}
    </div>
  );
}

/** 「← 一覧に戻る」などの戻るリンクの位置 */
export function BackLinkSk({ className, w = 132 }: { className?: string; w?: number }) {
  return (
    <div className={className}>
      <Bone w={w} h={12} />
    </div>
  );
}
