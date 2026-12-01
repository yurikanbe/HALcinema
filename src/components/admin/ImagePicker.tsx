'use client';

import { useEffect, useState } from 'react';
import { IMAGE_TYPES } from '@/lib/admin/validation';

/**
 * 画像の選択とプレビュー（ポスター・人物写真・視点プレビューで共通）
 * 形式とサイズの確認は onInvalid で親に知らせる（E0020 / E0050 / E0043 など）。
 * フォームには name で File が入る（未選択なら空）。
 */
export default function ImagePicker({
  id,
  name,
  currentUrl,
  maxBytes,
  shape = 'poster',
  onSelect,
  onInvalid,
  invalid,
}: {
  id: string;
  name: string;
  currentUrl?: string | null;
  maxBytes: number;
  shape?: 'poster' | 'square';
  onSelect?: (file: File | null) => void;
  onInvalid?: () => void;
  invalid?: boolean;
}) {
  const [preview, setPreview] = useState<string | null>(currentUrl ?? null);

  useEffect(() => () => {
    if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
  }, [preview]);

  return (
    <div className="adm-image">
      <label className={`adm-image__box${shape === 'square' ? ' adm-image__box--square' : ''}`} htmlFor={id} aria-invalid={invalid}>
        {preview ? <img src={preview} alt="選択した画像のプレビュー" /> : <span>画像を選択</span>}
        <input
          id={id}
          name={name}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            if (file && (!IMAGE_TYPES.includes(file.type) || file.size > maxBytes)) {
              e.target.value = '';
              onInvalid?.();
              return;
            }
            setPreview(file ? URL.createObjectURL(file) : currentUrl ?? null);
            onSelect?.(file);
          }}
        />
      </label>
      <span className="adm-hint">JPG／PNG、{Math.round(maxBytes / 1024 / 1024)}MB以内</span>
    </div>
  );
}
