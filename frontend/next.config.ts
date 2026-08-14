import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Demos are often shown from another device on the same network. Without this,
  // Next blocks cross-origin dev-asset requests and the page loads unstyled.
  allowedDevOrigins: ["10.104.114.7", "10.142.197.7", "localhost", "127.0.0.1"],
  // The Go API base is read at runtime from NEXT_PUBLIC_API_BASE (see .env.local).
};

export default nextConfig;
