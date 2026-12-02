/**
 * 料金設定の入力チェック（クライアントとサーバーで共通）
 *  E0001 必須 / E0080 は半角数字の0〜99,999の整数 / E0081 キャッシュバックは追加料金以下
 */
import { msg } from '@/lib/admin/messages';
import type { FieldErrors } from '@/lib/admin/validation';

export const PRICE_FIELDS = [
  { key: 'starryBasePrice', label: '基本料金（Starry）' },
  { key: 'abyssBasePrice', label: '基本料金（Abyss）' },
  { key: 'cyberBasePrice', label: '基本料金（Cyber）' },
  { key: 'seatMoveFee', label: '座席交換の追加料金（申請側）' },
  { key: 'seatMoveCashback', label: '座席交換のキャッシュバック（受けた側）' },
] as const;

export type PriceKey = (typeof PRICE_FIELDS)[number]['key'];
export type PriceInput = Record<PriceKey, string>;

export function validatePrices(input: PriceInput): FieldErrors {
  const e: FieldErrors = {};
  for (const { key, label } of PRICE_FIELDS) {
    const value = String(input[key] ?? '').trim();
    if (!value) e[key] = msg('E0001', label);
    // 半角数字だけ・5桁まで（0〜99,999）
    else if (!/^\d{1,5}$/.test(value)) e[key] = msg('E0080', label);
  }
  if (!e.seatMoveFee && !e.seatMoveCashback && Number(input.seatMoveCashback) > Number(input.seatMoveFee)) {
    e.seatMoveCashback = msg('E0081');
  }
  return e;
}
