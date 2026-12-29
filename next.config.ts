import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  // Slightly above MAX_VIDEO_MB, for reels the owner uploads by hand.
  experimental: { serverActions: { bodySizeLimit: "55mb" } },
};
export default config;
