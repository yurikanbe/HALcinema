import type { AnnouncementTarget, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { enqueueMails, kickMailQueue } from '@/lib/mail/queue';

/** お知らせの配信（「配信する」と予約配信の共通処理） */

export interface RecipientQuery {
  target: AnnouncementTarget;
  creatorId?: bigint | null;
  movieId?: bigint | null;
}

/** 配信対象の会員の条件。利用中（ACTIVE）の会員だけ。停止中の会員はログインできないので含めない */
function recipientWhere(q: RecipientQuery): Prisma.UserWhereInput {
  const base: Prisma.UserWhereInput = { role: 'MEMBER', status: 'ACTIVE' };
  if (q.target === 'CREATOR_FANS') return { ...base, userFavorites: { some: { creatorId: q.creatorId ?? BigInt(-1) } } };
  // 特定作品の予約者＝その映画に有効な予約（CONFIRMED）がある会員
  if (q.target === 'MOVIE_BOOKERS') {
    return { ...base, bookings: { some: { status: 'CONFIRMED', screening: { movieId: q.movieId ?? BigInt(-1) } } } };
  }
  return base;
}

/** 配信対象の会員数を数える */
export function countRecipients(q: RecipientQuery): Promise<number> {
  return prisma.user.count({ where: recipientWhere(q) });
}

/** お知らせを配信して人数を返す（配信済みなら null） */
export async function deliverAnnouncement(id: bigint): Promise<number | null> {
  const delivered = await prisma.$transaction(async (tx) => {
    // 状態を SENT に変えられた1回だけが配信する（同時に呼ばれても、片方は count = 0 になる）
    const claimed = await tx.memberAnnouncement.updateMany({
      where: { id, status: { in: ['DRAFT', 'SCHEDULED'] } },
      data: { status: 'SENT', sentAt: new Date() },
    });
    if (claimed.count === 0) return null;

    const a = await tx.memberAnnouncement.findUniqueOrThrow({ where: { id } });
    const users = await tx.user.findMany({
      where: recipientWhere({ target: a.target, creatorId: a.targetCreatorId, movieId: a.targetMovieId }),
      select: { id: true, email: true, name: true, notificationSetting: { select: { campaignNotify: true } } },
    });
    if (a.sendInApp && users.length > 0) {
      await tx.userNotification.createMany({
        // 通知にリンクは付けない
        data: users.map((u) => ({ userId: u.id, kind: 'GENERAL' as const, title: a.title, body: a.body, announcementId: a.id })),
      });
    }
    // メールは送信待ちに積むだけにして、配信の記録と同時に確定させる（送るのは少しずつ。失敗しても送り直す）
    let mailed = 0;
    if (a.sendEmail) {
      // メールを受け取らない設定の会員には、マイページの通知だけ届ける
      const mailUsers = users.filter((u) => u.notificationSetting?.campaignNotify !== false);
      mailed = await enqueueMails(
        mailUsers.map((u) => ({
          to: u.email,
          subject: `【HAL CINEMA】${a.title}`,
          text: `${u.name} 様\n\n${a.body}`,
          category: 'announcement' as const,
          refId: a.id.toString(),
        })),
        tx,
      );
    }
    await tx.memberAnnouncement.update({ where: { id }, data: { recipientCount: users.length } });
    return { recipients: users.length, mailed };
  }, { timeout: 60000 });

  if (delivered === null) return null;
  if (delivered.mailed > 0) await kickMailQueue();
  return delivered.recipients;
}

/** 配信時刻を過ぎた予約配信をまとめて配信する（管理画面を開いたときに実行） */
export async function deliverDueAnnouncements(): Promise<number> {
  const due = await prisma.memberAnnouncement.findMany({
    where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } },
    select: { id: true },
    orderBy: { scheduledAt: 'asc' },
  });
  let delivered = 0;
  for (const { id } of due) {
    try {
      if ((await deliverAnnouncement(id)) !== null) delivered += 1;
    } catch (e) {
      console.error('[deliverDueAnnouncements] 配信に失敗しました', id, e);
    }
  }
  return delivered;
}
