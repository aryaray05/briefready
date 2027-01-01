import type { NextConfig } from 'next';

const staticAnalyzer = process.env.BRIEFREADY_STATIC_ANALYZER === 'true';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: {
    BRIEFREADY_STATIC_ANALYZER: staticAnalyzer ? 'true' : 'false',
  },
  ...(staticAnalyzer
    ? {
        output: 'export' as const,
        basePath: '/briefready',
        images: { unoptimized: true },
        outputFileTracingRoot: process.cwd(),
      }
    : {}),
};

export default nextConfig;
