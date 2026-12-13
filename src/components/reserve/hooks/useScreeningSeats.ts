'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ScreeningSeatDetail } from '../reserveFlowTypes';

/** 座席の画面を開いている間、上映回の座席の状態（予約済み・仮押さえなど）を読み込む */
export function useScreeningSeats(screeningId: string | undefined, active: boolean) {
  const [seats, setSeats] = useState<ScreeningSeatDetail[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!screeningId || !active) return;
    let ignore = false;

    /** 座席を読み込む */
    async function load() {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/screenings/${screeningId}/seats`, { cache: 'no-store' });
        const data = (await res.json()) as { seats?: ScreeningSeatDetail[] };
        if (!ignore) setSeats(data.seats ?? []);
      } catch {
        if (!ignore) setSeats([]);
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, [screeningId, active]);

  // 「A1」のような座席名から引けるようにする
  const byLabel = useMemo(() => new Map(seats.map((seat) => [`${seat.rowLabel}${seat.seatNumber}`, seat])), [seats]);

  return { byLabel, isLoading };
}
