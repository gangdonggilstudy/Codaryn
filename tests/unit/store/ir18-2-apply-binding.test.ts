/** IR18-2-D1: bind a usable apply result to journal evidence before any revert writes. Synthetic files only. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { createCodarynApp } from "../../../src/app/index.js";
import { CLI_ERROR_EXIT_CODES, planActionShown } from "../../../src/contracts/index.js";
import type { ContentHash, MaskedPlanAction, ResolvedPlanAction, StoredPlanAction } from "../../../src/contracts/index.js";
import { createApplyJournal, createPlanRecorder, inspectRun, markPlanApplied, prepareDiscardedRoot, RevertRunError, revertRun } from "../../../src/store/index.js";
import { appEnvironment, exists, tempDir } from "../app/support.js";

const PLAN = "20261112T050600Z-abcdef01";
const APPLY = "20261112T050607Z-abcdef02";
const REPORT = "synthetic report bytes\n";
const OLD = "synthetic discarded bytes\n";
const MASKED = "inbox/[[CODARYN_SECRET:0123456789abcdef]].txt";
const clock = { now: () => Date.UTC(2026, 10, 12, 5, 6, 7) };
const hash = (text: string): ContentHash => createHash("sha256").update(text).digest("hex") as ContentHash;
type Obj = Record<string, any>;
type Edit = (records: Obj[], result: Obj) => void;

async function tree(root: string): Promise<unknown> {
  const entries = (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  return Promise.all(entries.map(async (entry) => [entry.name, entry.isDirectory()
    ? await tree(path.join(root, entry.name)) : (await readFile(path.join(root, entry.name))).toString("hex")]));
}

async function fixture(options: { edit?: Edit; result?: "missing" | "broken"; plan?: "broken" | "missing" } = {}) {
  const base = await tempDir("codaryn-ir18-2-binding-");
  const workspace = path.join(base, "work");
  await mkdir(path.join(workspace, "inbox"), { recursive: true });
  await mkdir(path.join(workspace, "sorted"));
  await writeFile(path.join(workspace, "inbox/report.txt"), REPORT);
  await writeFile(path.join(workspace, "inbox/old.log"), OLD);
  const actions: ResolvedPlanAction[] = [
    { kind: "move", from: "inbox/report.txt", to: "sorted/report.txt", sha256: hash(REPORT) },
    { kind: "discard", path: "inbox/old.log", sha256: hash(OLD) },
  ];
  const shown = [{ ...actions[0], from: MASKED }, actions[1]] as MaskedPlanAction[];
  const digest = await createPlanRecorder({ workspaceRoot: workspace, runId: PLAN }).savePlan(
    actions.map((action, index) => ({ ...action, shown: planActionShown(shown[index]!) }) as StoredPlanAction),
  );
  assert.equal(await markPlanApplied({ workspaceRoot: workspace, planRunId: PLAN, applyRunId: APPLY, at: new Date(clock.now()).toISOString() }), "marked");
  const discarded = await prepareDiscardedRoot(workspace, APPLY);
  const journal = createApplyJournal({ workspaceRoot: workspace, runId: APPLY, clock });
  await journal.append({ type: "apply_started", schemaVersion: 1, planRunId: PLAN, taskId: "ir18-2", digest, approval: "cli-flag", actions: 2, maxDurationMs: 60_000 });
  await journal.append({ type: "plan_checked", problems: [], inventoryLimitReached: false });
  for (const [index, action] of actions.entries()) {
    await journal.append({ type: "plan_item_started", index, action: shown[index]! });
    if (action.kind === "move") {
      await rename(path.join(workspace, action.from), path.join(workspace, action.to));
      const masked = shown[index] as Extract<MaskedPlanAction, { kind: "move" }>;
      await journal.append({ type: "file_moved", index, from: masked.from, to: masked.to, sha256: action.sha256 });
    } else {
      await rename(path.join(workspace, action.path), path.join(discarded, "1"));
      const masked = shown[index] as Extract<MaskedPlanAction, { kind: "discard" }>;
      await journal.append({ type: "file_discarded", index, path: masked.path, stored: "1", sha256: action.sha256 });
    }
  }
  const usage = { modelTurns: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, durationMs: 1, repairAttempts: 0 };
  await journal.append({ type: "run_finished", status: "done", reason: "verified", usage });
  await journal.close();
  const dir = path.join(workspace, ".codaryn/runs", APPLY);
  const result: Obj = {
    schemaVersion: 1, kind: "apply", runId: APPLY, planRunId: PLAN, taskId: "ir18-2", digest,
    status: "done", reason: "verified", exitCode: 0,
    applied: shown.map((action, index) => ({ index, action, stored: index === 0 ? null : "1" })),
    verifiers: [], usage, journalPath: `.codaryn/runs/${APPLY}/journal.jsonl`, notices: [],
  };
  const file = path.join(dir, "journal.jsonl");
  const records: Obj[] = (await readFile(file, "utf8")).trim().split("\n").map((line) => JSON.parse(line));
  options.edit?.(records, result);
  await writeFile(file, records.map((record) => JSON.stringify(record)).join("\n") + "\n");
  if (options.result !== "missing") await writeFile(path.join(dir, "result.json"), options.result === "broken" ? "{broken" : JSON.stringify(result));
  const planFile = path.join(workspace, ".codaryn/runs", PLAN, "plan.json");
  if (options.plan === "broken") await writeFile(planFile, "changed plan bytes\n");
  if (options.plan === "missing") await rm(planFile);
  return { workspace, discarded, dir, app: createCodarynApp(await appEnvironment(base, { env: {} })) };
}

const headerOnly: Edit = (records) => { records.splice(1); };
const startsOnly: Edit = (records) => {
  const kept = records.filter((r) => !["file_moved", "file_discarded", "run_finished"].includes(r.type));
  records.splice(0, records.length, ...kept);
};

for (const dryRun of [false, true]) {
  for (const plan of [undefined, "broken"] as const) {
    test(`IR18-2: result items without journal evidence reject before empty success (${dryRun}, plan ${plan})`, async () => {
      const f = await fixture({ edit: headerOnly, plan });
      assert.equal(await inspectRun(f.workspace, APPLY), "checked");
      const before = await tree(f.workspace);
      const out = await f.app.revert({ workspace: f.workspace, runId: APPLY, dryRun });
      assert.ok(!out.ok);
      assert.equal(out.error.code, "invalid_run_record");
      assert.equal(CLI_ERROR_EXIT_CODES[out.error.code], 2);
      assert.deepEqual(await tree(f.workspace), before, "reject changes no files, including the moved/discarded bytes");
      assert.equal(await exists(path.join(f.dir, "revert.json")), false);
    });
  }

  for (const mode of ["full", "starts", "done"] as const) {
    test(`IR18-2: ${mode} evidence restores real paths and keeps masked output (${dryRun})`, async () => {
      const edit: Edit | undefined = mode === "starts" ? startsOnly : mode === "done" ? (records) => {
        records.splice(0, records.length, ...records.filter((r) => r.type !== "plan_item_started"));
      } : undefined;
      const f = await fixture({ edit });
      const before = await tree(f.workspace);
      const out = await f.app.revert({ workspace: f.workspace, runId: APPLY, dryRun });
      assert.ok(out.ok);
      assert.equal(out.output.status, "complete");
      assert.equal(out.output.exitCode, 0);
      assert.deepEqual(out.output.skipped, []);
      assert.deepEqual(out.output.reverted.map((item) => item.path), ["inbox/old.log", MASKED]);
      if (dryRun) assert.deepEqual(await tree(f.workspace), before);
      else {
        assert.equal(await readFile(path.join(f.workspace, "inbox/report.txt"), "utf8"), REPORT);
        assert.equal(await readFile(path.join(f.workspace, "inbox/old.log"), "utf8"), OLD);
        assert.equal(await exists(path.join(f.workspace, "sorted/report.txt")), false);
        assert.equal(await exists(path.join(f.discarded, "1")), false);
        const record = JSON.parse(await readFile(path.join(f.dir, "revert.json"), "utf8"));
        assert.deepEqual([record.status, record.reverted, record.skipped], ["complete", 2, 0]);
      }
    });
  }

  for (const result of ["missing", "broken"] as const) {
    for (const empty of [false, true]) {
      test(`IR18-2: ${result} result preserves store fallback, empty=${empty} (${dryRun})`, async () => {
        const f = await fixture({ result, edit: empty ? headerOnly : undefined });
        const before = await tree(f.workspace);
        const out = await revertRun({ workspaceRoot: f.workspace, runId: APPLY, dryRun });
        assert.equal(out.reverted.length, empty ? 0 : 2);
        assert.deepEqual(out.skipped, []);
        if (dryRun || empty) assert.deepEqual(await tree(f.workspace), before);
        else assert.equal(await readFile(path.join(f.workspace, "inbox/report.txt"), "utf8"), REPORT);
      });
    }
  }

  const contradictions: [string, Edit][] = [
    ["result index outside header", (_j, r) => { r.applied[0].index = 2; }],
    ["result index outside plan", (j, r) => { j[0]!.actions = 3; r.applied[0].index = 2; }],
    ["result kind", (_j, r) => { r.applied[0] = { index: 0, action: { kind: "discard", path: MASKED, sha256: hash(REPORT) }, stored: "0" }; }],
    ["result hash", (_j, r) => { r.applied[0].action.sha256 = hash("different"); }],
    ["duplicate result index", (_j, r) => { r.applied.push(structuredClone(r.applied[0])); }],
    ["conflicting duplicate result", (_j, r) => { const duplicate = structuredClone(r.applied[0]); duplicate.action.sha256 = hash("other"); r.applied.push(duplicate); }],
    ["done missing from result", (_j, r) => { r.applied.splice(0, 1); }],
    ["empty result contradicts done", (_j, r) => { r.applied = []; }],
    ["one lost journal item", (j) => { j.splice(0, j.length, ...j.filter((r) => r.index !== 0)); }],
    ["display case differs", (_j, r) => { r.applied[0].action.to = "SORTED/report.txt"; }],
    ["display token differs", (_j, r) => { r.applied[0].action.from = "inbox/report.txt"; }],
    ["discard stored differs", (_j, r) => { r.applied[1].stored = "0"; }],
    ["done contradicts result despite matching start", (j) => { j.find((r) => r.type === "file_moved")!.sha256 = hash("other"); }],
    ["conflicting done hidden by later done", (j) => { const i = j.findIndex((r) => r.type === "file_moved"); const duplicate = structuredClone(j[i]!); duplicate.sha256 = hash("other"); j.splice(i, 0, duplicate); }],
    ["failed start is not evidence", (j) => { startsOnly(j, {}); j.push({ ...j[0], type: "plan_item_failed", index: 0 }); }],
  ];
  for (const [name, edit] of contradictions) {
    test(`IR18-2: ${name} rejects before any otherwise recoverable item (${dryRun})`, async () => {
      const f = await fixture({ edit });
      assert.equal(await inspectRun(f.workspace, APPLY), "checked", "valid result shape reaches binding gate");
      const before = await tree(f.workspace);
      await assert.rejects(revertRun({ workspaceRoot: f.workspace, runId: APPLY, dryRun }),
        (error: unknown) => error instanceof RevertRunError && error.code === "invalid_run_record");
      assert.deepEqual(await tree(f.workspace), before);
      assert.equal(await exists(path.join(f.dir, "revert.json")), false);
    });
  }

  for (const plan of ["broken", "missing"] as const) {
    test(`IR18-2: existing ${plan} plan error remains (${dryRun})`, async () => {
      const f = await fixture({ plan });
      const before = await tree(f.workspace);
      await assert.rejects(revertRun({ workspaceRoot: f.workspace, runId: APPLY, dryRun }),
        (error: unknown) => error instanceof RevertRunError && error.code === (plan === "missing" ? "plan_run_missing" : "invalid_run_record"));
      assert.deepEqual(await tree(f.workspace), before);
    });
  }
}

test("IR18-2: malformed result remains damaged at the app boundary; store keeps its old fallback", async () => {
  const f = await fixture({ result: "broken" });
  const before = await tree(f.workspace);
  const out = await f.app.revert({ workspace: f.workspace, runId: APPLY });
  assert.ok(!out.ok);
  assert.equal(out.error.code, "invalid_run_record");
  assert.deepEqual(await tree(f.workspace), before);
});
