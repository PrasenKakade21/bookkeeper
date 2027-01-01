import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

const allowedDevOrigins = process.env.ALLOWED_DEV_ORIGINS?.split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [new URL("https://covers.openlibrary.org/**")],
    // Same-origin cover proxy carries the source in a query string. `search`
    // is an exact-string match (no globs), so it must be omitted — omitted
    // skips the query check and any query string is allowed.
    localPatterns: [{ pathname: "/api/cover" }],
  },
  ...(allowedDevOrigins?.length ? { allowedDevOrigins } : {}),
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default withSerwist(nextConfig);
