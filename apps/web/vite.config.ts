import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command, mode }) => {
  // Explicit local preview builds only. No hot-seat driver in a release.
  const network = mode === "network-table";
  if (command === "build" && mode !== "local-table" && !network)
    throw new Error(
      "Use build:local for the local game. Production requires the network controller.",
    );
  return {
    plugins: [
      react(),
      tailwindcss(),
      network && {
        name: "network-entry",
        transformIndexHtml: {
          order: "pre",
          handler: (html: string) => html.replace("/src/main.tsx", "/src/network/main.tsx"),
        },
      },
    ],
    build: { outDir: network ? "dist/network" : "dist/local" },
    server: { host: "127.0.0.1" },
  };
});
