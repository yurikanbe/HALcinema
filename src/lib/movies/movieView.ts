import moviesData from '@/data/movies.json';
import type { Movie } from '@/types';

// 取り込み元（movies.json）で決めてある作品ごとの色
const PRESET_COLORS = new Map(
  (moviesData as { id: string; colors?: Movie['colors'] }[]).filter((m) => m.colors).map((m) => [m.id, m.colors!]),
);

// 色の決まっていない作品（管理画面で登録した作品）に使う色
const FALLBACK_COLORS = ['#1e293b', '#0c2c56', '#4e1238', '#164e63', '#3a2a14', '#1e1b4b', '#7c2d12', '#15803d'];

/** 公開日と今日（YYYY-MM-DD）から上映状態を決める */
export function movieStatus(releaseDate: string, today: string): Movie['status'] {
  return releaseDate <= today ? 'now_showing' : 'coming_soon';
}

/** 16進の色（#rrggbb）を透明にした rgba */
function transparent(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},0)`;
}

/** 作品のテーマ色（決まっていなければ識別子から1つ選ぶ） */
export function movieColors(slug: string): NonNullable<Movie['colors']> {
  const preset = PRESET_COLORS.get(slug);
  if (preset) return preset;
  let hash = 0;
  for (const ch of slug) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const solid = FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
  return { solid, fade: transparent(solid) };
}
