import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwind()],
  // WebView2 blocks inlined data: fonts under our self-only default CSP.
  build: { assetsInlineLimit: 0 },
  clearScreen: false,
  server: {
    watch: {
      ignored: [
        "**/src-tauri/**",
        "**/.local/**",
        "**/venv/**",
        "**/*.log",
        "**/samples/**",
        "**/.git/**",
      ],
    },
  },
});
