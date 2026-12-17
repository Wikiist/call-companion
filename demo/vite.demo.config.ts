// The no-login demo: the real app with convex/workspace.ts running in the browser on made-up data.
// `bun run build:demo` builds it into one file, public/gift/app.html, linked from the presents page.
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const repo = path.resolve(import.meta.dirname, "..");
const backend = (name: string) => path.join(repo, "demo/backend", name);
export default defineConfig({
  root: path.join(repo, "demo"),
  publicDir: false,
  base: "/",
  plugins: [
    {
      name: "demo-backend",
      enforce: "pre",
      resolveId(source, importer) {
        const from = (importer ?? "").replace(/\\/g, "/");
        if (source === "convex/react") return backend("convex-react.ts");
        if (source === "@convex-dev/auth/react") return backend("auth-react.ts");
        if (source === "@convex-dev/auth/server") return backend("auth-server.ts");
        if (/convex\/_generated\/api$/.test(source)) return backend("api.ts");
        if (source === "./functions" && from.endsWith("convex/workspace.ts")) return backend("functions.ts");
        return null;
      },
    },
    react(),
    tailwindcss(),
  ],
  resolve: { alias: { "@": path.join(repo, "src") } },
  build: { outDir: path.join(repo, "demo/dist"), emptyOutDir: true, assetsInlineLimit: 0 },
});
