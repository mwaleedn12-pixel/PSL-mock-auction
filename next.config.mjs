import { existsSync, readdirSync } from "node:fs";
const folder = new URL("./public/anthems/", import.meta.url);
const clips = existsSync(folder) ? readdirSync(folder)
  .filter(file => /^[a-z0-9_-]+\.mp3$/.test(file))
  .map(file => file.slice(0, -4)) : [];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  env: { NEXT_PUBLIC_SALE_CLIPS: clips.join(",") },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
};

export default nextConfig;

