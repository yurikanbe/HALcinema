'use server';

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// 会員が切り替えられる通知メールの種類
export type NotificationSettingKey = 'campaignNotify' | 'seatMoveNotify';

const KEYS: NotificationSettingKey[] = ['campaignNotify', 'seatMoveNotify'];

/** 通知メールの受け取りを切り替えて保存する */
export async function updateNotificationSetting(key: NotificationSettingKey, enabled: boolean): Promise<{ ok: boolean }> {
  const session = await auth();
  if (!session?.user?.id || !KEYS.includes(key) || typeof enabled !== 'boolean') return { ok: false };
  await prisma.notificationSetting.upsert({
    where: { userId: session.user.id },
    create: { userId: session.user.id, [key]: enabled },
    update: { [key]: enabled },
  });
  return { ok: true };
}
