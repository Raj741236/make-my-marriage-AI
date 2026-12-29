import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.MMM_E2E === "1" && {
    devIndicators: false,
  }),
  // Keep dev startup from writing agent instructions into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
