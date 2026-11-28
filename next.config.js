/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Type errors fail the build (tsc is at 0 since Stage 1 Types, 2026-11-28)
  typescript: {
    ignoreBuildErrors: false,
  },
  experimental: {
    optimizePackageImports: ['zustand', 'gsap', 'socket.io-client'],
  },
  // No `env` default for NEXT_PUBLIC_API_URL: Next inlines it from .env* when set,
  // otherwise client code falls back to same-origin '/api'.
};

module.exports = nextConfig;
