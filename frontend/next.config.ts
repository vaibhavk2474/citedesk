import type { NextConfig } from "next";

const authPaths = ["sign-up", "sign-in", "refresh", "logout"];

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  turbopack: {
    root: __dirname,
  },
  async rewrites() {
    const backendUrl = process.env.INTERNAL_API_BASE_URL?.trim()
      || process.env.NEXT_PUBLIC_API_BASE_URL?.trim()
      || (process.env.NODE_ENV === "development" ? "http://localhost:5000" : undefined);
    if (!backendUrl) return [];

    const baseUrl = backendUrl.replace(/\/+$/, "");
    return authPaths.map((action) => {
      const source = `/api/v1/auth/${action}`;
      return { source, destination: `${baseUrl}${source}` };
    });
  },
};

export default nextConfig;
