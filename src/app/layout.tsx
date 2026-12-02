import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// one typeface for the whole site: Host Grotesk (JJ, 2026-11-29), served by the site itself (no build-time download
// from Google Fonts). The three variables stay, so the display, text and label styles keep their own weights and sizes.
const display = localFont({ variable: "--f-display", display: "swap", src: [
  { path: "./fonts/host-grotesk-latin-500-normal.woff2", weight: "500" },
  { path: "./fonts/host-grotesk-latin-800-normal.woff2", weight: "800" },
] });
const text = localFont({ variable: "--f-text", display: "swap", src: [
  { path: "./fonts/host-grotesk-latin-400-normal.woff2", weight: "400" },
  { path: "./fonts/host-grotesk-latin-500-normal.woff2", weight: "500" },
] });
const mono = localFont({ variable: "--f-mono", display: "swap", src: [
  { path: "./fonts/host-grotesk-latin-400-normal.woff2", weight: "400" },
  { path: "./fonts/host-grotesk-latin-600-normal.woff2", weight: "600" },
] });

export const metadata: Metadata = {
  metadataBase: new URL("https://jjietay.github.io"),
  title: { default: "Juen Jie Tay / Robotics & AI", template: "%s / Juen Jie Tay" },
  description: "Juen Jie Tay builds robots that see, plan and move: a tracked ROS 2 robot, UR5e manipulation with vision-language-action models, and drone detection from camera, RF and audio.",
  openGraph: { type: "website", url: "/", title: "Juen Jie Tay / Robotics & AI", description: "Robots that see, plan and move.", images: [{ url: "/og.jpg", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", images: ["/og.jpg"] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
