import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
