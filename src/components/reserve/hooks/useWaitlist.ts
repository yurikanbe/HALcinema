'use client';

import { useState, type Dispatch, type SetStateAction } from 'react';
import type { ReserveShowOption } from '@/lib/booking/reserveData';

/** 満席の上映回の空き待ちの登録・取り消しと、その結果の表示 */
export function useWaitlist(setShowOptions: Dispatch<SetStateAction<ReserveShowOption[]>>) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  /** 空き待ちを登録・取り消しする（登録中なら取り消す） */
  const toggle = async (option: ReserveShowOption) => {
    if (!option.screeningId) return;
    const screeningId = option.screeningId;
    const joining = !option.waitlisted;
    setBusyId(screeningId);
    setMessage(null);
    try {
      const res = await fetch(`/api/screenings/${screeningId}/waitlist`, { method: joining ? 'POST' : 'DELETE' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? '空き待ちの操作に失敗しました');
      setShowOptions((options) => options.map((item) => (item.screeningId === screeningId ? { ...item, waitlisted: joining } : item)));
      setMessage(
        joining
          ? `${option.time} の回の空き待ちに登録しました。空席が出たら通知とメールでお知らせします。`
          : `${option.time} の回の空き待ちを取り消しました。`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '空き待ちの操作に失敗しました');
    } finally {
      setBusyId(null);
    }
  };

  return { busyId, message, toggle };
}
