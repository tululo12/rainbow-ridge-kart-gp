// RAINBOW RIDGE KART GP — entry packager.
// Copies the static game, shot list and screenshots into the output
// directory and writes dossier.json via the vendored kit helper.
import { copyFileSync, mkdirSync, readdirSync, statSync, chmodSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyInto(relFrom: string, relTo: string): void {
  const dest = join(outputDir, relTo);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(join(root, relFrom), dest);
}

function copyGameAndShots(): void {
  copyInto("game/index.html", "game/index.html");
  copyInto("game/src/game.js", "game/src/game.js");
  copyInto("shots.json", "shots.json");
  const shotsDir = join(root, "screenshots");
  for (const name of readdirSync(shotsDir).sort()) {
    if (name.toLowerCase().endsWith(".jpg")) {
      copyInto(join("screenshots", name), join("screenshots", name));
    }
  }
}

async function makeDossier(): Promise<Uint8Array> {
  const result: unknown = await buildDossier(outputDir, caps);
  if (result instanceof Uint8Array) return result;
  if (typeof result === "string") return new TextEncoder().encode(result);
  return new TextEncoder().encode(JSON.stringify(result));
}

function relaxPermissions(dir: string): void {
  try { chmodSync(dir, 0o755); } catch { /* best effort */ }
  let names: string[] = [];
  try { names = readdirSync(dir); } catch { return; }
  for (const name of names) {
    const p = join(dir, name);
    try {
      if (statSync(p).isDirectory()) relaxPermissions(p);
      else chmodSync(p, 0o644);
    } catch { /* best effort */ }
  }
}

async function main(): Promise<void> {
  mkdirSync(outputDir, { recursive: true });
  copyGameAndShots();
  const dossier = await makeDossier();
  writeFileSync(join(outputDir, "dossier.json"), dossier);
  relaxPermissions(outputDir);
}

main().then(
  () => { process.exit(0); },
  (err) => { console.error(err); process.exit(1); },
);
