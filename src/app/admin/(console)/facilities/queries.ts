import type { FacilityCategory, FacilityStatus, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { jstDbDate } from '@/lib/admin/dates';
import { FACILITY_CATEGORIES, FACILITY_STATUSES } from './constants';

export interface FacilitySearch {
  keyword: string;
  /** '' すべて / 'common' 共用部 / スクリーンの ID */
  place: string;
  category: FacilityCategory | '';
  status: FacilityStatus | '';
  /** '' すべて / 'overdue' 期限切れ / 'soon' 14日以内 */
  due: '' | 'overdue' | 'soon';
}

/** URL の検索条件を読む（不正な値は「すべて」にする） */
export function parseFacilitySearch(raw: Record<string, string | string[] | undefined>): FacilitySearch {
  /** 検索条件の値を1つ取り出す */
  const one = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '');
  const place = one('place');
  return {
    keyword: one('q').trim().slice(0, 100),
    place: place === 'common' || /^\d{1,18}$/.test(place) ? place : '',
    category: (FACILITY_CATEGORIES.find((c) => c.value === one('category'))?.value ?? '') as FacilitySearch['category'],
    status: (FACILITY_STATUSES.find((s) => s.value === one('status'))?.value ?? '') as FacilitySearch['status'],
    due: one('due') === 'overdue' || one('due') === 'soon' ? (one('due') as FacilitySearch['due']) : '',
  };
}

/** 検索条件を Prisma の条件にする */
export function facilityWhere(q: FacilitySearch, today: Date = jstDbDate(0)): Prisma.FacilityWhereInput {
  const and: Prisma.FacilityWhereInput[] = [];
  if (q.keyword) {
    and.push({
      OR: [
        { name: { contains: q.keyword, mode: 'insensitive' } },
        { manufacturer: { contains: q.keyword, mode: 'insensitive' } },
        { modelNumber: { contains: q.keyword, mode: 'insensitive' } },
        { location: { contains: q.keyword, mode: 'insensitive' } },
      ],
    });
  }
  if (q.place === 'common') and.push({ screenId: null });
  else if (q.place) and.push({ screenId: BigInt(q.place) });
  if (q.category) and.push({ category: q.category });
  if (q.status) and.push({ status: q.status });
  if (q.due === 'overdue') and.push({ nextInspectionOn: { lt: today } });
  if (q.due === 'soon') and.push({ nextInspectionOn: { gte: today, lte: new Date(today.getTime() + 14 * 86_400_000) } });
  return and.length > 0 ? { AND: and } : {};
}

/** 設備を検索する（スクリーン順・共用部は最後、同じ場所は種類・名前の順） */
export async function searchFacilities(q: FacilitySearch) {
  const rows = await prisma.facility.findMany({
    where: facilityWhere(q),
    take: 500,
    select: {
      id: true,
      name: true,
      category: true,
      status: true,
      location: true,
      modelNumber: true,
      nextInspectionOn: true,
      screen: { select: { screenNumber: true, conceptName: true } },
    },
  });
  const categoryOrder = new Map(FACILITY_CATEGORIES.map((c, i) => [c.value, i]));
  return rows.sort(
    (a, b) =>
      (a.screen?.screenNumber ?? 999) - (b.screen?.screenNumber ?? 999) ||
      (categoryOrder.get(a.category) ?? 0) - (categoryOrder.get(b.category) ?? 0) ||
      a.name.localeCompare(b.name, 'ja'),
  );
}

/** 状態ごとの件数（一覧の上に出す） */
export async function countFacilitiesByStatus(): Promise<Record<FacilityStatus, number>> {
  const groups = await prisma.facility.groupBy({ by: ['status'], _count: { _all: true } });
  const counts = { OPERATIONAL: 0, MAINTENANCE: 0, BROKEN: 0 } as Record<FacilityStatus, number>;
  for (const g of groups) counts[g.status] = g._count._all;
  return counts;
}

/** 設備の詳細と記録（新しい順に50件） */
export async function getFacility(idText: string) {
  if (!/^\d{1,18}$/.test(idText)) return null;
  return prisma.facility.findUnique({
    where: { id: BigInt(idText) },
    include: {
      screen: { select: { id: true, conceptName: true } },
      logs: { orderBy: [{ performedOn: 'desc' }, { id: 'desc' }], take: 50 },
    },
  });
}

/** 設置場所として選べるスクリーン */
export async function listScreenOptions(): Promise<{ id: string; name: string }[]> {
  const screens = await prisma.screen.findMany({ orderBy: { screenNumber: 'asc' }, select: { id: true, conceptName: true } });
  return screens.map((s) => ({ id: s.id.toString(), name: s.conceptName }));
}
