import { defineConfig } from "vitest/config";

export default defineConfig({
  build: {
    // Keep light-dark() and other modern CSS intact (T-U06).
    cssTarget: ["chrome123", "firefox120", "safari17.5"],
    // No CSS minification: the minifier reorders declarations, and on body it moved the font
    // shorthand after font-variant-numeric, which resets the tabular figures (D-011).
    cssMinify: false,
  },
  test: {
    include: ["test/**/*.test.ts"],
    environment: "jsdom",
  },
});
