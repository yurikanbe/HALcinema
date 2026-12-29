import type { FacilityCategory, FacilityLogKind, FacilityStatus } from '@prisma/client';

/** 設備の種類・状態・記録の種類の表示名 */

export const FACILITY_CATEGORIES: { value: FacilityCategory; label: string }[] = [
  { value: 'PROJECTOR', label: '映写機' },
  { value: 'SOUND', label: '音響' },
  { value: 'SCREEN', label: 'スクリーン' },
  { value: 'SEATING', label: '座席' },
  { value: 'AIR_CONDITIONING', label: '空調' },
  { value: 'LIGHTING', label: '照明' },
  { value: 'SAFETY', label: '防災・安全' },
  { value: 'ACCESSIBILITY', label: 'バリアフリー' },
  { value: 'CONCESSION', label: '売店・厨房' },
  { value: 'OTHER', label: 'その他' },
];

export const FACILITY_STATUSES: { value: FacilityStatus; label: string; badge: string }[] = [
  { value: 'OPERATIONAL', label: '正常', badge: 'adm-badge--green' },
  { value: 'MAINTENANCE', label: '点検・修理中', badge: 'adm-badge--orange' },
  { value: 'BROKEN', label: '故障', badge: 'adm-badge--red' },
];

export const FACILITY_LOG_KINDS: { value: FacilityLogKind; label: string }[] = [
  { value: 'INSPECTION', label: '点検' },
  { value: 'REPAIR', label: '修理' },
  { value: 'TROUBLE', label: '故障・不具合' },
  { value: 'OTHER', label: 'その他' },
];

/** 種類の表示名 */
export function categoryLabel(value: string): string {
  return FACILITY_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

/** 状態の表示名と色 */
export function statusOf(value: string): { label: string; badge: string } {
  return FACILITY_STATUSES.find((s) => s.value === value) ?? { label: value, badge: 'adm-badge--gray' };
}

/** 記録の種類の表示名 */
export function logKindLabel(value: string): string {
  return FACILITY_LOG_KINDS.find((k) => k.value === value)?.label ?? value;
}
