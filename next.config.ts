import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() { return [{source:'/walker-board',destination:'/walker-board.html'}]; }
};

export default nextConfig;
