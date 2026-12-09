import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

// Next.js 推奨のルール（Core Web Vitals と TypeScript）
const eslintConfig = [
  { ignores: ['.next/**', 'node_modules/**', 'prisma/migrations/**', 'next-env.d.ts', 'public/**'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    // 画像は public の最適化済みファイルを CSS で大きさを決めて使うため、<img> を許可する
    rules: { '@next/next/no-img-element': 'off' },
  },
  {
    files: ['prisma/**/*.js', 'scripts/**/*.{js,mjs}'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
];

export default eslintConfig;
