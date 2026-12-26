import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command, mode }) => {
  // Explicit local preview builds only. No hot-seat driver in a release.
  const network = mode === "network-table";
  const club = mode === "club";
  if (command === "build" && mode !== "local-table" && !network && !club)
    throw new Error(
      "Use build:local for the local game. Production requires the network controller.",
    );
  return {
    plugins: [
      react(),
      tailwindcss(),
      (network || club) && {
        name: "network-entry",
        transformIndexHtml: {
          order: "pre",
          handler: (html: string) =>
            html
              .replace(
                "</head>",
                club
                  ? '<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-180.png"></head>'
                  : "</head>",
              )
              .replace("/src/main.tsx", club ? "/src/club/main.tsx" : "/src/network/main.tsx"),
        },
      },
    ],
    build: { outDir: club ? "dist/club" : network ? "dist/network" : "dist/local" },
    server: {
      host: "127.0.0.1",
      fs: {
        // Preserve Vite's default exclusions and keep the local database and bootstrap file private.
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem,key,p12,pfx,cer,der}",
          ".npmrc",
          ".yarnrc.yml",
          "**/.git/**",
          "**/.tools/**",
        ],
      },
    },
  };
});
