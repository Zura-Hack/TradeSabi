import type { NextConfig } from "next";

// GitHub Pages serves this repo at /TradeSabi/ and cannot run a Node server,
// so the Pages build is a static export with a base path. Everything else
// (local dev, Vercel) keeps the normal server build.
const pages = !!process.env.GITHUB_PAGES;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: { unoptimized: true },
  ...(pages
    ? { output: "export" as const, trailingSlash: true, basePath: "/TradeSabi", assetPrefix: "/TradeSabi" }
    : {}),
};

export default nextConfig;
