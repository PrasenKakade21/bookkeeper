import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [new URL("https://covers.openlibrary.org/**")],
  },
  allowedDevOrigins: ["192.168.29.107"],
};

export default withSerwist(nextConfig);
