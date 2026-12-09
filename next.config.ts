import type { NextConfig } from "next";

// Public hosts the app is reached through (comma separated, e.g. "pay.example.com,119.59.113.57:3000").
// Needed when a reverse proxy does not forward the public host, and for dev servers opened from another host.
const publicHosts = ["119.59.113.57", ...(process.env.ALLOWED_ORIGINS ?? "").split(",")]
  .map((host) => host.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  allowedDevOrigins: publicHosts.map((host) => host.replace(/:\d+$/, "")),
  experimental: {
    serverActions: { allowedOrigins: publicHosts },
  },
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
