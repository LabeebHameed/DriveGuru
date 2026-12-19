import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite loads its WASM/data files from disk at runtime; bundling breaks those paths.
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  // Bill photos / PDFs and student photos and documents are uploaded through server actions.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
