import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Demos are often shown from another device on the same network. Without this,
  // Next blocks cross-origin dev-asset requests and the page loads unstyled.
  allowedDevOrigins: ["10.104.114.7", "10.142.197.7", "localhost", "127.0.0.1"],
  // Present one public origin: browser API calls stay on /api and Vercel proxies
  // them to the separately deployed Go function.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "https://setu360-backend-pruthviraj4.vercel.app/api/:path*",
      },
    ];
  },
};

export default nextConfig;
