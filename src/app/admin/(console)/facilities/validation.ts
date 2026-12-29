/** 設備の登録・編集と、点検・故障の記録の入力チェック（クライアントとサーバーで共通） */
import { fromDateInputValue, jstDbDate } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import type { FieldErrors } from '@/lib/admin/validation';
import { FACILITY_CATEGORIES, FACILITY_LOG_KINDS, FACILITY_STATUSES } from './constants';

export const FACILITY_TEXT_MAX = 100;
export const FACILITY_NOTE_MAX = 1000;
export const INSPECTION_INTERVAL_MAX = 3650;

export interface FacilityInput {
  name: string;
  category: string;
  /** スクリーンの ID。空ならロビーなどの共用部 */
  screenId: string;
  location: string;
  manufacturer: string;
  modelNumber: string;
  status: string;
  installedOn: string;
  inspectionIntervalDays: string;
  lastInspectedOn: string;
  note: string;
}

export interface FacilityLogInput {
  kind: string;
  performedOn: string;
  statusAfter: string;
  summary: string;
}

/** 入力値を文字列にそろえる */
function strings<K extends string>(input: unknown, keys: readonly K[]): Record<K, string> {
  const raw = (input ?? {}) as Record<string, unknown>;
  return Object.fromEntries(keys.map((k) => [k, typeof raw[k] === 'string' ? (raw[k] as string).trim() : ''])) as Record<K, string>;
}

/** 設備の入力値を文字列にそろえる */
export function sanitizeFacility(input: unknown): FacilityInput {
  return strings(input, [
    'name',
    'category',
    'screenId',
    'location',
    'manufacturer',
    'modelNumber',
    'status',
    'installedOn',
    'inspectionIntervalDays',
    'lastInspectedOn',
    'note',
  ] as const);
}

/** 記録の入力値を文字列にそろえる */
export function sanitizeFacilityLog(input: unknown): FacilityLogInput {
  return strings(input, ['kind', 'performedOn', 'statusAfter', 'summary'] as const);
}

/** 日付の項目を確かめる（空はよい。未来の日付は不可） */
function checkPastDate(e: FieldErrors, key: string, label: string, value: string, today: Date) {
  if (!value) return;
  const date = fromDateInputValue(value);
  if (!date) e[key] = msg('E0120', label);
  else if (date > today) e[key] = msg('E0121', label);
}

/** 文字数の上限を確かめる */
function checkMax(e: FieldErrors, key: string, label: string, value: string, max: number) {
  if (value.length > max) e[key] = msg('E0002', label, max);
}

/** 設備の入力チェック（today は日本時間の今日。テストで差し替えられる。editing なら状態と前回の点検日は確かめない） */
export function validateFacility(input: FacilityInput, today: Date = jstDbDate(0), options: { editing?: boolean } = {}): FieldErrors {
  const e: FieldErrors = {};
  if (!input.name) e.name = msg('E0001', '設備名');
  else checkMax(e, 'name', '設備名', input.name, FACILITY_TEXT_MAX);
  if (!FACILITY_CATEGORIES.some((c) => c.value === input.category)) e.category = msg('E0001', '種類');
  if (input.screenId && !/^\d{1,18}$/.test(input.screenId)) e.screenId = msg('E0003', 'スクリーン');
  if (!input.screenId && !input.location) e.location = msg('E0122');
  checkMax(e, 'location', '設置場所', input.location, FACILITY_TEXT_MAX);
  checkMax(e, 'manufacturer', 'メーカー', input.manufacturer, FACILITY_TEXT_MAX);
  checkMax(e, 'modelNumber', '型番', input.modelNumber, FACILITY_TEXT_MAX);
  // 編集では状態と前回の点検日を変えない（点検・故障の記録で変える）
  if (!options.editing && !FACILITY_STATUSES.some((s) => s.value === input.status)) e.status = msg('E0001', '状態');
  checkPastDate(e, 'installedOn', '設置日', input.installedOn, today);
  if (input.inspectionIntervalDays) {
    const n = Number(input.inspectionIntervalDays);
    if (!/^\d+$/.test(input.inspectionIntervalDays) || n < 1 || n > INSPECTION_INTERVAL_MAX) {
      e.inspectionIntervalDays = msg('E0004', '点検の間隔', 1, INSPECTION_INTERVAL_MAX);
    }
  }
  if (!options.editing) checkPastDate(e, 'lastInspectedOn', '前回の点検日', input.lastInspectedOn, today);
  checkMax(e, 'note', 'メモ', input.note, FACILITY_NOTE_MAX);
  return e;
}

/** 記録の入力チェック */
export function validateFacilityLog(input: FacilityLogInput, today: Date = jstDbDate(0)): FieldErrors {
  const e: FieldErrors = {};
  if (!FACILITY_LOG_KINDS.some((k) => k.value === input.kind)) e.kind = msg('E0001', '記録の種類');
  if (!input.performedOn) e.performedOn = msg('E0001', '実施日');
  else checkPastDate(e, 'performedOn', '実施日', input.performedOn, today);
  if (!FACILITY_STATUSES.some((s) => s.value === input.statusAfter)) e.statusAfter = msg('E0001', '記録後の状態');
  if (!input.summary) e.summary = msg('E0001', '内容');
  else checkMax(e, 'summary', '内容', input.summary, FACILITY_NOTE_MAX);
  return e;
}

/** 次の点検日（前回の点検日 + 間隔。どちらかがなければ null） */
export function nextInspectionDate(lastInspectedOn: Date | null, intervalDays: number | null): Date | null {
  if (!lastInspectedOn || !intervalDays) return null;
  return new Date(lastInspectedOn.getTime() + intervalDays * 86_400_000);
}

/** 点検の期限の状態（期限切れ／14日以内／それ以外） */
export function inspectionDue(nextOn: Date | null, today: Date = jstDbDate(0)): 'overdue' | 'soon' | null {
  if (!nextOn) return null;
  if (nextOn < today) return 'overdue';
  if (nextOn.getTime() - today.getTime() <= 14 * 86_400_000) return 'soon';
  return null;
}
