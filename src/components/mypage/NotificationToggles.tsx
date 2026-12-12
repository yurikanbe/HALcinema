'use client';

import { useState, useTransition } from 'react';
import { updateNotificationSetting, type NotificationSettingKey } from '@/app/mypage/notifications/actions';
import s from './NotificationToggles.module.css';

export type NotificationSettings = Record<NotificationSettingKey, boolean>;

const ITEMS: { key: NotificationSettingKey; title: string; desc: string }[] = [
  { key: 'campaignNotify', title: 'お知らせ・キャンペーンのメール', desc: '劇場からのお知らせや限定特典をメールでもお届けします' },
  { key: 'seatMoveNotify', title: '座席交換リクエストのメール', desc: '交換リクエストが届いたときと、その結果をメールでもお知らせします' },
];

/** 通知メールの受け取り設定（切り替えるとすぐ保存する） */
export default function NotificationToggles({ initial }: { initial: NotificationSettings }) {
  const [settings, setSettings] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  /** 設定を1つ切り替えて保存する（失敗したら元に戻す） */
  const toggle = (key: NotificationSettingKey) => {
    const next = !settings[key];
    setSettings((prev) => ({ ...prev, [key]: next }));
    setError(null);
    startTransition(async () => {
      const result = await updateNotificationSetting(key, next).catch(() => ({ ok: false }));
      if (!result.ok) {
        setSettings((prev) => ({ ...prev, [key]: !next }));
        setError('設定を保存できませんでした。時間をおいてもう一度お試しください。');
      }
    });
  };

  return (
    <div className={s.panel}>
      <div className={s.grid}>
        {ITEMS.map((item) => (
          <div key={item.key} className={s.card}>
            <div>
              <div className={s.title}>{item.title}</div>
              <div className={s.desc}>{item.desc}</div>
            </div>
            <label className={s.toggle}>
              <input
                type="checkbox"
                checked={settings[item.key]}
                onChange={() => toggle(item.key)}
                disabled={pending}
                className={s.toggleInput}
              />
              <span className={s.toggleTrack}>
                <span className={s.toggleThumb} />
              </span>
              <span className={s.toggleText}>メールで受け取る</span>
            </label>
          </div>
        ))}
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
