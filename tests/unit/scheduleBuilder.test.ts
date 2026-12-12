import { describe, expect, it } from 'vitest';
import {
  CLOSE_MINUTE,
  OPEN_MINUTE,
  TURNOVER_MINUTES,
  isShowable,
  planDay,
  releaseWeight,
  toFormats,
  type PlanMovie,
  type PlanScreen,
} from '@/lib/movies/scheduleBuilder';
import { movieStatus } from '@/lib/movies/movieView';

/** テスト用の作品を作る */
function movie(key: string, over: Partial<PlanMovie> = {}): PlanMovie {
  return {
    key,
    durationMinutes: 120,
    releaseDate: '2026-11-01',
    endDate: null,
    theaterTypes: ['starry'],
    formats: ['SUBTITLED'],
    ...over,
  };
}

const STARRY: PlanScreen[] = [
  { key: 's1', theaterType: 'starry', order: 0 },
  { key: 's2', theaterType: 'starry', order: 1 },
];

// 上映できる作品の判定
describe('isShowable', () => {
  it('公開日前と上映終了日の翌日以降は上映しない', () => {
    const m = movie('a', { releaseDate: '2026-12-10', endDate: '2026-12-20' });
    expect(isShowable(m, '2026-12-09')).toBe(false);
    expect(isShowable(m, '2026-12-10')).toBe(true);
    expect(isShowable(m, '2026-12-20')).toBe(true);
    expect(isShowable(m, '2026-12-21')).toBe(false);
  });

  it('上映シアターが決まっていない作品は組まない', () => {
    expect(isShowable(movie('a', { theaterTypes: [] }), '2026-12-09')).toBe(false);
  });
});

// 新作ほど重み（上映の多さ）が大きい
describe('releaseWeight', () => {
  it('公開1週目・4週目まで・それ以降で重みが下がる', () => {
    expect(releaseWeight('2026-12-09', '2026-12-09')).toBe(4);
    expect(releaseWeight('2026-12-01', '2026-12-09')).toBe(2);
    expect(releaseWeight('2026-10-01', '2026-12-09')).toBe(1);
  });
});

// 1日分の編成
describe('planDay', () => {
  it('同じスクリーンの回は入れ替え時間をあけ、営業時間内に収まる', () => {
    const shows = planDay('2026-12-09', STARRY, [movie('a'), movie('b', { durationMinutes: 95 })]);
    expect(shows.length).toBeGreaterThan(0);
    for (const key of ['s1', 's2']) {
      const list = shows.filter((s) => s.screenKey === key).sort((a, b) => a.startMinute - b.startMinute);
      expect(list[0].startMinute).toBeGreaterThanOrEqual(OPEN_MINUTE);
      for (let i = 1; i < list.length; i++) {
        expect(list[i].startMinute - list[i - 1].endMinute).toBeGreaterThanOrEqual(TURNOVER_MINUTES);
      }
      for (const s of list) {
        expect(s.endMinute).toBeLessThanOrEqual(CLOSE_MINUTE);
        expect(s.startMinute % 5).toBe(0);
      }
    }
  });

  it('上映シアターに合わないスクリーンには組まない', () => {
    const shows = planDay('2026-12-09', STARRY, [movie('a', { theaterTypes: ['cyber'] })]);
    expect(shows).toEqual([]);
  });

  it('公開直後の作品は他より多く上映する', () => {
    const shows = planDay('2026-12-09', STARRY, [
      movie('new', { releaseDate: '2026-12-09' }),
      movie('old', { releaseDate: '2026-06-01' }),
    ]);
    /** 作品ごとの上映回数を数える */
    const count = (k: string) => shows.filter((s) => s.movieKey === k).length;
    expect(count('new')).toBeGreaterThan(count('old'));
    expect(count('old')).toBeGreaterThan(0);
  });

  it('字幕・吹替のある作品は回ごとに交互にする', () => {
    const shows = planDay('2026-12-09', STARRY, [movie('a', { formats: ['SUBTITLED', 'DUBBED'] })]);
    expect(new Set(shows.map((s) => s.format))).toEqual(new Set(['SUBTITLED', 'DUBBED']));
  });
});

// 上映形式と上映状態
describe('toFormats / movieStatus', () => {
  it('字幕・吹替の表記がなければオリジナル', () => {
    expect(toFormats(['字幕', '吹替'])).toEqual(['SUBTITLED', 'DUBBED']);
    expect(toFormats([])).toEqual(['ORIGINAL']);
  });

  it('公開日当日から上映中になる', () => {
    expect(movieStatus('2026-12-11', '2026-12-10')).toBe('coming_soon');
    expect(movieStatus('2026-12-11', '2026-12-11')).toBe('now_showing');
  });
});
