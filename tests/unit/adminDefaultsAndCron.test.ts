import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ reminder: [] as unknown[], waitlist: [] as unknown[], queue: [] as { timeBudgetMs?: number }[] }));

vi.mock('@/lib/admin/session', () => ({ requireAdminPage: async () => ({ id: 'admin1', role: 'ADMIN', permissions: [] }) }));
vi.mock('@/app/admin/(console)/roles/queries', () => ({
  listRoleOptions: async () => [
    { id: '4', name: '劇場マネージャー' },
    { id: '1', name: '標準スタッフ' },
  ],
}));
vi.mock('@/lib/dev/tools', () => ({ isDevToolsEnabled: () => true }));
vi.mock('@/lib/appBaseUrl', () => ({ appBaseUrl: async () => 'http://localhost:3000' }));
vi.mock('@/lib/booking/holdCleanup', () => ({ cleanUpExpiredHolds: async () => ({}) }));
vi.mock('@/lib/api/rateLimit', () => ({ sweepRateLimits: async () => 0 }));
vi.mock('@/lib/booking/reminder', () => ({
  createReminderNotifications: async () => 0,
  sendReminderMails: async (params: unknown) => {
    calls.reminder.push(params);
    return 0;
  },
}));
vi.mock('@/lib/booking/waitlist', () => ({
  notifyWaitlist: async (params: unknown) => {
    calls.waitlist.push(params);
    return 0;
  },
}));
vi.mock('@/lib/mail/queue', () => ({
  processMailQueue: async (options: { timeBudgetMs?: number }) => {
    calls.queue.push(options);
    return { sent: 0, retrying: 0, failed: 0, expired: 0 };
  },
  sweepSentMails: async () => 0,
}));

import NewAccountPage from '@/app/admin/(console)/accounts/new/page';
import { GET } from '@/app/api/cron/notify/route';
import AccountForm from '@/app/admin/(console)/accounts/AccountForm';

/** 要素の木から、指定したコンポーネントの要素を探す */
function findElement(node: unknown, type: unknown): ReactElement<Record<string, unknown>> | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findElement(child, type);
      if (hit) return hit;
    }
    return null;
  }
  const el = node as ReactElement<{ children?: unknown }>;
  if (el.type === type) return el as ReactElement<Record<string, unknown>>;
  return findElement(el.props?.children, type);
}

// アカウント登録画面の初期値
describe('アカウント登録画面', () => {
  it('ロールは初期値なし（権限の強いロールが勝手に選ばれない）', async () => {
    const form = findElement(await NewAccountPage(), AccountForm);
    expect(form?.props.initial).toMatchObject({ role: 'STAFF', staffRoleId: '' });
    expect(form?.props.roles).toHaveLength(2);
  });
});

// 定期処理
describe('定期処理（/api/cron/notify）', () => {
  beforeEach(() => {
    calls.reminder = [];
    calls.waitlist = [];
    calls.queue = [];
  });

  it('リマインドと空席のお知らせは積むだけにし、送信は1か所でまとめて行う', async () => {
    const res = await GET(new Request('http://localhost/api/cron/notify'));
    expect(res.status).toBe(200);
    expect(calls.reminder[0]).toMatchObject({ kick: false });
    expect(calls.waitlist[0]).toMatchObject({ kick: false });
    expect(calls.queue).toHaveLength(1);
  });

  it('メールの送信にかける時間は、呼ばれてからの残り時間（関数の制限時間 60 秒より十分短い）', async () => {
    await GET(new Request('http://localhost/api/cron/notify'));
    expect(calls.queue[0].timeBudgetMs).toBeGreaterThan(30_000);
    expect(calls.queue[0].timeBudgetMs).toBeLessThanOrEqual(35_000);
  });
});
