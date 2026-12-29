import { timingSafeEqual } from 'node:crypto';
import { jsonError, jsonOk } from '@/lib/api/response';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { isDevToolsEnabled } from '@/lib/dev/tools';
import { createReminderNotifications, sendReminderMails } from '@/lib/booking/reminder';
import { notifyWaitlist } from '@/lib/booking/waitlist';
import { cleanUpExpiredHolds } from '@/lib/booking/holdCleanup';
import { sweepRateLimits } from '@/lib/api/rateLimit';
import { processMailQueue, sweepSentMails } from '@/lib/mail/queue';

export const dynamic = 'force-dynamic';
// メールの送信待ちを送るぶん、長めに待つ
export const maxDuration = 60;

/** 定期実行の呼び出し元か（CRON_SECRET がないときは開発環境だけ許す） */
function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return isDevToolsEnabled();
  // 合言葉の長さや一致した位置が、応答時間から分からないように比べる
  const actual = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** 定期処理：期限切れの仮押さえの片づけ、上映前日のリマインド、空き待ちへの空席のお知らせ、メールの送信待ちの送信（何度呼んでも重複しない） */
export async function GET(request: Request) {
  if (!isAuthorized(request)) return jsonError('Unauthorized', 401);
  const now = new Date();
  const baseUrl = await appBaseUrl();
  // 先に席を放してから、空き待ちに知らせる
  const holds = await cleanUpExpiredHolds(now);
  const rateLimitsSwept = await sweepRateLimits().catch((error) => {
    console.error('[cron] 回数制限の古い記録を消せませんでした', error);
    return 0;
  });
  const reminderNotifications = await createReminderNotifications({ now });
  const reminderMails = await sendReminderMails({ now, baseUrl });
  const waitlistNotified = await notifyWaitlist({ now, baseUrl });
  // 送れずに残ったメール・送り直しの時刻が来たメールを送る（画面の操作のあとに送りきれなかったぶんもここで送る）
  const mailQueue = await processMailQueue({ timeBudgetMs: 40_000 });
  const sentMailsSwept = await sweepSentMails().catch((error) => {
    console.error('[cron] 送信済みメールの古い記録を消せませんでした', error);
    return 0;
  });
  return jsonOk({ ...holds, rateLimitsSwept, reminderNotifications, reminderMails, waitlistNotified, mailQueue, sentMailsSwept });
}
