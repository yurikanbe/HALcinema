/**
 * スクリーン編集の入力チェック（クライアントとサーバーで共通）
 * E0001 必須 / E0002 エリア名10字 / E0043 画像 / E0044 エリアは10件まで
 */
import { msg } from '@/lib/admin/messages';
import type { FieldErrors } from '@/lib/admin/validation';

export const MAX_PREVIEW_AREAS = 10;
export const AREA_NAME_MAX = 10;

export interface AreaCheck {
  name: string;
  /** 登録済みの画像、または新しく選んだ画像がある */
  hasImage: boolean;
  /** 選んだ画像が形式・サイズの条件を満たさない */
  imageInvalid: boolean;
}

/** 行ごとのエラーのキー */
export const areaKey = (index: number, field: 'name' | 'image') => `area${index}_${field}`;

export function validateScreen(input: { status: string; areas: AreaCheck[] }): FieldErrors {
  const e: FieldErrors = {};
  if (input.status !== 'ACTIVE' && input.status !== 'SUSPENDED') e.status = msg('E0001', '状態');
  if (input.areas.length > MAX_PREVIEW_AREAS) e.areas = msg('E0044', MAX_PREVIEW_AREAS);
  input.areas.forEach((a, i) => {
    if (!a.name.trim()) e[areaKey(i, 'name')] = msg('E0001', 'エリア名');
    else if (a.name.trim().length > AREA_NAME_MAX) e[areaKey(i, 'name')] = msg('E0002', 'エリア名', AREA_NAME_MAX);
    if (a.imageInvalid) e[areaKey(i, 'image')] = msg('E0043');
    else if (!a.hasImage) e[areaKey(i, 'image')] = msg('E0001', 'エリア画像');
  });
  return e;
}

const TYPE_SIZE: Record<string, string> = { Starry: '大', Abyss: '中', Cyber: '小' };

/** スクリーン名（'Starry 1'）から種類の表示（'Starry（大）'）を作る */
export function screenTypeLabel(conceptName: string): string {
  const type = conceptName.split(' ')[0];
  return TYPE_SIZE[type] ? `${type}（${TYPE_SIZE[type]}）` : type;
}
