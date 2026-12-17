// Builds the no-login demo (demo/) and inlines it into one file: public/gift/app.html.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const run = Bun.spawnSync(["bunx", "vite", "build", "--config", "demo/vite.demo.config.ts"], { stdout: "inherit", stderr: "inherit" });
if (run.exitCode !== 0) process.exit(run.exitCode ?? 1);
const dist = "demo/dist";
const assets = readdirSync(join(dist, "assets"));
const js = readFileSync(join(dist, "assets", assets.find(f => f.endsWith(".js")) ?? ""), "utf8").replace(/<\/script/gi, "<\\/script");
const css = readFileSync(join(dist, "assets", assets.find(f => f.endsWith(".css")) ?? ""), "utf8");
const html = readFileSync(join(dist, "index.html"), "utf8")
  .replace(/<script type="module" crossorigin src="[^"]+"><\/script>/, () => "")
  .replace(/<link rel="stylesheet" crossorigin href="[^"]+">/, () => `<style>${css}</style>`)
  .replace("</body>", () => `<script type="module">${js}</script>\n</body>`);
writeFileSync("public/gift/app.html", html);
console.log(`public/gift/app.html: ${(html.length / 1024).toFixed(0)} KB`);
