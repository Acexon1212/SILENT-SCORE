import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function availablePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolve);
  });
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function waitForHttp(url, child) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`Server exited early with status ${child.exitCode}.`);
    try { return await fetch(url); }
    catch { await new Promise((resolve) => setTimeout(resolve, 50)); }
  }
  throw new Error("Timed out waiting for the test server.");
}

test("server exposes only key-free status and serves static app assets without a configured key", { timeout: 15_000 }, async (t) => {
  const port = await availablePort();
  const child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), THE_ODDS_API_KEY: "", THE_ODDS_API_REGION: "eu" },
    stdio: "ignore",
  });
  t.after(async () => {
    if (child.exitCode === null) {
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }
  });

  const base = `http://127.0.0.1:${port}`;
  const statusResponse = await waitForHttp(`${base}/api/status`, child);
  assert.equal(statusResponse.status, 200);
  const status = await statusResponse.json();
  assert.equal(status.configured, false);
  assert.equal(Object.hasOwn(status, "apiKey"), false);
  assert.equal(Object.hasOwn(status, "key"), false);

  const catalogResponse = await fetch(`${base}/api/sports`);
  assert.equal(catalogResponse.status, 503);
  assert.match((await catalogResponse.json()).error, /No API key is configured/);

  const htmlResponse = await fetch(base);
  assert.equal(htmlResponse.status, 200);
  assert.match(await htmlResponse.text(), /Fetch upcoming fixtures/);

  const privateEnvResponse = await fetch(`${base}/.env.example`);
  assert.equal(privateEnvResponse.status, 404);
});
