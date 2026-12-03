'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Message } from '@/components/admin/Message';
import { msg } from '@/lib/admin/messages';

/**
 * 上映スケジュール一覧に戻ったときの、件数つきの結果表示。
 *   ?created=3  → I0010「3件登録しました。」（まとめて登録したとき）
 *   ?refunded=2 → I0038「上映を中止しました。2件の予約を全額返金し、会員に通知しました。」
 * 共通の FlashMessage（?msg=）は引数を渡せないため、この画面の中で受け取る。
 */
export default function ResultNotice() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    const created = params.get('created');
    const refunded = params.get('refunded');
    const num = (v: string | null) => (v && /^\d{1,6}$/.test(v) ? Number(v) : null);
    if (num(created) !== null) setText(msg('I0010', num(created)!));
    else if (num(refunded) !== null) setText(msg('I0038', num(refunded)!));
    else return;
    const next = new URLSearchParams(params.toString());
    next.delete('created');
    next.delete('refunded');
    const q = next.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  if (!text) return null;
  return <Message kind="info" text={text} onClose={() => setText(null)} />;
}
