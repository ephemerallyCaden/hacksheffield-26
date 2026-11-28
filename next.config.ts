import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Off: `next dev` would otherwise write a managed block into AGENTS.md, a protected path (AGENTS.md W8).
  agentRules: false,
  experimental: { agentFeedback: false },
};

export default nextConfig;
