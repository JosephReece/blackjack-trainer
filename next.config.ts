import type { NextConfig } from "next";

// Static export so Tauri can serve the app from ./out. GitHub Pages serves the same build
// from a sub-path (/blackjack-trainer), set through PAGES_BASE_PATH by the Pages workflow.
const basePath = process.env.PAGES_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  images: { unoptimized: true },
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
