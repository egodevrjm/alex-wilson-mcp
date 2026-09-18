import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/mcp": ["./data/*.csv"],
    "/health": ["./data/*.csv"],
    "/directory.xlsx": ["./data/aw_holdings_directory.xlsx"],
  },
};

export default nextConfig;
