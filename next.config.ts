import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite loads its WASM/data files from disk at runtime; bundling breaks those paths.
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  devIndicators: false,
  // Student photos and documents are uploaded through server actions (2 MB files).
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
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
