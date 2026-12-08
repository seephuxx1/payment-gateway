import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Docker demo is accessed through this host instead of localhost.
  allowedDevOrigins: ["119.59.113.57"],
  cacheComponents: true,
  partialPrefetching: true,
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
