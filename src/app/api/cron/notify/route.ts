import { jsonError, jsonOk } from '@/lib/api/response';
import { appBaseUrl } from '@/lib/appBaseUrl';
import { isDevToolsEnabled } from '@/lib/dev/tools';
import { createReminderNotifications, sendReminderMails } from '@/lib/booking/reminder';
import { notifyWaitlist } from '@/lib/booking/waitlist';

export const dynamic = 'force-dynamic';

/** 定期実行の呼び出し元か（CRON_SECRET がないときは開発環境だけ許す） */
function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return isDevToolsEnabled();
  return request.headers.get('authorization') === `Bearer ${secret}`;
}

/** 上映前日のリマインドと、空き待ちへの空席のお知らせをまとめて送る（何度呼んでも重複しない） */
export async function GET(request: Request) {
  if (!isAuthorized(request)) return jsonError('Unauthorized', 401);
  const now = new Date();
  const baseUrl = await appBaseUrl();
  const reminderNotifications = await createReminderNotifications({ now });
  const reminderMails = await sendReminderMails({ now, baseUrl });
  const waitlistNotified = await notifyWaitlist({ now, baseUrl });
  return jsonOk({ reminderNotifications, reminderMails, waitlistNotified });
}
