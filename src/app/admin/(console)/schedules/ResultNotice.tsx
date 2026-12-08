'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Message } from '@/components/admin/Message';
import { msg } from '@/lib/admin/messages';

type Notice = { kind: 'info' | 'warning'; text: string };

const RESULT_PARAMS = ['created', 'refunded', 'mailFailed', 'mailFailedNos'];

/**
 * 上映スケジュール一覧に戻ったときの、件数つきの結果表示。
 *   ?created=3  → I0010「3件登録しました。」（まとめて登録したとき）
 *   ?refunded=2 → I0038「上映を中止しました。2件の予約を全額返金し、会員に通知しました。」
 *   ?mailFailed=2&mailFailedNos=A1,B2 → W0039（中止のメールを送れなかった予約。I0038 と一緒に出す）
 * 共通の FlashMessage（?msg=）は引数を渡せないため、この画面の中で受け取る。
 */
export default function ResultNotice() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [notices, setNotices] = useState<Notice[]>([]);

  useEffect(() => {
    const num = (v: string | null) => (v && /^\d{1,6}$/.test(v) ? Number(v) : null);
    const created = num(params.get('created'));
    const refunded = num(params.get('refunded'));
    const next: Notice[] = [];
    if (created !== null) next.push({ kind: 'info', text: msg('I0010', created) });
    else if (refunded !== null) {
      next.push({ kind: 'info', text: msg('I0038', refunded) });
      const failed = num(params.get('mailFailed'));
      if (failed) {
        // 予約番号は英数字とハイフンだけ受け付ける（URL から来るため）
        const nos = (params.get('mailFailedNos') ?? '').split(',').filter((n) => /^[A-Za-z0-9-]{1,30}$/.test(n)).slice(0, 10);
        const others = failed > nos.length ? `ほか${failed - nos.length}件` : '';
        const list = [nos.join('、'), others].filter(Boolean).join(' ');
        next.push({ kind: 'warning', text: msg('W0039', failed, list) });
      }
    }
    if (next.length === 0) return;
    setNotices(next);
    const rest = new URLSearchParams(params.toString());
    RESULT_PARAMS.forEach((k) => rest.delete(k));
    const q = rest.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  return (
    <>
      {notices.map((n, i) => (
        <Message key={i} kind={n.kind} text={n.text} onClose={() => setNotices((prev) => prev.filter((_, j) => j !== i))} />
      ))}
    </>
  );
}
