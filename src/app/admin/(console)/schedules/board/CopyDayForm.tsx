'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import { Message } from '@/components/admin/Message';
import { useIsDirty } from '@/components/admin/UnsavedGuard';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { copyScheduleDay } from '../actions';
import { shortDate } from '../time';
import styles from './board.module.css';

/** 表示中の日の上映を、別の日へまるごとコピーする */
export default function CopyDayForm({
  date,
  theater,
  theaterLabel,
  minDate,
}: {
  date: string;
  theater: string;
  theaterLabel: string;
  /** コピー先に選べる最初の日（明日） */
  minDate: string;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const isDirty = useIsDirty();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState('');
  const [scope, setScope] = useState<'theater' | 'all'>('theater');
  const [error, setError] = useState('');

  /** 確認してからコピーし、コピー先の日を開く */
  const submit = async () => {
    setError('');
    // コピーするのは保存済みの並びなので、保存前の変更があれば止める
    if (isDirty()) {
      setError(msg('E0047'));
      return;
    }
    if (!target) {
      setError('コピー先の日付を選んでください。');
      return;
    }
    const scopeLabel = scope === 'all' ? '全シアター' : theaterLabel;
    const ok = await confirm(
      `${scopeLabel}の ${shortDate(date)} の上映を ${shortDate(target)} にコピーします。${shortDate(target)} にある予約のない上映は置き換えます。よろしいですか？`,
      { title: '1日分のコピー', okLabel: 'コピーする' },
    );
    if (!ok) return;
    startTransition(async () => {
      const result = await copyScheduleDay({ sourceDate: date, targetDate: target, theater: scope === 'all' ? 'all' : theater });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const q = new URLSearchParams({ copied: String(result.copied), replaced: String(result.replaced), skipped: String(result.skipped) });
      router.push(`${adminRoutes.scheduleBoard({ theater, date: target })}&${q.toString()}`);
      router.refresh();
    });
  };

  return (
    <div className={styles.copy}>
      <span className={styles.copyTitle}>この日をコピー</span>
      <label className={styles.copyField}>
        <span>コピー先</span>
        <input type="date" className="adm-input" min={minDate} value={target} onChange={(e) => setTarget(e.target.value)} />
      </label>
      <label className={styles.copyField}>
        <span>対象</span>
        <select className="adm-select" value={scope} onChange={(e) => setScope(e.target.value as 'theater' | 'all')}>
          <option value="theater">{theaterLabel}のみ</option>
          <option value="all">全シアター</option>
        </select>
      </label>
      <button type="button" className="adm-btn" onClick={submit} disabled={pending}>
        {pending ? 'コピー中…' : 'コピー'}
      </button>
      {error && <Message kind="error" text={error} onClose={() => setError('')} />}
    </div>
  );
}
