import Link from 'next/link';
import s from './AfterFlow.module.css';

// 2本目の流れの段階
const STEPS = ['アンケート', '作品を選ぶ', '座席・購入'] as const;

interface AfterFlowHeaderProps {
  backHref: string;
  backLabel: string;
  movieTitle: string;
  movieMeta: string;
  demo?: boolean;
  /** 2本目の流れの何段目か（1〜3）。ハブやフードでは省く */
  step?: 1 | 2 | 3;
}

/** 鑑賞後の各画面の上部（戻る・鑑賞した作品・段階表示） */
export default function AfterFlowHeader({ backHref, backLabel, movieTitle, movieMeta, demo, step }: AfterFlowHeaderProps) {
  return (
    <header className={s.header}>
      <div className={s.headerRow}>
        <Link href={backHref} className={s.back}>
          <span aria-hidden="true">←</span> {backLabel}
        </Link>
        {demo && <span className={s.demo}>デモ：上映終了として表示中</span>}
      </div>

      <div className={s.watched}>
        <span className={s.watchedLabel}>鑑賞した作品</span>
        <span className={s.watchedTitle}>{movieTitle}</span>
        <span className={s.watchedMeta}>{movieMeta}</span>
      </div>

      {step && (
        <ol className={s.steps} aria-label="2本目のご案内の流れ">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const state = n < step ? s.stepDone : n === step ? s.stepActive : '';
            return (
              <li key={label} className={`${s.step} ${state}`} aria-current={n === step ? 'step' : undefined}>
                <span className={s.stepNum}>{n < step ? '済' : n}</span>
                <span className={s.stepLabel}>{label}</span>
              </li>
            );
          })}
        </ol>
      )}
    </header>
  );
}
