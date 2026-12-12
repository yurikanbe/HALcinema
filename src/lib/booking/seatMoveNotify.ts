import { prisma } from '@/lib/prisma';
import { sendMail } from '@/lib/admin/mailer';
import { formatJstFullDate, formatJstTime } from '@/lib/jstDate';

// 交換リクエストの結果
export type SeatMoveOutcome = 'approved' | 'declined';

/** 通知とメールに使う交換リクエストの内容を読む */
async function loadRequest(requestId: bigint) {
  return prisma.seatMoveRequest.findUnique({
    where: { id: requestId },
    select: {
      cashbackAmount: true,
      targetBookingId: true,
      targetBooking: {
        select: {
          user: { select: { id: true, email: true, name: true, notificationSetting: { select: { seatMoveNotify: true } } } },
        },
      },
      requesterUser: { select: { id: true, email: true, name: true, notificationSetting: { select: { seatMoveNotify: true } } } },
      targetBookingSeat: { select: { seat: { select: { rowLabel: true, seatNumber: true } } } },
      screening: { select: { startTime: true, movie: { select: { titleJa: true } } } },
    },
  });
}

/** 上映と座席を「作品（日時）の E-5 席」の形にする */
function describeSeat(req: NonNullable<Awaited<ReturnType<typeof loadRequest>>>): string {
  const { seat } = req.targetBookingSeat;
  const start = req.screening.startTime;
  return `${req.screening.movie.titleJa}（${formatJstFullDate(start)} ${formatJstTime(start)}）の ${seat.rowLabel}-${seat.seatNumber} 席`;
}

/** 通知を作り、設定で止められていなければメールも送る */
async function notify(
  user: { id: string; email: string; name: string; notificationSetting: { seatMoveNotify: boolean } | null },
  message: { title: string; body: string; href: string },
  baseUrl: string | null,
) {
  await prisma.userNotification.create({
    data: { userId: user.id, kind: 'GENERAL', title: message.title, body: message.body, href: message.href },
  });
  if (user.notificationSetting?.seatMoveNotify === false) return;
  const link = baseUrl ? `\n\n${baseUrl}${message.href}` : '';
  await sendMail({
    to: user.email,
    subject: `【HAL CINEMA】${message.title}`,
    text: `${user.name} 様\n\n${message.body}${link}\n\n※このメールは送信専用です。\n\nHAL CINEMA`,
  });
}

/** 交換リクエストが届いたことを、席の持ち主に知らせる（失敗しても依頼には影響させない） */
export async function notifySeatMoveRequested(requestId: bigint, baseUrl: string | null): Promise<void> {
  try {
    const req = await loadRequest(requestId);
    const owner = req?.targetBooking.user;
    if (!req || !owner) return;
    await notify(
      owner,
      {
        title: '座席交換リクエストが届きました',
        body: `${describeSeat(req)}に、別のお客様から交換リクエストが届きました。承諾すると ${req.cashbackAmount.toLocaleString('ja-JP')}円 のキャッシュバックがあります。上映開始の30分前までに、承諾または拒否を選んでください。`,
        href: `/mypage/seat-move?bookingId=${req.targetBookingId}`,
      },
      baseUrl,
    );
  } catch (error) {
    console.error('[seat-move-notify] 交換リクエストの通知を送れませんでした', error);
  }
}

/** 交換リクエストの結果を、依頼したお客様に知らせる（失敗しても応答には影響させない） */
export async function notifySeatMoveResponded(
  requestId: bigint,
  outcome: SeatMoveOutcome,
  refundedAmount: number,
  baseUrl: string | null,
): Promise<void> {
  try {
    const req = await loadRequest(requestId);
    const requester = req?.requesterUser;
    if (!req || !requester) return;
    const refund = refundedAmount > 0 ? ` お支払い済みの ${refundedAmount.toLocaleString('ja-JP')}円 は返金しました。` : '';
    await notify(
      requester,
      outcome === 'approved'
        ? {
            title: '座席交換リクエストが承諾されました',
            body: `${describeSeat(req)}への交換リクエストが承諾されました。座席はご予約に反映されています。${refund}`,
            href: '/mypage/history',
          }
        : {
            title: '座席交換リクエストは承諾されませんでした',
            body: `${describeSeat(req)}への交換リクエストは、席の持ち主により拒否されました。${refund}`,
            href: '/mypage/history',
          },
      baseUrl,
    );
  } catch (error) {
    console.error('[seat-move-notify] 交換リクエストの結果を送れませんでした', error);
  }
}
