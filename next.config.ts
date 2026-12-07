import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // native module + pdf parser should not be bundled
  serverExternalPackages: ["better-sqlite3", "pdf-parse"],
  outputFileTracingIncludes: {
    "/**": ["./data/startups.json"],
  },
};

export default nextConfig;
