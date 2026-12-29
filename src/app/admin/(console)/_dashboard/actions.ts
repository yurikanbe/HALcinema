'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { recordAudit } from '@/lib/admin/auditLog';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { kickMailQueue, retryFailedMails } from '@/lib/mail/queue';
import { MAIL_RULE } from './queries';

/** 送信できなかったメールを、もう一度送る */
export async function retryFailedMailsAction(): Promise<void> {
  const actor = await requireAdminAction(MAIL_RULE);
  const count = await retryFailedMails();
  if (count > 0) {
    await recordAudit(actor, { action: 'MAIL_RETRY', targetType: 'mail', summary: `送信できなかったメール ${count}件を送り直し` });
    await kickMailQueue();
  }
  revalidatePath(adminRoutes.dashboard());
  redirect(`${adminRoutes.dashboard()}?msg=I0011`);
}
