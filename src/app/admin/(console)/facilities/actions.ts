'use server';

import type { FacilityCategory, FacilityLogKind, FacilityStatus } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { fromDateInputValue } from '@/lib/admin/dates';
import { msg } from '@/lib/admin/messages';
import { adminRoutes } from '@/lib/admin/routes';
import { requireAdminAction } from '@/lib/admin/session';
import { recordAudit } from '@/lib/admin/auditLog';
import { FORM_ERROR, type ActionResult } from '../movies/shared';
import { categoryLabel, logKindLabel, statusOf } from './constants';
import {
  nextInspectionDate,
  sanitizeFacility,
  sanitizeFacilityLog,
  validateFacility,
  validateFacilityLog,
  type FacilityInput,
  type FacilityLogInput,
} from './validation';

/** ID の文字列を確かめて bigint にする（不正なら null） */
function toId(text: string): bigint | null {
  return /^\d{1,18}$/.test(text) ? BigInt(text) : null;
}

/** 編集で変えられる値（状態と点検日は含めない） */
function toEditableData(input: FacilityInput) {
  return {
    name: input.name,
    category: input.category as FacilityCategory,
    screenId: input.screenId ? BigInt(input.screenId) : null,
    location: input.location || null,
    manufacturer: input.manufacturer || null,
    modelNumber: input.modelNumber || null,
    installedOn: fromDateInputValue(input.installedOn),
    inspectionIntervalDays: input.inspectionIntervalDays ? Number(input.inspectionIntervalDays) : null,
    note: input.note || null,
  };
}

/** 登録で保存する値（次の点検日は前回の点検日と間隔から計算する） */
function toData(input: FacilityInput) {
  const base = toEditableData(input);
  const lastInspectedOn = fromDateInputValue(input.lastInspectedOn);
  return {
    ...base,
    status: input.status as FacilityStatus,
    lastInspectedOn,
    nextInspectionOn: nextInspectionDate(lastInspectedOn, base.inspectionIntervalDays),
  };
}

/** 選んだスクリーンがあるか */
async function screenExists(screenId: bigint | null) {
  if (screenId === null) return true;
  return (await prisma.screen.count({ where: { id: screenId } })) > 0;
}

/** 一覧と詳細を作り直す */
function refresh(id?: string) {
  revalidatePath(adminRoutes.facilities());
  if (id) revalidatePath(adminRoutes.facilityDetail(id));
  revalidatePath(adminRoutes.dashboard());
}

/** 設備を登録する */
export async function createFacility(rawInput: FacilityInput): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'facilities.edit' });
  const input = sanitizeFacility(rawInput);
  const errors = validateFacility(input);
  if (Object.keys(errors).length > 0) return { errors };
  const data = toData(input);
  if (!(await screenExists(data.screenId))) return { errors: { screenId: msg('E0003', 'スクリーン') } };

  let id: string;
  try {
    const created = await prisma.facility.create({ data, select: { id: true } });
    id = created.id.toString();
    await recordAudit(actor, {
      action: 'FACILITY_CREATE',
      targetType: 'facility',
      targetId: id,
      summary: `設備「${data.name}」（${categoryLabel(data.category)}）を登録`,
    });
  } catch (e) {
    console.error('[createFacility]', e);
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  refresh();
  redirect(`${adminRoutes.facilityDetail(id)}?msg=I0001`);
}

