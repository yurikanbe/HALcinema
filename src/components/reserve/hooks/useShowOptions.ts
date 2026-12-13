'use client';

import { useEffect, useRef, useState } from 'react';
import { TICKET_TYPES, type ReserveShowOption, type TicketType } from '@/lib/booking/reserveData';
import type { ReserveInitialParams } from '../reserveFlowTypes';

/** 選んだ日の予約できる上映回を読み込み、最初の1回だけ URL の上映回を選び直す */
export function useShowOptions(
  initialParams: ReserveInitialParams | undefined,
  selectedDate: string,
  setTicketTypes: (types: TicketType[]) => void,
  onRestore: (option: ReserveShowOption) => void,
) {
  const [showOptions, setShowOptions] = useState<ReserveShowOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const hasRestored = useRef(false);

  useEffect(() => {
    let ignore = false;
    const isInitialLoad = !hasRestored.current;
    hasRestored.current = true;

    // API の応答が届くまでは一覧を空にする
    setShowOptions([]);

    /** 予約できる上映回を読み込む */
    async function load() {
      setIsLoading(true);
      try {
        const q = new URLSearchParams();
        if (initialParams?.movieId) q.set('movieId', initialParams.movieId);
        if (selectedDate) q.set('date', selectedDate);
        const res = await fetch(`/api/screenings${q.toString() ? `?${q}` : ''}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('Failed to load screenings');
        const data = (await res.json()) as { screenings?: ReserveShowOption[] };
        const options = data.screenings ?? [];
        if (ignore || options.length === 0) return;

        setShowOptions(options);
        setTicketTypes(options[0].ticketTypes ?? TICKET_TYPES);

        // 上映回の選択は URL から一度だけ復元する
        const p = initialParams;
        if (isInitialLoad && p?.movieId && p.theater && p.screen && p.time) {
          const matched = options.find(
            (o) => o.movieId === p.movieId && o.theaterId === p.theater && o.screen === p.screen && o.time === p.time && o.format === p.format,
          );
          if (matched) onRestore(matched);
        }
      } catch {
        // 取得に失敗した場合は空のままにする（誤予約防止のため静的データは表示しない）
        if (!ignore) setTicketTypes(TICKET_TYPES);
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, [initialParams, selectedDate, setTicketTypes, onRestore]);

  return { showOptions, setShowOptions, isLoading };
}
