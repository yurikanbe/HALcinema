import { describe, expect, it } from 'vitest';
import { backLinkFor, withFrom } from '@/lib/site/backLink';

// 戻り先のリンク
describe('backLinkFor', () => {
  it('知っている値なら、その画面に戻る', () => {
    expect(backLinkFor('history', 'ticket', '12')).toEqual({ href: '/mypage/history', label: '予約履歴に戻る' });
    expect(backLinkFor('ticket', 'history', '12')).toEqual({ href: '/mypage/history/12/ticket', label: '電子チケットに戻る' });
    expect(backLinkFor('after', 'mypage', '5').href).toBe('/mypage/history/5/after');
  });

  it('知らない値や外部の URL は既定の戻り先にする', () => {
    expect(backLinkFor('https://evil.example', 'mypage').href).toBe('/mypage');
    expect(backLinkFor('constructor', 'history').href).toBe('/mypage/history');
    expect(backLinkFor(undefined, 'history').href).toBe('/mypage/history');
  });

  it('予約が要る戻り先で予約 ID がない・不正なら既定にする', () => {
    expect(backLinkFor('ticket', 'mypage').href).toBe('/mypage');
    expect(backLinkFor('food', 'orders', '../x').href).toBe('/mypage/orders');
  });
});

// ?from= を付ける
describe('withFrom', () => {
  it('クエリの有無に合わせて付ける', () => {
    expect(withFrom('/mypage/orders', 'food', '7')).toBe('/mypage/orders?from=food&bookingId=7');
    expect(withFrom('/mypage/seat-move?bookingId=3', 'history')).toBe('/mypage/seat-move?bookingId=3&from=history');
  });
});
