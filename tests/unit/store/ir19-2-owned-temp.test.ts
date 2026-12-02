/** IR19-D2/D2a: synthetic fs failures; no other processes, ACL changes or random-collision waiting. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { asRawText } from "../../../src/contracts/index.js";
import type { EngineResult, ResolvedPath } from "../../../src/contracts/index.js";
import { createExclusive, ensureRunDir, replaceAtomically } from "../../../src/store/common.js";
import { acquireLock, createChangeRecorder, writeResult, writeRevertRecord } from "../../../src/store/index.js";
import { createWorkspace } from "../../../src/workspace/index.js";

const real = { open: fs.open, writeFile: fs.writeFile, rename: fs.rename, link: fs.link, rm: fs.rm };
const RUN = "20260101T040000Z-0000000d";
const OLD = "FINAL ORIGINAL\n";
const OTHER = "SOMEONE ELSE\n";
const clock = { now: () => Date.UTC(2026, 0, 1, 4) };
const failure = () => Object.assign(new Error("synthetic write/publish failure"), { code: "EIO" });
const isTemp = (file: unknown): file is string => typeof file === "string" && /\.(?:tmp|codaryn-tmp)$/.test(file);
const exists = (file: string) => fs.lstat(file).then(() => true, () => false);
type Route = "exclusive" | "replace" | "snapshot" | "revert" | "lock" | "reclaim" | "workspace" | "result";
type Mode = "collision" | "write" | "publish";

async function fixture(t: TestContext, route: Route) {
  const root = await fs.realpath(await fs.mkdtemp(join(tmpdir(), "codaryn-ir19-2-")));
  t.after(async () => { await real.rm(root, { recursive: true, force: true }); });
  const dir = await ensureRunDir(root, RUN);
  let target = join(root, "final.json");
  if (route === "snapshot") { target = join(dir, "snapshots/1.orig"); await fs.mkdir(join(dir, "snapshots")); }
  if (route === "revert") target = join(dir, "revert.json");
  if (route === "result") target = join(dir, "result.json");
  if (route === "lock" || route === "reclaim") target = join(root, ".codaryn/lock.json");
  const original = route === "lock" || route === "reclaim"
    ? JSON.stringify({ pid: 4_000_001, runId: "dead", startedAt: "2025-01-01T00:00:00.000Z" }) + "\n" : OLD;
  await real.writeFile(target, original);
  const result = { schemaVersion: 1, kind: "run", runId: RUN, taskId: "synthetic", provider: "scripted", status: "done", reason: "verified", exitCode: 0, verifiers: [], changes: [], notices: [], usage: { modelTurns: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, durationMs: 1 }, journalPath: `.codaryn/runs/${RUN}/journal.jsonl` } as EngineResult;
  const workspace = route === "workspace" ? await createWorkspace({ root }) : null;
  const resolved = workspace === null ? null : await workspace.resolve("final.json", "write");
  const run = async (): Promise<unknown> => {
    switch (route) {
      case "exclusive": return createExclusive(target, "new\n");
      case "replace": return replaceAtomically(target, "new\n");
      case "snapshot": return createChangeRecorder({ workspaceRoot: root, runId: RUN }).saveOriginal({ relative: "report.txt", absolute: join(root, "report.txt") } as ResolvedPath, asRawText("snapshot\n"));
      case "revert": return writeRevertRecord(root, { schemaVersion: 1, kind: "revert_record", runId: RUN, at: "2026-01-01T04:01:00.000Z", status: "complete", reverted: 1, skipped: 0 });
      case "lock": case "reclaim": return acquireLock({ workspaceRoot: root, runId: RUN, clock, isProcessAlive: () => false, processStartTime: async () => null, processIdentity: async () => null, retryForMs: 30 });
      case "result": return writeResult(root, result);
      case "workspace": {
        assert.ok(workspace && resolved?.ok);
        return workspace.writeText({ path: resolved.path, expectedHash: createHash("sha256").update(original).digest("hex"), text: asRawText("new\n") });
      }
    }
  };
  return { root, dir, target, original, result, run };
}

/** Restore live built-in bindings before deleting each fixture; each test runs serially. */
function inject(t: TestContext, route: Route, mode: Mode, cleanupFails = false) {
  let temporary: string | undefined;
  let primary: unknown;
  const writeFailure = failure();
  const choose = (file: unknown): file is string => isTemp(file) && (route !== "reclaim" || basename(file).startsWith("lock.json.reclaim."));
  const before = async (file: unknown) => {
    if (!choose(file)) return false;
    temporary ??= file;
    if (mode === "collision") await real.writeFile(file, OTHER, { flag: "wx" });
    return true;
  };
  fs.open = (async (...args: Parameters<typeof fs.open>) => {
    const selected = args[1] === "wx" && await before(args[0]);
    let handle;
    try { handle = await real.open(...args); }
    catch (error) { if (selected) primary = error; throw error; }
    if (selected && mode === "write") {
      const write = handle.writeFile.bind(handle);
      handle.writeFile = (async () => { await write("OWN PARTIAL\n"); primary = writeFailure; throw writeFailure; }) as typeof handle.writeFile;
    }
    return handle;
  }) as typeof fs.open;
  fs.writeFile = (async (...args: Parameters<typeof fs.writeFile>) => {
    const selected = await before(args[0]);
    if (selected && mode === "write") {
      await real.writeFile(args[0], "OWN PARTIAL\n", { flag: "wx" }); primary = writeFailure; throw writeFailure;
    }
    try { return await real.writeFile(...args); }
    catch (error) { if (selected) primary = error; throw error; }
  }) as typeof fs.writeFile;
  fs.rename = (async (...args: Parameters<typeof fs.rename>) => {
    if (mode === "publish" && args[0] === temporary) { primary = writeFailure; throw writeFailure; }
    return real.rename(...args);
  }) as typeof fs.rename;
  fs.link = (async (...args: Parameters<typeof fs.link>) => {
    if (mode === "publish" && args[0] === temporary) { primary = writeFailure; throw writeFailure; }
    return real.link(...args);
  }) as typeof fs.link;
  fs.rm = (async (...args: Parameters<typeof fs.rm>) => {
    if (cleanupFails && args[0] === temporary) throw Object.assign(new Error("synthetic cleanup failure"), { code: "EACCES" });
    return real.rm(...args);
  }) as typeof fs.rm;
  syncBuiltinESMExports();
  t.after(() => { Object.assign(fs, real); syncBuiltinESMExports(); });
  return { temporary: () => { assert.ok(temporary); return temporary; }, primary: () => primary };
}

