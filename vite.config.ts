import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// https://vite.dev/config/ and https://vitest.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    // Pure TypeScript (src/prosody, src/agent) runs in Node. Component tests opt in to a DOM with
    // a `// @vitest-environment jsdom` comment at the top of the file.
    environment: "node",
    include: [
      "src/**/*.test.{ts,tsx}",
      "worker/**/*.test.ts",
      "scripts/**/*.test.ts",
      "bench/**/*.test.ts",
    ],
  },
});
