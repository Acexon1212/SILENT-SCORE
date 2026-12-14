import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");

test("public demo build is marked demo-only and excludes server credentials", () => {
  try {
    execFileSync(process.execPath, [path.join(ROOT, "scripts", "build-demo.mjs")], {
      cwd: ROOT,
      stdio: "pipe",
    });

    const files = readdirSync(DIST).sort();
    assert.deepEqual(files, [".nojekyll", "index.html", "src", "styles.css"]);
    assert.match(readFileSync(path.join(DIST, "index.html"), "utf8"), /data-demo-only="true"/);
    assert.ok(existsSync(path.join(DIST, "src", "app.js")));
    assert.ok(existsSync(path.join(DIST, "src", "data.js")));
    assert.equal(existsSync(path.join(DIST, "server.js")), false);
    assert.equal(existsSync(path.join(DIST, ".env")), false);
    assert.equal(existsSync(path.join(DIST, ".env.example")), false);
  } finally {
    rmSync(DIST, { recursive: true, force: true });
  }
});
