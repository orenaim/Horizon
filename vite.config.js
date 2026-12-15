import { defineConfig } from "vite";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Shown in the performance report so a pasted report says which build it came from.
function buildId() {
  const version = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;
  let sha = "unknown";
  try {
    sha = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    // Built outside a git checkout.
  }
  return `${version} (${sha}, ${new Date().toISOString().slice(0, 10)})`;
}

export default defineConfig({
  // A GitHub Pages project site is served from /<repo>/, not from the domain
  // root. The deploy workflow passes the prefix in; everything under public/ is
  // fetched through `asset()`, which reads it back out of import.meta.env.
  base: process.env.BASE_PATH || "/",
  define: { __BUILD_ID__: JSON.stringify(buildId()) },
  // Default port, unless the environment asks for another — which lets a second
  // dev server run alongside the first without treading on it.
  server: { port: Number(process.env.PORT) || 5173 },
  // Addons under three/addons import the bare "three" specifier. Without
  // deduping, Vite's dependency optimiser can hand the app and the addons two
  // separate copies of the library.
  resolve: { dedupe: ["three"] },
  optimizeDeps: { include: ["three", "three/addons/utils/BufferGeometryUtils.js"] },
});
