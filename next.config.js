/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    optimizePackageImports: ['zustand', 'gsap', 'socket.io-client'],
  },
  // No `env` default for NEXT_PUBLIC_API_URL: Next inlines it from .env* when set,
  // otherwise client code falls back to same-origin '/api'.
};

module.exports = nextConfig;
