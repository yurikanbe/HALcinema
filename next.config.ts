import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  experimental: {
    // 管理画面の画像アップロード（ポスター5MB・視点プレビュー5MB）をサーバーアクションで受け取るため
    serverActions: { bodySizeLimit: '6mb' },
  },
};

export default nextConfig;
