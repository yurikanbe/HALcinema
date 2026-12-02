import type { AnnouncementTarget, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { sendMail } from '@/lib/admin/mailer';

/**
 * お知らせの配信。「配信する」ボタンも、予約配信の実行も、ここの deliverAnnouncement を使う。
 * 通知設定（notification_settings）は予約サイトのどこでも使われていないので、配信でも見ない。
 */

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

export function countRecipients(q: RecipientQuery): Promise<number> {
  return prisma.user.count({ where: recipientWhere(q) });
}

/**
 * お知らせを配信する。下書き・予約配信のものだけが対象（配信済みは何もしない＝二重配信の防止）。
 *  - 会員ごとに user_notifications を作る（announcement_id を付ける）
 *  - メールは、会員が登録したアドレスへ送る
 *  - status = SENT、sent_at、recipient_count を記録する
 * 戻り値は配信人数。すでに配信済みなら null。
 */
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
      select: { id: true, email: true, name: true },
    });
    if (a.sendInApp && users.length > 0) {
      await tx.userNotification.createMany({
        // 通知にリンクは付けない
        data: users.map((u) => ({ userId: u.id, kind: 'GENERAL' as const, title: a.title, body: a.body, announcementId: a.id })),
      });
    }
    await tx.memberAnnouncement.update({ where: { id }, data: { recipientCount: users.length } });
    return { announcement: a, users };
  }, { timeout: 60000 });

  if (!delivered) return null;
  const { announcement: a, users } = delivered;

  // メールは、配信の記録が済んでから送る（送れなくても配信は取り消さない）
  if (a.sendEmail) {
    await Promise.all(
      users.map((u) =>
        sendMail({ to: u.email, subject: `【HAL CINEMA】${a.title}`, text: `${u.name} 様\n\n${a.body}` }).catch((e) =>
          console.error('[deliverAnnouncement] メール送信に失敗しました', e),
        ),
      ),
    );
  }
  return users.length;
}

/**
 * 配信時刻が来た予約配信を、まとめて配信する。
 * 予約配信は自動では動かない（決定済み）。管理画面（ダッシュボード・お知らせ一覧）を開いたときに実行する。
 */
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