async function temporaryFiles(root: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await fs.readdir(root, { withFileTypes: true })) {
    const file = join(root, entry.name);
    if (entry.isDirectory()) found.push(...await temporaryFiles(file));
    else if (isTemp(file)) found.push(file);
  }
  return found.sort();
}

for (const route of ["exclusive", "replace", "snapshot", "revert", "lock", "reclaim", "workspace", "result"] as const) {
  for (const mode of ["collision", "write", "publish"] as const) {
    test(`IR19-2 ${route}: ${mode} preserves final target and owns only its created temporary`, async (t) => {
      const f = await fixture(t, route);
      const injected = inject(t, route, mode);
      let thrown: unknown;
      let outcome: unknown;
      try { outcome = await f.run(); } catch (error) { thrown = error; }
      if (route === "workspace") assert.deepEqual(outcome, { ok: false, code: "io_error" });
      else {
        assert.ok(thrown, "the injected failure is surfaced");
        assert.equal(thrown, injected.primary(), "cleanup preserves the original error object");
        assert.equal((thrown as NodeJS.ErrnoException).code, mode === "collision" ? "EEXIST" : "EIO");
      }
      assert.equal(await fs.readFile(f.target, "utf8"), f.original);
      const temporary = injected.temporary();
      if (mode === "collision") assert.equal(await fs.readFile(temporary, "utf8"), OTHER);
      else assert.equal(await exists(temporary), false);
      assert.deepEqual(await temporaryFiles(f.root), mode === "collision" ? [temporary] : [], "other owned lock temporaries are also cleaned");
    });
  }
}

for (const route of ["exclusive", "replace", "snapshot", "revert", "lock", "reclaim", "result"] as const) {
  test(`IR19-2 ${route}: failed cleanup does not mask the original write failure`, async (t) => {
    const f = await fixture(t, route);
    const injected = inject(t, route, "write", true);
    await assert.rejects(f.run, (error: unknown) => error === injected.primary() && (error as NodeJS.ErrnoException).code === "EIO");
    assert.equal(await fs.readFile(f.target, "utf8"), f.original);
    assert.equal(await exists(injected.temporary()), true, "best-effort cleanup can fail");
  });
}

test("IR19-3 result: an old PID temporary stays untouched while result.json is replaced", async (t) => {
  const f = await fixture(t, "result");
  const legacy = `${f.target}.${process.pid}.tmp`;
  await real.writeFile(legacy, OTHER);
  await f.run();
  assert.equal(await fs.readFile(legacy, "utf8"), OTHER);
  assert.equal(await fs.readFile(f.target, "utf8"), JSON.stringify(f.result) + "\n");
  assert.deepEqual(await temporaryFiles(f.root), [legacy]);
});
