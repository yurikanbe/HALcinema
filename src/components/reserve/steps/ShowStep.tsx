'use client';

import Link from 'next/link';
import shared from '@/styles/shared.module.css';
import type { ReserveDateOption, ReserveShowOption } from '@/lib/booking/reserveData';
import { ShowListSkeleton } from '../ReserveFlowSkeleton';
import { THEATER_THEME } from '../reserveFlowTypes';
import s from '../ReserveFlow.module.css';

interface ShowStepProps {
  reservableDates: ReserveDateOption[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  isLoading: boolean;
  showOptions: ReserveShowOption[];
  onSelectShow: (option: ReserveShowOption) => void;
  isAuthenticated: boolean;
  /** 空き待ちの登録・取り消し中の上映回 */
  waitlistBusyId: string | null;
  waitlistMessage: string | null;
  onToggleWaitlist: (option: ReserveShowOption) => void;
}

/** ログイン後の戻り先（上映回の一覧で止まるよう作品と日付だけにする） */
function waitlistReturnUrl(option: ReserveShowOption): string {
  const q = new URLSearchParams({ movieId: option.movieId, date: option.date });
  return `/reserve?${q.toString()}`;
}

/** 手順1: 日付と上映回を選ぶ */
export default function ShowStep({
  reservableDates,
  selectedDate,
  onSelectDate,
  isLoading,
  showOptions,
  onSelectShow,
  isAuthenticated,
  waitlistBusyId,
  waitlistMessage,
  onToggleWaitlist,
}: ShowStepProps) {
  return (
    <div className={s.panel}>
      <div className={s.panelHead}>
        <div className={shared.sectionHint}>Step 1</div>
        <h2 className={s.panelTitle}>上映回を選択</h2>
        <p className={s.panelLead}>{isLoading ? '予約可能な上映回を読み込んでいます。' : '日付と上映回をお選びください。'}</p>
      </div>
      <div className={s.dateTabs}>
        {reservableDates.map((option) => (
          <button
            key={option.date}
            type="button"
            className={`${s.dateTab}${selectedDate === option.date ? ` ${s.dateTabActive}` : ''}`}
            onClick={() => onSelectDate(option.date)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {isLoading ? (
        <ShowListSkeleton />
      ) : showOptions.length === 0 ? (
        <div className={s.emptyBlock}>選択可能な上映回がありません。日付を変更してお試しください。</div>
      ) : (
        <div className={s.showList}>
          {waitlistMessage && <div className={s.waitlistMessage}>{waitlistMessage}</div>}
          {showOptions.map((option) =>
            option.remainingSeats === 0 ? (
              <div key={option.screeningKey} className={`${s.showCard} ${s.showCardSoldOut} ${THEATER_THEME[option.theaterId]}`}>
                <div className={s.showCardTop}>
                  <span className={s.showCardTime}>{option.time}</span>
                  <span className={s.soldOutBadge}>満席</span>
                </div>
                <div className={s.showCardTitle}>{option.movieTitle}</div>
                <div className={s.showCardMeta}>
                  <span>{option.conceptName}</span>
                  <span>{option.screen}</span>
                  <span>{option.format}</span>
                </div>
                <div className={s.soldOutActions}>
                  {/* 満席でも座席交換のリクエストができるよう座席表へ進める */}
                  <button type="button" className={s.waitlistBtn} onClick={() => onSelectShow(option)}>
                    座席表を見る
                  </button>
                  {isAuthenticated ? (
                    <button
                      type="button"
                      className={`${s.waitlistBtn}${option.waitlisted ? ` ${s.waitlistBtnOn}` : ''}`}
                      disabled={waitlistBusyId === option.screeningId}
                      onClick={() => onToggleWaitlist(option)}
                    >
                      {option.waitlisted ? '空き待ち中（取り消す）' : '空き待ちに登録'}
                    </button>
                  ) : (
                    <Link href={`/login?callbackUrl=${encodeURIComponent(waitlistReturnUrl(option))}`} className={s.waitlistBtn}>
                      ログインして空き待ち
                    </Link>
                  )}
                </div>
              </div>
            ) : (
            <button
              key={option.screeningKey}
              type="button"
              className={`${s.showCard} ${THEATER_THEME[option.theaterId]}`}
              onClick={() => onSelectShow(option)}
            >
              <div className={s.showCardTop}>
                <span className={s.showCardTime}>{option.time}</span>
                <span className={s.showCardFormat}>{option.format}</span>
              </div>
              <div className={s.showCardTitle}>{option.movieTitle}</div>
              <div className={s.showCardMeta}>
                <span>{option.conceptName}</span>
                <span>{option.screen}</span>
                <span>残席 {option.remainingSeats ?? '—'}</span>
              </div>
            </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
