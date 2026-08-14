import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Standalone output produces a minimal self-contained server bundle
  // (only the deps actually used, no full node_modules) — this is what
  // frontend/admin/Dockerfile's runtime stage copies in.
  output: 'standalone',
  env: {
    API_URL: process.env.API_URL ?? 'http://localhost:3001/v1',
  },
};

export default nextConfig;
