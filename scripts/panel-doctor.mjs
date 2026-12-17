/**
 * Read-only, no Adobe login or project write. Run from any directory.
 * A matching External directory is not the same as a connected UXP panel.
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const repo = fileURLToPath(new URL("../", import.meta.url));
const source = join(repo, "panel");
const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== "--files-only")) {
  console.error("usage: node scripts/panel-doctor.mjs [--files-only]");
  process.exit(2);
}

function manifest(dir) {
  const data = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  // UDT flattens a single development host into the release host object.
  if (Array.isArray(data.host) && data.host.length === 1) data.host = data.host[0];
  return data;
}

function digest(dir, file) {
  // A Windows checkout may use CRLF where the package was built with LF.
  const text = readFileSync(join(dir, file), "utf8").replaceAll("\r\n", "\n");
  return createHash("sha256").update(text).digest("hex");
}

function inspectFiles() {
  const expected = manifest(source);
  console.log("Checkout:", expected.id, expected.version);
  const base = process.platform === "win32" ? process.env.APPDATA
    : process.platform === "darwin" ? join(homedir(), "Library", "Application Support") : null;
  if (!base) throw new Error("Expected macOS or Windows with APPDATA available.");
  const root = join(base, "Adobe", "UXP", "Plugins", "External");
  const matches = existsSync(root) ? readdirSync(root).filter(n => n.startsWith(expected.id + "_")) : [];
  if (!matches.length) throw new Error("No matching External folder. Check Creative Cloud or UPIA.");
  for (const name of matches) {
    const dir = join(root, name);
    const installed = manifest(dir);
    const diff = [];
    if (!isDeepStrictEqual(installed, expected)) diff.push("manifest.json");
    for (const file of ["index.html", "main.js"]) {
      if (digest(dir, file) !== digest(source, file)) diff.push(file);
    }
    console.log("External:", installed.version, diff.length ? "different: " + diff.join(", ") : "files match");
    if (diff.length) process.exitCode = 1;
  }
  if (matches.length !== 1) throw new Error("Multiple copies found; check the enabled version in UPIA.");
}

// Reuse the same MCP entry point as a normal tool call. Do not log project
// names, sequence names, raw environment reports, or project paths.
function call(tool, params) {
  const result = spawnSync(process.execPath, ["scripts/call.mjs", tool, JSON.stringify(params)], {
    cwd: repo, encoding: "utf8", windowsHide: true, timeout: 30000,
    env: { ...process.env, PPRO_PROXY_URL: "ws://127.0.0.1:3001" },
  });
  if (result.status !== 0) {
    const message = result.stdout || "";
    if (message.includes("no premierepro panel connected")) {
      throw new Error("Proxy answered, no panel. Open Window > UXP Plugins > Premiere MCP Agent.");
    }
    if (message.includes("cannot reach proxy")) throw new Error("Start npm run proxy on 127.0.0.1:3001.");
    throw new Error(tool + " failed. Check dependencies and the proxy log.");
  }
  try { return JSON.parse(result.stdout); }
  catch { throw new Error(tool + " did not return JSON."); }
}

function inspectLive() {
  const message = randomUUID();
  const echo = call("ppro_echo", { message });
  if (echo.message !== message || echo.app !== "premierepro" || !echo.version ||
      echo.version === "unknown" || /fake/i.test(echo.version) || !echo.receivedAt) {
    throw new Error("Not a valid Premiere echo. Check that no fake panel is running.");
  }
  console.log("ppro_echo:", echo.version);
  const env = call("ppro_env", {});
  if (env.appVersion !== echo.version || !env.panel?.loadedAt) {
    throw new Error("ppro_env did not confirm the same Premiere version and panel state.");
  }
  console.log("ppro_env: project open:", !!env.project, "sequence open:", !!env.sequence);
}

for (const check of args.length ? [inspectFiles] : [inspectFiles, inspectLive]) {
  try { check(); }
  catch (error) {
    console.error(check === inspectFiles ? "Files:" : "Live:", error.message);
    process.exitCode = 1;
  }
}
