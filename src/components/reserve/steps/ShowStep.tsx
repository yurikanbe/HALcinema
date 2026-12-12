'use client';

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
}

/** 手順1: 日付と上映回を選ぶ */
export default function ShowStep({ reservableDates, selectedDate, onSelectDate, isLoading, showOptions, onSelectShow }: ShowStepProps) {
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
          {showOptions.map((option) => (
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
          ))}
        </div>
      )}
    </div>
  );
}
