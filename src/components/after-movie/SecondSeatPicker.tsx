'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatYen, PREMIUM_SURCHARGE } from '@/lib/reserveData';
import { formatMinutesLeft } from '@/lib/afterMovieFlow';
import shared from '@/styles/shared.module.css';
import s from './AfterFlow.module.css';

interface SeatInfo {
  id: string;
  rowLabel: string;
  seatNumber: number;
  isPremium: boolean;
  isAccessible: boolean;
  status: string;
}

interface SecondScreening {
  id: string;
  movieTitle: string;
  poster: string | null;
  startTimeLabel: string;
  minutesUntilStart: number;
  screenName: string;
  walkMinutes: number;
  normalPrice: number;
  secondMoviePrice: number;
}

interface SecondSeatPickerProps {
  parentBookingId: string;
  demo: boolean;
  screening: SecondScreening;
}

/** 2本目の座席表と購入確認 */
export default function SecondSeatPicker({ parentBookingId, demo, screening }: SecondSeatPickerProps) {
  const router = useRouter();
  const [seats, setSeats] = useState<SeatInfo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    /** 上映回の座席を読み込む */
    async function load() {
      try {
        const res = await fetch(`/api/screenings/${screening.id}/seats`, { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? '座席を読み込めませんでした');
        if (alive) setSeats(data.seats ?? []);
      } catch (err) {
        if (alive) setLoadError(err instanceof Error ? err.message : '座席を読み込めませんでした');
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, [screening.id]);

  const rows = useMemo(() => {
    const map = new Map<string, SeatInfo[]>();
    for (const seat of seats ?? []) {
      const list = map.get(seat.rowLabel) ?? [];
      list.push(seat);
      map.set(seat.rowLabel, list);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([row, list]) => ({ row, seats: list.sort((a, b) => a.seatNumber - b.seatNumber) }));
  }, [seats]);

  const selected = seats?.find((seat) => seat.id === selectedId) ?? null;
  const price = selected
    ? screening.secondMoviePrice + (selected.isPremium ? PREMIUM_SURCHARGE : 0)
    : screening.secondMoviePrice;

  /** 座席選択と購入確認を切り替えて先頭に戻す */
  const showConfirm = (next: boolean) => {
    setConfirming(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /** 2本目を購入してチケットを開く */
  const buy = async () => {
    if (!selected || buying) return;
    setBuying(true);
    setError(null);
    try {
      const res = await fetch(`/api/second-movie${demo ? '?simulateEnd=1' : ''}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parentBookingId, screeningId: screening.id, seatId: selected.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? '購入に失敗しました');
      router.push(`/mypage/history/${data.booking.id}/ticket`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '購入に失敗しました');
      setBuying(false);
    }
  };

  const summary = (
    <div className={s.showSummary}>
      <span
        className={s.recPoster}
        style={screening.poster ? { backgroundImage: `url('${screening.poster}')` } : undefined}
        aria-hidden="true"
      />
      <span className={s.recBody}>
        <span className={s.recTimeRow}>
          <span className={s.recTime}>{screening.startTimeLabel}</span>
          <span className={s.recCountdown}>{formatMinutesLeft(screening.minutesUntilStart)}</span>
        </span>
        <span className={s.recTitle}>{screening.movieTitle}</span>
        <span className={s.recMeta}>
          {screening.screenName}・徒歩約{screening.walkMinutes}分
        </span>
      </span>
    </div>
  );

  if (confirming && selected) {
    return (
      <div className={s.card}>
        <h1 className={s.cardTitle}>購入内容の確認</h1>
        {summary}
        <dl className={s.confirmList}>
          <div>
            <dt>座席</dt>
            <dd>
              {selected.rowLabel}
              {selected.seatNumber}
              {selected.isPremium && <span className={s.premiumTag}>プレミアム</span>}
            </dd>
          </div>
          <div>
            <dt>料金</dt>
            <dd>
              <span className={s.recPriceOld}>
                {formatYen(screening.normalPrice + (selected.isPremium ? PREMIUM_SURCHARGE : 0))}
              </span>
              <strong className={s.confirmPrice}>{formatYen(price)}</strong>
            </dd>
          </div>
          <div>
            <dt>お支払い</dt>
            <dd>モック決済（デモ用・実際の請求はありません）</dd>
          </div>
        </dl>
        {error && <p className={s.error}>{error}</p>}
        <div className={s.cardActions}>
          <button type="button" className={s.textButton} onClick={() => showConfirm(false)} disabled={buying}>
            ← 座席を選び直す
          </button>
          <button type="button" className={`${shared.btn} ${shared.btnSolid}`} onClick={buy} disabled={buying}>
            {buying ? '購入中…' : `${formatYen(price)}で購入する`}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={s.card}>
      <h1 className={s.cardTitle}>座席を選ぶ</h1>
      {summary}

      {loadError && <p className={s.error}>{loadError}</p>}
      {!seats && !loadError && <p className={s.muted}>座席を読み込んでいます…</p>}

      {seats && (
        <>
          <div className={s.stage}>SCREEN</div>
          <div className={s.seatMapWrap}>
            <div className={s.seatMap}>
              {rows.map(({ row, seats: rowSeats }) => (
                <div key={row} className={s.seatRow}>
                  <span className={s.rowLabel}>{row}</span>
                  <div className={s.rowSeats}>
                    {rowSeats.map((seat) => {
                      const taken = seat.status !== 'AVAILABLE';
                      const isSelected = seat.id === selectedId;
                      const cls = [
                        s.seat,
                        seat.isPremium ? s.seatPremium : '',
                        taken ? s.seatTaken : '',
                        isSelected ? s.seatSelected : '',
                      ]
                        .filter(Boolean)
                        .join(' ');
                      return (
                        <button
                          key={seat.id}
                          type="button"
                          className={cls}
                          disabled={taken}
                          aria-pressed={isSelected}
                          aria-label={`${seat.rowLabel}${seat.seatNumber}${seat.isPremium ? ' プレミアム席' : ''}${taken ? ' 選べません' : ''}`}
                          onClick={() => setSelectedId(isSelected ? null : seat.id)}
                        >
                          {seat.seatNumber}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className={s.legend}>
            <span className={s.legendFree}>空席</span>
            <span className={s.legendPremium}>プレミアム（+{formatYen(PREMIUM_SURCHARGE)}）</span>
            <span className={s.legendTaken}>選べない席</span>
          </div>
        </>
      )}

      <div className={s.selectBar}>
        <div>
          <div className={s.selectBarLabel}>{selected ? '選んだ座席' : '座席を1つ選んでください'}</div>
          {selected && (
            <div className={s.selectBarValue}>
              {selected.rowLabel}
              {selected.seatNumber}・{formatYen(price)}
            </div>
          )}
        </div>
        <button
          type="button"
          className={`${shared.btn} ${shared.btnSolid}`}
          disabled={!selected}
          onClick={() => showConfirm(true)}
        >
          確認へ進む
        </button>
      </div>
    </div>
  );
}
