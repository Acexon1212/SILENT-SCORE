import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT = path.join(ROOT, "..", "dist");

await rm(OUTPUT, { recursive: true, force: true });
await mkdir(OUTPUT, { recursive: true });
await cp(path.join(ROOT, "..", "index.html"), path.join(OUTPUT, "index.html"));
await cp(path.join(ROOT, "..", "styles.css"), path.join(OUTPUT, "styles.css"));
await cp(path.join(ROOT, "..", "src"), path.join(OUTPUT, "src"), { recursive: true });

const indexPath = path.join(OUTPUT, "index.html");
const index = await readFile(indexPath, "utf8");
const htmlRoot = '<html lang="en">';
if (!index.includes(htmlRoot)) throw new Error("Could not mark the static output as demo-only.");
await writeFile(indexPath, index.replace(htmlRoot, '<html lang="en" data-demo-only="true">'));
await writeFile(path.join(OUTPUT, ".nojekyll"), "");

console.log("Built public demo-only site in dist/ (no Node proxy or API credentials included).");
