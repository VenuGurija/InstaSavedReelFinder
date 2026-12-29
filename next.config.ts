import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  // Slightly above maxVideoMb, for reels the owner uploads by hand.
  experimental: { serverActions: { bodySizeLimit: "55mb" } },
};
export default config;
