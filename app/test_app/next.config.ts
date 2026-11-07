import type { NextConfig } from 'next';

// 画像最適化（next/image）が許可するリモートホスト。
// wallog の画像は wallog.seitendan.com 経由のみ（実測: src/ 内の Image src は
// wallog.seitendan.com のみ、misskey.seitendan.com 等は <Image> の src として不使用）。
const ALLOWED_IMAGE_HOSTNAMES = ['wallog.seitendan.com'];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: ALLOWED_IMAGE_HOSTNAMES.map((hostname) => ({
      protocol: 'https',
      hostname,
    })),
  },
};

export default nextConfig;
