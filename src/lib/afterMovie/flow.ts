// 鑑賞後の流れ（ハブ・アンケート・2本目・フード）の画面の場所
export type AfterMovieStep = '' | 'survey' | 'second' | 'food';

/** 鑑賞後の各画面へのリンクを作る（デモ中は印を引き継ぐ） */
export function afterMovieHref(bookingId: string, step: AfterMovieStep = '', demo = false): string {
  const base = `/mypage/history/${bookingId}/after${step ? `/${step}` : ''}`;
  return demo ? `${base}?simulateEnd=1` : base;
}

/** 2本目の座席選択画面へのリンクを作る */
export function secondSeatHref(bookingId: string, screeningId: string, demo = false): string {
  const base = `/mypage/history/${bookingId}/after/second/${screeningId}`;
  return demo ? `${base}?simulateEnd=1` : base;
}

/** 開始までの分数を「あと45分」「あと1時間49分」にする */
export function formatMinutesLeft(minutes: number): string {
  if (minutes < 60) return `あと${minutes}分`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `あと${h}時間` : `あと${h}時間${m}分`;
}
