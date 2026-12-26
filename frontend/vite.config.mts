import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import eslint from "vite-plugin-eslint";
import { env } from "process";

export default defineConfig({
  base: "/",
  plugins: [react(), eslint()],
  server: {
    open: false,
    port: 3000,
    allowedHosts: [
      "stage.mtgcombinator.com",
      "localhost",
      ...(env.ALLOWED_HOSTS?.split(",") ?? []),
    ],
  },
  resolve: {
    tsconfigPaths: true,
  },
  build: {
    rolldownOptions: {
      output: {
        // Libraries change less often than our code, so they get their own
        // chunks and stay cached across deploys
        codeSplitting: {
          groups: [
            {
              name: "react",
              test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/,
              priority: 2,
            },
          ],
        },
      },
    },
  },
});
