import type { AnnouncementStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { jstDateString, jstTimeString } from '../schedules/time';

export const STATUS_TABS: { value: '' | AnnouncementStatus; label: string }[] = [
  { value: '', label: 'すべて' },
  { value: 'DRAFT', label: '下書き' },
  { value: 'SCHEDULED', label: '予約配信' },
  { value: 'SENT', label: '配信済み' },
];

export const STATUS_LABEL: Record<AnnouncementStatus, string> = { DRAFT: '下書き', SCHEDULED: '予約配信', SENT: '配信済み' };
export const STATUS_BADGE: Record<AnnouncementStatus, string> = {
  DRAFT: 'adm-badge--lightblue',
  SCHEDULED: 'adm-badge--orange',
  SENT: 'adm-badge--blue',
};

export interface AnnouncementRow {
  id: string;
  title: string;
  target: 'ALL_MEMBERS' | 'CREATOR_FANS' | 'MOVIE_BOOKERS';
  /** 対象の人物名・映画名（なければ空） */
  targetName: string;
  /** 配信日時（配信済み＝配信した日時、予約配信＝配信予定の日時、下書き＝なし） */
  at: Date | null;
  status: AnnouncementStatus;
  authorName: string;
}

/** 状態ごとのお知らせ。配信日時の新しい順（下書きは作成日時の新しい順） */
export async function listAnnouncements(status: '' | AnnouncementStatus): Promise<AnnouncementRow[]> {
  const rows = await prisma.memberAnnouncement.findMany({
    where: status ? { status } : {},
    include: {
      createdBy: { select: { name: true } },
      targetCreator: { select: { name: true } },
      targetMovie: { select: { titleJa: true } },
    },
  });
  return rows
    .map((r) => ({
      sortKey: (r.status === 'SENT' ? r.sentAt : r.status === 'SCHEDULED' ? r.scheduledAt : null) ?? r.createdAt,
      row: {
        id: r.id.toString(),
        title: r.title,
        target: r.target,
        targetName: r.targetCreator?.name ?? r.targetMovie?.titleJa ?? '',
        at: r.status === 'SENT' ? r.sentAt : r.status === 'SCHEDULED' ? r.scheduledAt : null,
        status: r.status,
        authorName: r.createdBy?.name ?? '—',
      } satisfies AnnouncementRow,
    }))
    .sort((a, b) => b.sortKey.getTime() - a.sortKey.getTime())
    .map((x) => x.row);
}

/** 編集画面用。閲覧のみか（配信済み、または配信時刻を過ぎた予約配信）も返す */
export async function getAnnouncement(idText: string) {
  if (!/^\d+$/.test(idText)) return null;
  const a = await prisma.memberAnnouncement.findUnique({ where: { id: BigInt(idText) } });
  if (!a) return null;
  const readOnly = a.status === 'SENT' || (a.status === 'SCHEDULED' && !!a.scheduledAt && a.scheduledAt <= new Date());
  return {
    id: a.id.toString(),
    status: a.status,
    readOnly,
    recipientCount: a.recipientCount,
    sentAt: a.sentAt,
    input: {
      title: a.title,
      body: a.body,
      relatedMovieId: a.relatedMovieId?.toString() ?? '',
      target: a.target,
      targetCreatorId: a.targetCreatorId?.toString() ?? '',
      targetMovieId: a.targetMovieId?.toString() ?? '',
      sendInApp: a.sendInApp,
      sendEmail: a.sendEmail,
      timing: a.status === 'SCHEDULED' ? ('schedule' as const) : ('now' as const),
      scheduledAt: a.scheduledAt ? `${jstDateString(a.scheduledAt)}T${jstTimeString(a.scheduledAt)}` : '',
    },
  };
}

/** 推しクリエイター選択用の人物一覧 */
export async function listCreatorsForSelect(): Promise<{ id: string; name: string }[]> {
  const rows = await prisma.creator.findMany({
    orderBy: [{ nameKana: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
    select: { id: true, name: true },
  });
  return rows.map((c) => ({ id: c.id.toString(), name: c.name }));
}
