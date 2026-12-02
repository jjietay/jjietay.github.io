import type { NextConfig } from "next";
// allowedDevOrigins: the dev server also serves the laptop's network address, so a phone on the same Wi-Fi can open it
// devIndicators: false - no Next.js "N" badge at the bottom left in development (JJ 2026-11-30)
const nextConfig: NextConfig = { output: "export", trailingSlash: true, images: { unoptimized: true }, allowedDevOrigins: ["192.168.0.8"], devIndicators: false };
export default nextConfig;
