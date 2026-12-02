/** IR19-D4: synthetic config locations and fs failures; model listing is a fake, never an API call. */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { writeConfigAtomic } from "../../../src/app/config-write.js";
import { createCodarynApp } from "../../../src/app/index.js";
import { MODEL_PLACEHOLDER } from "../../../src/contracts/index.js";
import { initConfigText } from "../../../src/app/init-core.js";
import { runModels } from "../../../src/cli/models.js";
import { appEnvironment } from "./support.js";

const real = { open: fs.open, writeFile: fs.writeFile, rm: fs.rm };
const OTHER = "SOMEONE ELSE\n";
const MAIN = fileURLToPath(new URL("../../../src/cli/main.js", import.meta.url));
type Stage = "write" | "close" | "denied" | "collision" | "success" | "nonempty";
async function fixture(t: TestContext) {
  const root = await fs.realpath(await fs.mkdtemp(path.join(tmpdir(), "codaryn-ir19-4-")));
  t.after(async () => { await real.rm(root, { recursive: true, force: true }); });
  return { root, file: path.join(root, "config.json") };
}
const exists = (file: string) => fs.lstat(file).then(() => true, () => false);

/** Used in-process for models and as a preload before the actual CLI main for init. */
function install(file: string, stage: Stage, cleanupFails = false) {
  const saved = { open: fs.open, writeFile: fs.writeFile, rm: fs.rm };
  const fault = Object.assign(new Error("synthetic config failure"), { code: stage === "close" ? "EIO" : "ENOSPC" });
  let raced = false;
  const before = async () => {
    if (stage === "denied") throw fault;
    if (stage === "collision" && !raced) { raced = true; await saved.writeFile(file, OTHER, { flag: "wx" }); }
    if (stage === "nonempty") await saved.writeFile(path.join(path.dirname(file), "other.txt"), OTHER);
  };
  fs.open = (async (...args: Parameters<typeof fs.open>) => {
    if (args[0] !== file || args[1] !== "wx") return saved.open(...args);
    await before();
    const handle = await saved.open(...args);
    const write = handle.writeFile.bind(handle), close = handle.close.bind(handle);
    handle.writeFile = (async (...writeArgs: Parameters<typeof handle.writeFile>) => {
      if (stage === "write" || stage === "nonempty") { await write("PARTIAL\n"); throw fault; }
      await write(...writeArgs);
    }) as typeof handle.writeFile;
    let failed = false;
    handle.close = async () => { await close(); if (stage === "close" && !failed) { failed = true; throw fault; } };
    return handle;
  }) as typeof fs.open;
  fs.writeFile = (async (...args: Parameters<typeof fs.writeFile>) => {
    if (args[0] !== file) return saved.writeFile(...args);
    await before();
    if (stage === "write" || stage === "nonempty") { await saved.writeFile(file, "PARTIAL\n", { flag: "wx" }); throw fault; }
    await saved.writeFile(...args);
    if (stage === "close") throw fault; // writeFile's own handle has closed, then reports a close error.
  }) as typeof fs.writeFile;
  fs.rm = (async (...args: Parameters<typeof fs.rm>) => {
    if (cleanupFails && args[0] === file) throw Object.assign(new Error("synthetic cleanup failure"), { code: "EACCES" });
    return saved.rm(...args);
  }) as typeof fs.rm;
  syncBuiltinESMExports();
  return { fault, restore: () => { Object.assign(fs, saved); syncBuiltinESMExports(); } };
}

async function init(root: string, file: string, stage: Stage) {
  const hook = path.join(root, "fault.mjs");
  await real.writeFile(hook, `import fs from 'node:fs/promises'; import path from 'node:path'; import {syncBuiltinESMExports} from 'node:module'; const OTHER=${JSON.stringify(OTHER)}; (${install.toString()})(${JSON.stringify(file)},${JSON.stringify(stage)});`);
  return new Promise<{ exitCode: number | string; output: any }>((resolve, reject) => {
    execFile(process.execPath, ["--import", pathToFileURL(hook).href, MAIN, "init", "--config", file, "--json"], {
      cwd: root, windowsHide: true, timeout: 25_000,
      env: { SystemRoot: "C:/Windows", PATH: "C:/Program Files/nodejs;C:/Program Files/Git/cmd;C:/Windows/System32/WindowsPowerShell/v1.0;C:/Windows/System32", APPDATA: path.join(root, "appdata"), LOCALAPPDATA: path.join(root, "localappdata"), XDG_CONFIG_HOME: path.join(root, "xdg"), TEMP: root, TMP: root },
    }, (error, stdout) => {
      try { resolve({ exitCode: error === null ? 0 : error.code ?? -1, output: JSON.parse(stdout) }); }
      catch (failure) { reject(failure); }
    });
  });
}

for (const stage of ["write", "close", "denied"] as const) for (const layout of ["existing", "new", "mixed"] as const) {
  test(`IR19-4 init: ${stage}, ${layout} parents: no partial file, only owned empty folders removed`, { timeout: 30_000 }, async (t) => {
    const { root } = await fixture(t);
    const kept = path.join(root, "existing");
    await fs.mkdir(kept); await fs.writeFile(path.join(kept, "sentinel"), OTHER);
    const folder = layout === "existing" ? kept : path.join(layout === "mixed" ? kept : root, "new", "inner");
    const file = path.join(folder, "config.json");
    const out = await init(root, file, stage);
    assert.equal(out.output.code, "config_write_failed");
    assert.equal(out.output.message, "the config file could not be written at --config; nothing was changed");
    assert.equal(await exists(file), false);
    if (layout !== "existing") assert.equal(await exists(path.dirname(folder)), false);
    assert.equal(await fs.readFile(path.join(kept, "sentinel"), "utf8"), OTHER);
  });
}

