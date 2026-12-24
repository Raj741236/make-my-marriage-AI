import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep dev startup from writing agent instructions into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