/** 設備を更新する（状態と点検日は変えない。ほかの人が同時に記録した故障や点検を上書きしないよう、点検・故障の記録だけで変える） */
export async function updateFacility(idText: string, rawInput: FacilityInput): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'facilities.edit' });
  const id = toId(idText);
  if (id === null) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const input = sanitizeFacility(rawInput);
  const errors = validateFacility(input, undefined, { editing: true });
  if (Object.keys(errors).length > 0) return { errors };
  const data = toEditableData(input);
  if (!(await screenExists(data.screenId))) return { errors: { screenId: msg('E0003', 'スクリーン') } };

  try {
    const found = await prisma.$transaction(async (tx) => {
      // 記録と同時に保存されても、最新の前回の点検日から次の点検日を出す
      const rows = await tx.$queryRaw<{ lastInspectedOn: Date | null }[]>`
        SELECT "last_inspected_on" AS "lastInspectedOn" FROM "facilities" WHERE "id" = ${id} FOR UPDATE`;
      if (rows.length === 0) return false;
      await tx.facility.update({
        where: { id },
        data: { ...data, nextInspectionOn: nextInspectionDate(rows[0].lastInspectedOn, data.inspectionIntervalDays) },
      });
      return true;
    });
    if (!found) return { errors: { [FORM_ERROR]: msg('E0006') } };
    await recordAudit(actor, { action: 'FACILITY_UPDATE', targetType: 'facility', targetId: idText, summary: `設備「${data.name}」を更新` });
  } catch (e) {
    console.error('[updateFacility]', e);
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  refresh(idText);
  redirect(`${adminRoutes.facilityDetail(idText)}?msg=I0001`);
}

/** 設備を削除する（点検・故障の記録もいっしょに消える） */
export async function deleteFacility(idText: string): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'facilities.edit' });
  const id = toId(idText);
  if (id === null) return { errors: { [FORM_ERROR]: msg('E0006') } };
  try {
    const deleted = await prisma.facility.delete({ where: { id }, select: { name: true } });
    await recordAudit(actor, { action: 'FACILITY_DELETE', targetType: 'facility', targetId: idText, summary: `設備「${deleted.name}」を削除` });
  } catch (e) {
    console.error('[deleteFacility]', e);
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  refresh();
  redirect(`${adminRoutes.facilities()}?msg=I0002`);
}

/** 点検・修理・故障を記録し、設備の状態と点検日を更新する */
export async function addFacilityLog(idText: string, rawInput: FacilityLogInput): Promise<ActionResult> {
  const actor = await requireAdminAction({ permission: 'facilities.inspect' });
  const id = toId(idText);
  if (id === null) return { errors: { [FORM_ERROR]: msg('E0006') } };
  const input = sanitizeFacilityLog(rawInput);
  const errors = validateFacilityLog(input);
  if (Object.keys(errors).length > 0) return { errors };

  const performedOn = fromDateInputValue(input.performedOn)!;
  const kind = input.kind as FacilityLogKind;
  const statusAfter = input.statusAfter as FacilityStatus;
  try {
    const name = await prisma.$transaction(async (tx) => {
      // 同時に編集・記録されても、最新の値をもとに点検日を進める
      const rows = await tx.$queryRaw<{ name: string; lastInspectedOn: Date | null; inspectionIntervalDays: number | null }[]>`
        SELECT "name", "last_inspected_on" AS "lastInspectedOn", "inspection_interval_days" AS "inspectionIntervalDays"
        FROM "facilities" WHERE "id" = ${id} FOR UPDATE`;
      const facility = rows[0];
      if (!facility) return null;
      await tx.facilityMaintenanceLog.create({
        data: { facilityId: id, kind, performedOn, statusAfter, summary: input.summary, actorId: actor.id, actorName: actor.name.slice(0, 100) },
      });
      // 点検の記録が前回より新しければ、前回の点検日と次の点検日を進める
      const newerInspection = kind === 'INSPECTION' && (!facility.lastInspectedOn || performedOn >= facility.lastInspectedOn);
      await tx.facility.update({
        where: { id },
        data: {
          status: statusAfter,
          ...(newerInspection
            ? { lastInspectedOn: performedOn, nextInspectionOn: nextInspectionDate(performedOn, facility.inspectionIntervalDays) }
            : {}),
        },
      });
      return facility.name;
    });
    if (name === null) return { errors: { [FORM_ERROR]: msg('E0006') } };
    await recordAudit(actor, {
      action: 'FACILITY_LOG',
      targetType: 'facility',
      targetId: idText,
      summary: `設備「${name}」に${logKindLabel(kind)}を記録（状態：${statusOf(statusAfter).label}）`,
    });
  } catch (e) {
    console.error('[addFacilityLog]', e);
    return { errors: { [FORM_ERROR]: msg('E0006') } };
  }
  refresh(idText);
  redirect(`${adminRoutes.facilityDetail(idText)}?msg=I0001`);
}
