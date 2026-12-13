import type { AdminAuditAction, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { AUDIT_ACTION_LABEL } from '@/lib/admin/auditLog';
import { periodRange, type Period } from '../sales/period';

export const AUDIT_PAGE_SIZE = 50;

export interface AuditSearch {
  action: '' | AdminAuditAction;
  period: Period;
  page: number;
}

/** URL の検索条件を読み取る */
export function parseAuditSearch(raw: Record<string, string | string[] | undefined>, period: Period): AuditSearch {
  /** 検索条件の値を1つ取り出す */
  const one = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '');
  const page = Number(one('page'));
  const action = one('action');
  return {
    action: action in AUDIT_ACTION_LABEL ? (action as AdminAuditAction) : '',
    period,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** 検索条件を URL のクエリ文字列にする */
export function auditQuery(s: AuditSearch, page = s.page): string {
  const q = new URLSearchParams();
  if (s.action) q.set('action', s.action);
  if (s.period.from) q.set('from', s.period.from);
  if (s.period.to) q.set('to', s.period.to);
  if (page > 1) q.set('page', String(page));
  const text = q.toString();
  return text ? `?${text}` : '';
}

/** 操作履歴を新しい順に検索する（件数とページつき） */
export async function searchAuditLogs(s: AuditSearch) {
  const range = periodRange(s.period);
  const where: Prisma.AdminAuditLogWhereInput = {
    ...(s.action ? { action: s.action } : {}),
    ...(range && (range.gte || range.lt) ? { createdAt: range } : {}),
  };
  /** 指定ページの履歴を取得する */
  const findPage = (p: number) =>
    prisma.adminAuditLog.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (p - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      select: { id: true, createdAt: true, actorName: true, action: true, summary: true, actor: { select: { role: true } } },
    });
  // 件数と一覧を並行して取得し、ページが範囲外のときだけ取り直す
  const [total, firstItems] = await Promise.all([prisma.adminAuditLog.count({ where }), findPage(s.page)]);
  const totalPages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const page = Math.min(s.page, totalPages);
  const items = page === s.page ? firstItems : await findPage(page);
  return { total, page, totalPages, items };
}
