import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/mcp": ["./data/*.csv"],
    "/health": ["./data/*.csv"],
  },
};

export default nextConfig;