for (const stage of ["collision", "success", "nonempty"] as const) {
  test(`IR19-4 init: ${stage} preserves existing data and normal creation`, { timeout: 30_000 }, async (t) => {
    const { root } = await fixture(t);
    const folder = path.join(root, "new", "inner"), file = path.join(folder, "config.json");
    const out = await init(root, file, stage);
    if (stage === "collision") { assert.equal(out.output.code, "config_exists"); assert.equal(await fs.readFile(file, "utf8"), OTHER); }
    else if (stage === "success") {
      assert.equal(out.exitCode, 0); assert.equal(out.output.status, "created");
      assert.equal(await fs.readFile(file, "utf8"), initConfigText({ model: MODEL_PLACEHOLDER, commands: [], protectedPaths: [], language: null }));
    } else {
      assert.equal(out.output.code, "config_write_failed"); assert.equal(await exists(file), false);
      assert.equal(await fs.readFile(path.join(folder, "other.txt"), "utf8"), OTHER);
    }
  });
}

for (const stage of ["write", "close", "collision", "success"] as const) {
  test(`IR19-4 models: ${stage}, fake listing, existing public errors and config bytes`, async (t) => {
    const { root, file } = await fixture(t);
    const injected = install(file, stage); t.after(injected.restore);
    let calls = 0;
    const out = await runModels({ argv: ["models", "--config", file, "--use", "fake-model", "--json"], cwd: root,
      env: { ANTHROPIC_API_KEY: "fake-key" }, readFile: (p) => fs.readFile(p, "utf8"), loadEnvFile: () => assert.fail("no vars file"),
      listModels: async () => { calls++; return { ok: true, models: [{ id: "fake-model", displayName: "Fake", createdAt: null, maxInputTokens: null, maxOutputTokens: null }] }; },
    });
    assert.equal(calls, 1);
    if (stage === "success") { assert.ok("text" in out); assert.equal(JSON.parse(out.text).selected.created, true); assert.equal(JSON.parse(await fs.readFile(file, "utf8")).model, "fake-model"); }
    else {
      assert.ok("output" in out && out.output.kind === "error"); assert.equal(out.output.code, "config_write_failed");
      assert.equal(out.output.message, "the config file could not be written, or it changed while models ran; it was left as it was");
      if (stage === "collision") assert.equal(await fs.readFile(file, "utf8"), OTHER);
      else assert.equal(await exists(file), false);
    }
  });
}

for (const stage of ["write", "close"] as const) for (const cleanupFails of [false, true]) {
  test(`IR19-4 writer: ${stage}, cleanup failure=${cleanupFails}, original error preserved`, async (t) => {
    const { file } = await fixture(t);
    const injected = install(file, stage, cleanupFails); t.after(injected.restore);
    await assert.rejects(writeConfigAtomic(file, "NEW\n", { exclusive: true, expected: null }), (error: unknown) => error === injected.fault);
    assert.equal(await exists(file), cleanupFails);
  });
}

for (const stage of ["write", "close", "denied"] as const) for (const layout of ["existing", "new", "mixed"] as const) {
  test(`IR19-4 app createSettings: ${stage}, ${layout} parents`, async (t) => {
    const { root } = await fixture(t);
    const kept = path.join(root, "existing");
    await fs.mkdir(kept); await fs.writeFile(path.join(kept, "sentinel"), OTHER);
    const folder = layout === "existing" ? kept : path.join(layout === "mixed" ? kept : root, "new", "inner");
    const file = path.join(folder, "config.json");
    const app = createCodarynApp(await appEnvironment(root, { env: {} }));
    const injected = install(file, stage); t.after(injected.restore);
    const out = await app.createSettings({ configPath: file, workspace: null });
    assert.ok(!out.ok); assert.equal(out.error.code, "config_write_failed");
    assert.equal(out.error.message, "the config file could not be written at --config; nothing was changed");
    assert.equal(await exists(file), false);
    if (layout !== "existing") assert.equal(await exists(path.dirname(folder)), false);
    assert.equal(await fs.readFile(path.join(kept, "sentinel"), "utf8"), OTHER);
  });
}

for (const stage of ["collision", "success", "nonempty"] as const) {
  test(`IR19-4 app createSettings: ${stage} preserves bytes and the public result`, async (t) => {
    const { root } = await fixture(t);
    const folder = path.join(root, "new", "inner"), file = path.join(folder, "config.json");
    const app = createCodarynApp(await appEnvironment(root, { env: {} }));
    const injected = install(file, stage); t.after(injected.restore);
    const out = await app.createSettings({ configPath: file, workspace: null });
    if (stage === "collision") {
      assert.ok(!out.ok); assert.equal(out.error.code, "config_exists"); assert.equal(await fs.readFile(file, "utf8"), OTHER);
    } else if (stage === "success") {
      assert.deepEqual(out, { ok: true, output: { schemaVersion: 1, kind: "init", status: "created", exitCode: 0,
        config: { source: "argument", display: "--config" }, interactive: false, model: "placeholder", language: null,
        commands: 0, protectedPaths: 0, keySet: false, overriddenBy: null } });
      assert.equal(await fs.readFile(file, "utf8"), initConfigText({ model: MODEL_PLACEHOLDER, commands: [], protectedPaths: [], language: null }));
    } else {
      assert.ok(!out.ok); assert.equal(out.error.code, "config_write_failed"); assert.equal(await exists(file), false);
      assert.equal(await fs.readFile(path.join(folder, "other.txt"), "utf8"), OTHER);
    }
  });
}
