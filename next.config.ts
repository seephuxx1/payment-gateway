import type { NextConfig } from "next";

// Public hosts the app is reached through (comma separated, e.g. "pay.example.com,119.59.113.57:3000").
// Needed when a reverse proxy does not forward the public host, and for dev servers opened from another host.
const publicHosts = ["119.59.113.57", ...(process.env.ALLOWED_ORIGINS ?? "").split(",")]
  .map((host) => host.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  // Container builds set BUILD_STANDALONE=1 to get a minimal self-contained server (see Dockerfile).
  ...(process.env.BUILD_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  allowedDevOrigins: publicHosts.map((host) => host.replace(/:\d+$/, "")),
  experimental: {
    // Slip photos are uploaded through a server action (the form limits them to 6 MB).
    serverActions: { allowedOrigins: publicHosts, bodySizeLimit: "8mb" },
  },
  // API answers carry balances and payment state: never let a proxy or browser keep a copy.
  async headers() {
    return [
      // Pages: no framing (clickjacking on money screens), no sniffing, minimal referrer, no device APIs.
      // The hosted checkout (/pay) is left embeddable so shops can show it inside their own pages.
      {
        source: "/((?!pay/|api/).*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
      {
        source: "/pay/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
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
