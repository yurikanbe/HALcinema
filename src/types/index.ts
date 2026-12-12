// 映画
export interface Movie {
  id: string;
  title: string;
  category: string;
  poster: string;
  description: string;
  duration: number;        // minutes
  year: number;
  releaseDate: string;     // 公開日 "YYYY-MM-DD"
  rating: string;          // "G" | "PG12" | "R15+" | "R18+"
  formats?: string[] | null; // ["字幕", "吹替"]
  cast: string[];
  director: string[];
  // 公開日から決まる（src/lib/movies.ts）
  status: 'now_showing' | 'coming_soon';
  theaters: string[];
  colors?: {
    solid: string;
    fade: string;
  };
}

// シアター
export interface TheaterGalleryPhoto {
  src: string;
  caption: string;
}

export interface Theater {
  id: 'starry' | 'abyss' | 'cyber';
  name: string;
  tagline: string;
  concept: string;
  description: string;
  seats: number;
  screens: number;
  features: string[];
  heroImage: string;
  gallery: TheaterGalleryPhoto[];
  stats: { label: string; value: string }[];
}

// 上映スケジュール
export interface Show {
  movieId: string;
  title: string;
  start: string;          // "HH:MM"
  duration: number;       // minutes
  format: string;         // "字幕" | "吹替" | "字幕・吹替"
  seats?: number;         // remaining seats; absent if taken
  taken?: boolean;
}

export interface ScreenSchedule {
  theaterId: 'starry' | 'abyss' | 'cyber';
  screen: string;         // "Screen 1" etc.
  shows: Show[];
}

// お知らせ
export type NewsCategory = 'campaign' | 'event' | 'info';

export interface NewsItem {
  id: string;
  title: string;
  category: NewsCategory;
  date: string;           // ISO date "YYYY-MM-DD"
  featured?: boolean;
  excerpt: string;
  body: string;           // 段落は空行で区切る
}

// メニュー
export interface MenuItem {
  id: string;
  name: string;
  tag: string;
  image: string;
  description: string;
}
