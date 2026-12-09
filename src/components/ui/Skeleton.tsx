import type { CSSProperties, ElementType, ReactNode } from 'react';
import s from './Skeleton.module.css';

type Size = number | string;

/** 数値を px 指定に変換する */
const px = (v: Size | undefined) => (typeof v === 'number' ? `${v}px` : v);

/** 骨組みの1本（数値の幅・高さは px） */
export function Bone({
  w,
  h,
  r,
  shape,
  inline,
  dark,
  className,
  style,
  as: Tag = 'span',
}: {
  w?: Size;
  h?: Size;
  /** 角丸（数値なら px） */
  r?: Size;
  shape?: 'circle' | 'pill' | 'text';
  inline?: boolean;
  /** 暗い背景の上に置く */
  dark?: boolean;
  className?: string;
  style?: CSSProperties;
  as?: ElementType;
}) {
  const cls = [
    s.bone,
    shape === 'circle' && s.circle,
    shape === 'pill' && s.pill,
    shape === 'text' && s.text,
    inline && s.inline,
    dark && s.onDark,
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <Tag
      aria-hidden="true"
      className={cls}
      style={{ width: px(w), height: px(h), ...(r !== undefined ? { borderRadius: px(r) } : {}), ...style }}
    />
  );
}

/** 文章の骨組み（行ごとの幅を widths で渡す） */
export function BoneText({
  widths = ['100%', '92%', '64%'],
  fontSize,
  dark,
  className,
}: {
  widths?: Size[];
  fontSize?: Size;
  dark?: boolean;
  className?: string;
}) {
  return (
    <span className={`${s.textBlock}${className ? ` ${className}` : ''}`} style={{ fontSize: px(fontSize) }} aria-hidden="true">
      {widths.map((w, i) => (
        <Bone key={i} w={w} shape="text" dark={dark} />
      ))}
    </span>
  );
}

/** 読み込み中の領域の外枠（少し遅れて表示する） */
export function SkeletonRegion({
  label = '読み込み中',
  as: Tag = 'div',
  className,
  style,
  children,
}: {
  label?: string;
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <Tag className={`${s.region}${className ? ` ${className}` : ''}`} style={style} role="status" aria-busy="true">
      <span className={s.srOnly}>{label}</span>
      {children}
    </Tag>
  );
}

/** 同じ骨組みを n 個並べる */
export function repeat(n: number, render: (i: number) => ReactNode): ReactNode[] {
  return Array.from({ length: n }, (_, i) => render(i));
}
