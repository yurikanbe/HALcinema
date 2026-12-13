'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  normalizeBuyoutRequest,
  type ApiBuyoutRequest,
  type ApprovedBookingSeat,
  type BuyoutRequest,
  type ScreeningSeatDetail,
  type Step,
} from '../reserveFlowTypes';

interface BuyoutOptions {
  screeningId: string | undefined;
  isAuthenticated: boolean;
  /** 手順が変わるたびに読み直し、確認の画面にいる間は5秒ごとに読み直す */
  step: Step;
  /** 予約確定の処理中は読み直さない（作りかけの予約が承諾済みの席に見えるため） */
  paused: boolean;
  /** 上映30分前を過ぎて、新しいリクエストを送れないか */
  isCutoff: boolean;
  defaultTicketId: string;
  seatDetailsByLabel: Map<string, ScreeningSeatDetail>;
  setMessage: (message: string | null) => void;
}

/** 予約済みの席への座席交換リクエスト（送信・取り消し・承諾状況・券種） */
export function useBuyoutRequests(o: BuyoutOptions) {
  const { screeningId, isAuthenticated, step, paused, defaultTicketId, setMessage } = o;
  // 自分の交換リクエスト（承認待ち・承諾済み）
  const [requests, setRequests] = useState<BuyoutRequest[]>([]);
  const [approvedSeats, setApprovedSeats] = useState<ApprovedBookingSeat[]>([]);
  // 他のお客様が承認待ちのリクエストを送っている席
  const [blockedSeatIds, setBlockedSeatIds] = useState<Set<string>>(new Set());
  // 承認待ちの交換席に選んだ券種（座席名 → 券種）
  const [ticketBySeat, setTicketBySeat] = useState<Record<string, string>>({});
  const [targetSeatId, setTargetSeatId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  /** 上映回の交換リクエストを読み込み直す */
  const refresh = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/seat-moves?screeningId=${id}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          requests?: ApiBuyoutRequest[];
          blockedSeatLabels?: string[];
          pendingBooking?: { bookingSeats: ApprovedBookingSeat[] } | null;
        };
        const active = (data.requests ?? [])
          .filter((item) => item.status === 'PENDING' || item.status === 'APPROVED')
          .map(normalizeBuyoutRequest);
        setRequests(active);
        setBlockedSeatIds(new Set(data.blockedSeatLabels ?? []));
        setApprovedSeats(data.pendingBooking?.bookingSeats ?? []);
        setTicketBySeat((prev) => {
          const next = { ...prev };
          for (const req of active.filter((item) => item.status === 'PENDING')) {
            if (!next[req.seatId]) next[req.seatId] = defaultTicketId;
          }
          return next;
        });
      } catch {
        // 読み直せなくても、今の表示のままにする
      }
    },
    [defaultTicketId],
  );

  useEffect(() => {
    if (!screeningId || !isAuthenticated) {
      setRequests([]);
      setApprovedSeats([]);
      setBlockedSeatIds(new Set());
      return;
    }
    if (paused) return;
    refresh(screeningId);
    if (step !== 'confirm' && step !== 'buyoutNotice') return;
    const timer = window.setInterval(() => refresh(screeningId), 5000);
    return () => window.clearInterval(timer);
  }, [screeningId, isAuthenticated, step, paused, refresh]);

  const pendingSeatIds = useMemo(
    () => new Set(requests.filter((item) => item.status === 'PENDING').map((item) => item.seatId)),
    [requests],
  );

  /** 予約済みの席を、交換リクエストの送り先に選ぶ（送れない理由があればメッセージを出す） */
  const pickTarget = (seatId: string) => {
    if (!isAuthenticated) {
      setMessage('座席交換リクエストはログインが必要です。別の空席をお選びください。');
      return;
    }
    if (pendingSeatIds.has(seatId)) {
      setTargetSeatId(null);
      setMessage(`座席 ${seatId} への交換リクエストは送信済みです。`);
      return;
    }
    if (blockedSeatIds.has(seatId)) {
      setTargetSeatId(null);
      setMessage(`座席 ${seatId} には他のお客様の交換リクエストが入っています。`);
      return;
    }
    if (o.isCutoff) {
      setMessage('上映30分前を過ぎているため、交換リクエストは送信できません。');
      return;
    }
    setTargetSeatId(seatId);
    setMessage(null);
  };

  /** 選んだ席に交換リクエストを送る */
  const send = async () => {
    if (!screeningId || !targetSeatId || isSending) return;
    if (pendingSeatIds.has(targetSeatId)) {
      setMessage(`座席 ${targetSeatId} への交換リクエストは送信済みです。`);
      setTargetSeatId(null);
      return;
    }
    const bookingSeatId = o.seatDetailsByLabel.get(targetSeatId)?.bookingSeatId;
    if (!bookingSeatId) return;

    setIsSending(true);
    setMessage(null);
    try {
      const res = await fetch('/api/seat-moves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screeningId, targetBookingSeatId: bookingSeatId }),
      });
      const data = (await res.json()) as { error?: string };
      if (res.status === 409) {
        await refresh(screeningId);
        throw new Error(data.error ?? 'この席にはすでに交換リクエストが入っています。');
      }
      if (!res.ok) throw new Error(data.error ?? '交換リクエストの送信に失敗しました。');
      setTargetSeatId(null);
      await refresh(screeningId);
      setMessage('交換リクエストを送信しました。先約者の承諾をお待ちください。');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '交換リクエストの送信に失敗しました。');
    } finally {
      setIsSending(false);
    }
  };

  /** 交換リクエストを取り消す */
  const cancel = async (requestId: string) => {
    if (!screeningId || !requestId) {
      setMessage('リクエストIDが取得できませんでした。ページを更新してください。');
      return;
    }
    try {
      const res = await fetch(`/api/seat-moves/${requestId}`, { method: 'DELETE' });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? '取り消しに失敗しました。');
      await refresh(screeningId);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '取り消しに失敗しました。');
    }
  };

  /** 交換リクエストの送り先の選択をやめる */
  const clearTarget = () => setTargetSeatId(null);

  /** 承認待ちの交換席に選んだ券種（未選択なら先頭の券種） */
  const ticketOf = (seatId: string) => ticketBySeat[seatId] ?? defaultTicketId;

  /** 承認待ちの交換席の券種を変える */
  const setTicketOf = (seatId: string, ticketTypeId: string) => setTicketBySeat((prev) => ({ ...prev, [seatId]: ticketTypeId }));

  /** 上映回を選び直したときに、前の上映回の内容を消す */
  const reset = () => {
    setRequests([]);
    setApprovedSeats([]);
    setTargetSeatId(null);
  };

  return {
    requests,
    approvedSeats,
    blockedSeatIds,
    pendingSeatIds,
    targetSeatId,
    clearTarget,
    isSending,
    ticketOf,
    setTicketOf,
    pickTarget,
    send,
    cancel,
    reset,
  };
}
