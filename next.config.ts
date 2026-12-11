import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev-Zugriff vom Handy über die lokale IP (nur `next dev`, ohne Wirkung in Production)
  allowedDevOrigins: ["192.168.0.250", "172.19.38.55"],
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
