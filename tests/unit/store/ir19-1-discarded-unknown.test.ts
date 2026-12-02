/** IR19-D1: unreadable discarded contents cannot erase the records needed to restore them. Synthetic files only. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { CLEANUP_ITEM_FATES, RUN_EXIT_CODES } from "../../../src/contracts/index.js";
import type { ContentHash, MaskedText } from "../../../src/contracts/index.js";
import { applyCleanupWith, planCleanupWith } from "../../../src/store/cleanup.js";
import type { CleanupOperations } from "../../../src/store/cleanup.js";
import { createApplyJournal, createJournal, createPlanRecorder, inspectRun, journalRelativePath, markPlanApplied, planCleanup, prepareDiscardedRoot } from "../../../src/store/index.js";

const PLAN = "20260101T030000Z-0000000c";
const APPLY = "20260101T040000Z-0000000d";
const NOW = "2026-03-01T00:00:00.000Z";
const BYTES = "synthetic discarded draft\n";
const HASH = createHash("sha256").update(BYTES).digest("hex") as ContentHash;
const TASK = "ir19-1";
const selection = { runs: { runIds: [APPLY, PLAN] } };
const roots: string[] = [];
after(async () => { for (const root of roots) await rm(root, { recursive: true, force: true }); });
const denied = () => Object.assign(new Error("synthetic denied inspection"), { code: "EACCES" });
type Status = "cancelled" | "failed";
type Failure = "directory" | "child" | "nested-directory" | "nested-child";

async function fixture(status: Status, nested = false) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "codaryn-ir19-1-")));
  roots.push(root);
  const action = { kind: "discard" as const, path: "inbox/draft.txt" as MaskedText, sha256: HASH };
  const digest = await createPlanRecorder({ workspaceRoot: root, runId: PLAN }).savePlan([action]);
  const usage = { modelTurns: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, durationMs: 1 };
  const planJournal = createJournal({ workspaceRoot: root, runId: PLAN, clock: { now: () => Date.UTC(2026, 0, 1, 3) } });
  await planJournal.append({ type: "run_started", schemaVersion: 1, taskId: TASK, workflow: "organize" as MaskedText, provider: "scripted", limits: { maxModelTurns: 2, maxToolCalls: 4, maxTotalTokens: null, maxDurationMs: 60_000 } });
  await planJournal.append({ type: "run_finished", status: "needs-input", reason: "plan_pending", usage });
  await planJournal.close();
  const records = join(root, ".codaryn/runs");
  await writeFile(join(records, PLAN, "result.json"), JSON.stringify({ schemaVersion: 1, kind: "run", runId: PLAN, taskId: TASK, provider: "scripted", status: "needs-input", reason: "plan_pending", exitCode: 3, changes: [], plan: { digest, actions: 1 }, usage, verifiers: [], journalPath: journalRelativePath(PLAN), notices: [] }));
  await markPlanApplied({ workspaceRoot: root, planRunId: PLAN, applyRunId: APPLY, at: "2026-01-01T04:00:00.000Z" });
  const journal = createApplyJournal({ workspaceRoot: root, runId: APPLY, clock: { now: () => Date.UTC(2026, 0, 1, 4) } });
  const reason = status === "cancelled" ? "cancelled" : "apply_incomplete";
  await journal.append({ type: "apply_started", schemaVersion: 1, taskId: TASK, planRunId: PLAN, digest, approval: "cli-flag", actions: 1, maxDurationMs: 60_000 });
  await journal.append({ type: "plan_item_started", index: 0, action });
  await journal.append({ type: "file_discarded", index: 0, path: action.path, stored: "0", sha256: HASH });
  await journal.append({ type: "run_finished", status, reason, usage });
  await journal.close();
  await writeFile(join(records, APPLY, "result.json"), JSON.stringify({ schemaVersion: 1, kind: "apply", runId: APPLY, taskId: TASK, planRunId: PLAN, digest, status, reason, exitCode: RUN_EXIT_CODES[status], applied: [{ index: 0, action, stored: "0" }], usage, verifiers: [], journalPath: journalRelativePath(APPLY), notices: [] }));
  const discarded = await prepareDiscardedRoot(root, APPLY);
  const folder = nested ? join(discarded, "nested") : discarded;
  await mkdir(folder, { recursive: true });
  const file = join(folder, "0");
  await writeFile(file, BYTES);
  assert.equal(await inspectRun(root, PLAN), "checked");
  assert.equal(await inspectRun(root, APPLY), "checked");
  return { root, records, discarded, folder, file };
}

function failures(f: Awaited<ReturnType<typeof fixture>>, failure: Failure) {
  let hits = 0;
  const operations: CleanupOperations = {
    readDirectory: async (dir) => {
      if (failure.endsWith("directory") && dir === f.folder) { hits++; throw denied(); }
      return readdir(dir);
    },
    statEntry: async (file) => {
      if (failure.endsWith("child") && file === f.file) { hits++; throw denied(); }
      return lstat(file, { bigint: true });
    },
  };
  return { operations, hits: () => hits };
}

async function recordBytes(records: string): Promise<unknown> {
  return Promise.all((await readdir(records)).sort().map(async (id) => [id, await Promise.all(
    (await readdir(join(records, id))).sort().map(async (name) => [name, (await readFile(join(records, id, name))).toString("hex")]),
  )]));
}
const request = (root: string) => ({ workspaceRoot: root, selection, now: NOW });
const confirmation = (digest: ContentHash) => ({ digest, includeNotReverted: true, discarded: false });

for (const status of ["cancelled", "failed"] as const) {
  for (const failure of ["directory", "child", "nested-directory", "nested-child"] as const) {
    test(`IR19-1: ${status}, EACCES at ${failure} keeps apply, plan and discarded bytes`, async () => {
      const f = await fixture(status, failure.startsWith("nested"));
      const injected = failures(f, failure);
      const before = await recordBytes(f.records);
      const shown = await planCleanupWith(request(f.root), injected.operations);
      assert.equal(shown.items.length, 2);
      const out = await applyCleanupWith({ ...request(f.root), confirmation: confirmation(shown.digest) }, injected.operations);
      assert.ok(out.ok);
      assert.deepEqual(out.removed, []);
      assert.deepEqual(out.kept, [{ target: "run", runId: APPLY, reason: "discarded_left" }, { target: "run", runId: PLAN, reason: "used_by_kept_apply" }]);
      assert.equal(out.totals.runs.count, 0);
      assert.ok(injected.hits() > 0, "the OS boundary actually failed");
      assert.deepEqual(await recordBytes(f.records), before);
      assert.equal(await readFile(f.file, "utf8"), BYTES);
      assert.deepEqual(shown.items.map((item) => item.warnings), [["not_reverted", "discarded_left"], []]);
      assert.deepEqual(shown[CLEANUP_ITEM_FATES], shown.items.map((item) => {
        const kept = out.kept.find((entry) => entry.target === "run" && item.target === "run" && entry.runId === item.runId);
        assert.ok(kept);
        return { keptFor: kept.reason };
      }), "preview predicts the same kept reason as applying the same digest and I/O observations");
    });
  }

  for (const empty of [false, true]) {
    test(`IR19-1: ${status}, readable ${empty ? "empty" : "nonempty"} folder preserves existing behavior`, async () => {
      const f = await fixture(status);
      if (empty) await rm(f.file);
      const shown = await planCleanup(request(f.root));
      assert.deepEqual(shown.items.map((item) => item.warnings), [empty ? ["not_reverted"] : ["not_reverted", "discarded_left"], []]);
      assert.deepEqual(shown[CLEANUP_ITEM_FATES], empty
        ? [{ removedWith: ["include_not_reverted"] }, { removedWith: ["include_not_reverted"] }]
        : [{ keptFor: "discarded_left" }, { keptFor: "used_by_kept_apply" }]);
      const out = await applyCleanupWith({ ...request(f.root), confirmation: confirmation(shown.digest) });
      assert.ok(out.ok);
      if (empty) {
        assert.deepEqual(out.kept, []);
        assert.deepEqual(out.removed.map((item) => item.target === "run" ? item.runId : null).sort(), [PLAN, APPLY]);
        assert.deepEqual(await readdir(f.records), []);
        assert.deepEqual(await readdir(f.discarded), []);
      } else {
        assert.deepEqual(out.removed, []);
        assert.deepEqual(out.kept.map((item) => item.reason), ["discarded_left", "used_by_kept_apply"]);
        assert.equal(await readFile(f.file, "utf8"), BYTES);
      }
    });
  }

  test(`IR19-1: ${status}, selecting and confirming discarded files still removes folder and both records`, async () => {
    const f = await fixture(status);
    const req = { ...request(f.root), selection: { ...selection, discarded: { runIds: [APPLY] } } };
    const shown = await planCleanup(req);
    assert.deepEqual(shown[CLEANUP_ITEM_FATES], [
      { removedWith: ["include_not_reverted", "delete_discarded"] },
      { removedWith: ["include_not_reverted", "delete_discarded"] },
      { removedWith: ["delete_discarded"] },
    ]);
    const out = await applyCleanupWith({ ...req, confirmation: { ...confirmation(shown.digest), discarded: true } });
    assert.ok(out.ok);
    assert.deepEqual(out.kept, []);
    assert.equal(out.removed.length, 3);
    assert.deepEqual(await readdir(f.records), []);
    await assert.rejects(lstat(f.discarded), { code: "ENOENT" });
  });

  for (const failure of ["directory", "child"] as const) {
    test(`IR19-1: ${status}, ${failure} fails only at preview: existing digest guard refuses changed plan`, async () => {
      const f = await fixture(status);
      const injected = failures(f, failure);
      const before = await recordBytes(f.records);
      // Select the discarded tree too: its size/fingerprint participates in the confirmed digest.
      const req = { ...request(f.root), selection: { ...selection, discarded: { runIds: [APPLY] } } };
      const shown = await planCleanupWith(req, injected.operations);
      const current = await planCleanup(req);
      assert.ok(injected.hits() > 0);
      assert.notEqual(shown.digest, current.digest);
      const out = await applyCleanupWith({ ...req, confirmation: confirmation(shown.digest) });
      assert.deepEqual(out, { ok: false, code: "plan_changed" });
      assert.deepEqual(await recordBytes(f.records), before);
      assert.equal(await readFile(f.file, "utf8"), BYTES);
    });
  }
}
