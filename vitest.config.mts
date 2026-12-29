import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// 単体テスト（DB やサーバーを使わない）
export default defineConfig({
  // 画面のコンポーネント（.tsx）もテストで読めるようにする
  oxc: { jsx: { runtime: 'automatic' } },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
