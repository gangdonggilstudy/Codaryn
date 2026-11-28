/** IR18-D1/D2: account for every stored result path without guessing a raw path. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { createCodarynApp } from "../../../src/app/index.js";
import { createRevertCommand, revertOutput } from "../../../src/app/revert-command.js";
import { inspectRun, revertRun } from "../../../src/store/index.js";
import { appEnvironment, tempDir } from "./support.js";

const RUN_ID = "20261112T050607Z-0f1e2d3c";
const PLAN_ID = "20261112T050600Z-0f1e2d3d";
const TOKEN_PATH = "notes/[[CODARYN_SECRET:0123456789abcdef]].txt";
const BEFORE = "original synthetic text\n";
const AFTER = "changed synthetic text\n";
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const change = (storedPath: string) => ({ path: storedPath, previousHash: sha(BEFORE), newHash: sha(AFTER), created: false });

async function tree(root: string): Promise<unknown> {
  const entries = (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  return Promise.all(entries.map(async (entry) => [entry.name, entry.isDirectory()
    ? await tree(path.join(root, entry.name)) : (await readFile(path.join(root, entry.name))).toString("hex")]));
}

type FixtureOptions = {
  paths?: readonly string[];
  recorded?: readonly string[];
  index?: "missing" | "broken" | readonly string[];
  kind?: "normal" | "plan" | "apply";
};

async function fixture(options: FixtureOptions = {}) {
  const base = await tempDir("codaryn-ir18-");
  const workspace = path.join(base, "work");
  const dir = path.join(workspace, ".codaryn/runs", RUN_ID);
  await mkdir(dir, { recursive: true });
  const paths = options.paths ?? ["lost.txt"];
  const recorded = options.recorded ?? [];
  const kind = options.kind ?? "normal";
  const first = {
    schemaVersion: 1, seq: 1, at: "2026-11-12T05:06:07.000Z", runId: RUN_ID,
    type: kind === "apply" ? "apply_started" : "run_started", taskId: "ir18", provider: "scripted",
    ...(kind === "apply" ? { planRunId: PLAN_ID, digest: sha("plan"), approval: "cli-flag", actions: 1, maxDurationMs: 60_000 } : {}),
  };
  const journal = [JSON.stringify(first), ...recorded.map((storedPath, i) => JSON.stringify({
    seq: i + 2, at: first.at, runId: RUN_ID, type: "file_changed", callId: `c${i}`, ...change(storedPath),
  }))].join("\n") + "\n";
  await writeFile(path.join(dir, "journal.jsonl"), journal);
  const result = {
    schemaVersion: 1, kind: kind === "apply" ? "apply" : "run", runId: RUN_ID, taskId: "ir18",
    status: kind === "plan" ? "needs-input" : "done", reason: kind === "plan" ? "plan_pending" : "verified",
    exitCode: kind === "plan" ? 3 : 0, provider: "scripted", changes: paths.map(change),
    verifiers: [], usage: { modelTurns: 1, toolCalls: paths.length, inputTokens: null, outputTokens: null, durationMs: 1 },
    journalPath: `.codaryn/runs/${RUN_ID}/journal.jsonl`, notices: [],
    ...(kind === "apply" ? { planRunId: PLAN_ID, digest: sha("plan"), applied: [
      { index: 0, action: { kind: "move", from: "lost.txt", to: "sorted/lost.txt", sha256: sha(AFTER) }, stored: null },
    ] } : {}),
  };
  await writeFile(path.join(dir, "result.json"), JSON.stringify(result));
  for (const storedPath of paths) {
    const actual = storedPath === TOKEN_PATH ? "notes/raw-secret.txt" : storedPath;
    await mkdir(path.dirname(path.join(workspace, actual)), { recursive: true });
    await writeFile(path.join(workspace, actual), AFTER);
  }
  const index = options.index ?? "missing";
  if (index !== "missing") {
    const snapshots = path.join(dir, "snapshots");
    await mkdir(snapshots);
    if (index === "broken") await writeFile(path.join(snapshots, "index.json"), "{broken");
    else {
      const entries = [];
      for (const [i, entryPath] of index.entries()) {
        entries.push({ path: entryPath, existed: true, file: `${i + 1}.orig` });
        await writeFile(path.join(snapshots, `${i + 1}.orig`), BEFORE);
      }
      await writeFile(path.join(snapshots, "index.json"), JSON.stringify({ schemaVersion: 1, entries }));
    }
  }
  const app = createCodarynApp(await appEnvironment(base, { env: {} }));
  assert.equal(await inspectRun(workspace, RUN_ID), "checked", "fixture reaches the existing N-26 boundary");
  return { base, workspace, dir, app, result };
}

for (const dryRun of [false, true]) {
  for (const index of ["missing", "broken"] as const) {
    test(`IR18: ${index} index and no file_changed => partial (${dryRun ? "preview" : "real"})`, async () => {
      const f = await fixture({ index });
      const before = await tree(f.workspace);
      const out = await f.app.revert({ workspace: f.workspace, runId: RUN_ID, dryRun });
      assert.ok(out.ok);
      assert.equal(out.output.status, "partial");
      assert.equal(out.output.exitCode, 3);
      assert.deepEqual(out.output.reverted, []);
      assert.deepEqual(out.output.skipped, [{ path: "lost.txt", reason: "missing_record" }]);
      assert.equal(await readFile(path.join(f.workspace, "lost.txt"), "utf8"), AFTER);
      if (dryRun) assert.deepEqual(await tree(f.workspace), before, "preview changes no bytes or names");
      else {
        const record = JSON.parse(await readFile(path.join(f.dir, "revert.json"), "utf8"));
        assert.equal(record.status, "partial");
        assert.equal(record.skipped, 1);
      }
    });
  }

  test(`IR18: one recorded file is handled and one lost path is counted (${dryRun})`, async () => {
    const f = await fixture({ paths: ["kept.txt", "lost.txt"], recorded: ["kept.txt"], index: ["kept.txt"] });
    const before = await tree(f.workspace);
    const out = await f.app.revert({ workspace: f.workspace, runId: RUN_ID, dryRun });
    assert.ok(out.ok);
    assert.equal(out.output.status, "partial");
    assert.equal(out.output.exitCode, 3);
    assert.deepEqual(out.output.reverted, [{ path: "kept.txt", action: "restored" }]);
    assert.deepEqual(out.output.skipped, [{ path: "lost.txt", reason: "missing_record" }]);
    assert.equal(await readFile(path.join(f.workspace, "kept.txt"), "utf8"), dryRun ? AFTER : BEFORE);
    assert.equal(await readFile(path.join(f.workspace, "lost.txt"), "utf8"), AFTER);
    if (dryRun) assert.deepEqual(await tree(f.workspace), before);
  });

  test(`IR18: duplicate paths are appended once in result order, with exact case (${dryRun})`, async () => {
    const f = await fixture({ paths: ["z.txt", "a.txt", "z.txt", "Z.txt"], recorded: ["a.txt"] });
    const out = await f.app.revert({ workspace: f.workspace, runId: RUN_ID, dryRun });
    assert.ok(out.ok);
    assert.deepEqual(out.output.skipped, [
      { path: "a.txt", reason: "missing_snapshot" },
      { path: "z.txt", reason: "missing_record" },
      { path: "Z.txt", reason: "missing_record" },
    ]);
  });

  test(`IR18: a token already skipped and its raw index entry keep their existing reasons (${dryRun})`, async () => {
    const f = await fixture({ paths: [TOKEN_PATH], recorded: [TOKEN_PATH], index: ["notes/raw-secret.txt"] });
    const out = await f.app.revert({ workspace: f.workspace, runId: RUN_ID, dryRun });
    assert.ok(out.ok);
    assert.deepEqual(out.output.skipped, [
      { path: TOKEN_PATH, reason: "missing_snapshot" }, { path: "notes/raw-secret.txt", reason: "missing_record" },
    ]);
    assert.equal(await readFile(path.join(f.workspace, "notes/raw-secret.txt"), "utf8"), AFTER);
  });

  test(`IR18: a result-only token is counted without restoration or raw-name matching (${dryRun})`, async () => {
    const f = await fixture({ paths: [TOKEN_PATH, TOKEN_PATH] });
    const out = await f.app.revert({ workspace: f.workspace, runId: RUN_ID, dryRun });
    assert.ok(out.ok);
    assert.equal(out.output.status, "partial");
    assert.equal(out.output.exitCode, 3);
    assert.deepEqual(out.output.skipped, [{ path: TOKEN_PATH, reason: "missing_record" }]);
    assert.equal(await readFile(path.join(f.workspace, "notes/raw-secret.txt"), "utf8"), AFTER);
  });

  test(`IR18: normal recorded changes are preserved (${dryRun})`, async () => {
    const f = await fixture({ paths: ["kept.txt"], recorded: ["kept.txt"], index: ["kept.txt"] });
    const out = await f.app.revert({ workspace: f.workspace, runId: RUN_ID, dryRun });
    assert.ok(out.ok);
    assert.equal(out.output.status, "complete");
    assert.equal(out.output.exitCode, 0);
    assert.deepEqual(out.output.reverted, [{ path: "kept.txt", action: "restored" }]);
    assert.deepEqual(out.output.skipped, []);
  });

  test(`IR18: T-10's cut last line keeps the index's missing_record (${dryRun})`, async () => {
    const f = await fixture({ index: ["lost.txt"] });
    const journal = path.join(f.dir, "journal.jsonl");
    await writeFile(journal, (await readFile(journal, "utf8")) + '{"type":"file_changed"');
    const out = await f.app.revert({ workspace: f.workspace, runId: RUN_ID, dryRun });
    assert.ok(out.ok);
    assert.deepEqual(out.output.skipped, [{ path: "lost.txt", reason: "missing_record" }]);
    assert.equal(out.output.status, "partial");
  });

  test(`IR18: no result preserves the store's existing decisions (${dryRun})`, async () => {
    const f = await fixture();
    await rm(path.join(f.dir, "result.json"));
    const out = await f.app.revert({ workspace: f.workspace, runId: RUN_ID, dryRun });
    assert.ok(out.ok);
    assert.equal(out.output.status, "complete");
    assert.deepEqual(out.output.skipped, []);
  });

  test(`IR18: N-26 still refuses a damaged result before touching files (${dryRun})`, async () => {
    const f = await fixture();
    await writeFile(path.join(f.dir, "result.json"), "{broken");
    const before = await tree(f.workspace);
    const out = await f.app.revert({ workspace: f.workspace, runId: RUN_ID, dryRun });
    assert.ok(!out.ok && out.error.code === "invalid_run_record");
    assert.deepEqual(await tree(f.workspace), before);
  });

  for (const kind of ["plan", "apply"] as const) {
    test(`IR18: ${kind} branch stays outside normal-run accounting (${dryRun})`, async () => {
      const f = await fixture({ kind });
      const out = await f.app.revert({ workspace: f.workspace, runId: RUN_ID, dryRun });
      assert.ok(out.ok);
      assert.equal(out.output.status, "complete");
      assert.deepEqual(out.output.reverted, []);
      assert.deepEqual(out.output.skipped, []);
    });
  }
}

test("IR18: an unreadable result stays ignored when a caller deliberately omits N-26", async () => {
  const f = await fixture();
  await writeFile(path.join(f.dir, "result.json"), "{broken");
  const command = createRevertCommand(revertRun, { dryRun: revertRun });
  const out = await command({ workspace: f.workspace, runId: RUN_ID, lockId: "ir18-lock", clock: { now: Date.now }, dryRun: true });
  assert.ok(out.ok);
  assert.equal(revertOutput(out, true).output.status, "complete");
  assert.deepEqual(out.outcome.skipped, []);
});
