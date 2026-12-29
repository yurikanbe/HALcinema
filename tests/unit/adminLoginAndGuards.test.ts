import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  check: 'ok' as 'ok' | 'invalid' | 'locked',
  devTools: false,
  screening: null as { startTime: Date } | null,
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findFirst: async () => state.user },
    screening: { findUnique: async () => state.screening },
  },
}));
vi.mock('@/lib/account/loginLock', () => ({ checkPasswordWithLock: async () => state.check }));
vi.mock('@/lib/account/passwordStamp', () => ({ passwordStamp: () => 'stamp' }));
vi.mock('@/lib/dev/tools', () => ({
  isDevToolsEnabled: () => state.devTools,
  isSeedAccountEmail: (email: string) => email.endsWith('@halcinema.test'),
}));

import { verifyAdminCredentials } from '@/lib/admin/authCore';
import {
  ensureRequesterBookingAllowsSeatMove,
  ensureScreeningAllowsSeatMove,
  ensureTargetBookingAllowsSeatMove,
  SeatMoveGuardError,
} from '@/lib/booking/seatMoveGuards';

// 管理画面ログイン
describe('verifyAdminCredentials', () => {
  beforeEach(() => {
    state.user = { id: 'u1', email: 'staff@example.com', name: 'スタッフ', role: 'STAFF', status: 'ACTIVE', passwordHash: 'h' };
    state.check = 'ok';
    state.devTools = false;
  });

  it('有効な運営ユーザーはログインできる', async () => {
    expect(await verifyAdminCredentials(' staff@example.com ', 'pw')).toMatchObject({ ok: true, user: { id: 'u1', role: 'STAFF' } });
  });

  it('会員・停止中・パスワード違いは同じ「invalid」にする（理由を示さない）', async () => {
    state.user = { ...state.user, role: 'MEMBER' };
    expect(await verifyAdminCredentials('staff@example.com', 'pw')).toEqual({ ok: false, code: 'invalid' });
    state.user = { ...state.user, role: 'STAFF', status: 'SUSPENDED' };
    expect(await verifyAdminCredentials('staff@example.com', 'pw')).toEqual({ ok: false, code: 'invalid' });
    state.user = { ...state.user, status: 'ACTIVE' };
    state.check = 'invalid';
    expect(await verifyAdminCredentials('staff@example.com', 'pw')).toEqual({ ok: false, code: 'invalid' });
  });

  it('ロック中は locked を返す', async () => {
    state.check = 'locked';
    expect(await verifyAdminCredentials('staff@example.com', 'pw')).toEqual({ ok: false, code: 'locked' });
  });

  it('デモアカウントは開発環境のときだけ使える', async () => {
    expect(await verifyAdminCredentials('demo-admin@halcinema.test', 'demo1234')).toEqual({ ok: false, code: 'invalid' });
    state.devTools = true;
    expect((await verifyAdminCredentials('demo-admin@halcinema.test', 'demo1234')).ok).toBe(true);
  });

  it('空の入力は問い合わせずに invalid', async () => {
    expect(await verifyAdminCredentials('', 'pw')).toEqual({ ok: false, code: 'invalid' });
    expect(await verifyAdminCredentials('a@example.com', '')).toEqual({ ok: false, code: 'invalid' });
  });
});

// 座席交換の条件
describe('座席交換の条件', () => {
  it('上映30分前を過ぎたら交換できない', async () => {
    state.screening = { startTime: new Date(Date.now() + 20 * 60_000) };
    await expect(ensureScreeningAllowsSeatMove(BigInt(1))).rejects.toThrow('30分前');
    state.screening = { startTime: new Date(Date.now() + 60 * 60_000) };
    await expect(ensureScreeningAllowsSeatMove(BigInt(1))).resolves.toBeDefined();
  });

  it('上映が始まっていたら、または上映がなければ交換できない', async () => {
    state.screening = { startTime: new Date(Date.now() - 1000) };
    await expect(ensureScreeningAllowsSeatMove(BigInt(1))).rejects.toThrow('上映開始前');
    state.screening = null;
    await expect(ensureScreeningAllowsSeatMove(BigInt(1))).rejects.toMatchObject({ status: 404 });
  });

  it('予約の状態を確かめる', () => {
    expect(() => ensureTargetBookingAllowsSeatMove('PENDING')).toThrow(SeatMoveGuardError);
    expect(() => ensureTargetBookingAllowsSeatMove('CONFIRMED')).not.toThrow();
    expect(() => ensureRequesterBookingAllowsSeatMove('CANCELLED')).toThrow(SeatMoveGuardError);
    expect(() => ensureRequesterBookingAllowsSeatMove('PENDING')).not.toThrow();
  });
});

// アップロード画像
describe('saveImage と readUpload', () => {
  let uploadDir = '';
  let uploads: typeof import('@/lib/admin/uploads');

  // 保存先はテストのあいだだけ使う一時フォルダにする（保存先は読み込み時に決まるので、設定してから読み込む）
  beforeAll(async () => {
    uploadDir = mkdtempSync(path.join(tmpdir(), 'hal-upload-'));
    process.env.UPLOAD_DIR = uploadDir;
    vi.resetModules();
    uploads = await import('@/lib/admin/uploads');
  });

  afterAll(() => {
    delete process.env.UPLOAD_DIR;
    rmSync(uploadDir, { recursive: true, force: true });
  });

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

  it('中身が申告どおりの PNG なら保存して読み出せる', async () => {
    const saved = await uploads.saveImage(new File([png], 'a.png', { type: 'image/png' }), 'screens');
    expect(saved).toMatch(/^\/uploads\/screens\/.+\.png$/);
    const read = await uploads.readUpload(saved.replace('/uploads/', '').split('/'));
    expect(read?.type).toBe('image/png');
    expect(read?.data.equals(png)).toBe(true);
  });

  it('種類を偽った画像や、対応しない形式は保存しない', async () => {
    await expect(uploads.saveImage(new File([Buffer.from('<svg/>')], 'a.png', { type: 'image/png' }), 'movies')).rejects.toThrow('UNSUPPORTED_TYPE');
    await expect(uploads.saveImage(new File([png], 'a.gif', { type: 'image/gif' }), 'movies')).rejects.toThrow('UNSUPPORTED_TYPE');
  });

  it('保存先の外や画像以外のファイルは読ませない', async () => {
    expect(await uploads.readUpload(['..', '..', 'package.json'])).toBeNull();
    expect(await uploads.readUpload(['screens', 'x.txt'])).toBeNull();
    expect(await uploads.readUpload(['screens', 'missing.png'])).toBeNull();
  });
});

