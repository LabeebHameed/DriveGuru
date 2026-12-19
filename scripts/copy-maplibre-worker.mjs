// MapLibre's web worker has to be served as a plain file: bundlers cannot resolve it from inside the package.
// Runs after `pnpm install` so the copy always matches the installed maplibre-gl version.
import { copyFileSync, mkdirSync, existsSync } from "node:fs";

const from = new URL("../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url);
if (existsSync(from)) {
  mkdirSync(new URL("../public/maplibre/", import.meta.url), { recursive: true });
  copyFileSync(from, new URL("../public/maplibre/maplibre-gl-worker.mjs", import.meta.url));
}
