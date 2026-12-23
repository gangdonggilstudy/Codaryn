/**
 * App plan follow-ups (review app-plan-showplan-review-codex3-01 L2; PM: accepted, error path only):
 * N-27 judges one plan run the same in every app call. The app's plan() and apply (prepareFor,
 * plan-view.ts) refuse a plan run the run list judges damaged with `invalid_run_record`; checkApply's
 * run plan path did not look, so a damaged run plan passed the check. Here its journal's first record
 * is moved to another time than its run id names (the run list then judges it damaged).
 * - A damaged run plan: plan() and checkApply both refuse it with `invalid_run_record`.
 * - A run plan as the run left it: checkApply's output is as before, field for field (only the check's
 *   time is the clock's).
 * Temporary folders, scripted model, fake values only.
 */

import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, test } from "node:test";
import { createCodarynApp } from "../../../src/app/index.js";
import type { CodarynApp, TaskForm } from "../../../src/app/index.js";
import { WRITE_NOTES, appEnvironment, setupRun, taskForm, taskRequest } from "./support.js";

const REWRITE = { tools: ["read_file", "search_files", "write_file", "propose_changes"], plan: "run" };
const PROPOSE = { toolCalls: [{ name: "propose_changes", args: { summary: "add the notes", files: [{ path: "NOTES.md", change: "create" }] } }] };

interface Made {
  readonly base: string;
  readonly form: TaskForm;
  readonly app: CodarynApp;
  readonly planRunId: string;
  readonly digest: string;
}

/** A run plan made through the app (a config task type with plan "run"), as u218-run-plan-apply makes it. */
async function runPlanMade(): Promise<Made> {
  const base = await setupRun({}, { workflowRef: "rewrite" }, [PROPOSE, { text: "planned" }]);
  const config = path.join(base, "config.json");
  await writeFile(config, JSON.stringify({ schemaVersion: 1, workflows: { rewrite: REWRITE } }));
  const app = createCodarynApp(await appEnvironment(base));
  const started = await app.startRun(taskRequest(base, { configPath: config }));
  assert.ok(started.ok, JSON.stringify(started));
  const ended = await started.handle.done;
  assert.ok(ended.ok, JSON.stringify(ended));
  const plan = ended.result.plan as { digest: string; kind?: string } | undefined;
  assert.deepEqual([ended.result.reason, plan?.kind], ["plan_pending", "changes"], JSON.stringify(ended.result));
  await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps: [WRITE_NOTES, { text: "done" }] }));
  return { base, form: taskForm(base, { configPath: config }), app, planRunId: ended.result.runId, digest: (plan as { digest: string }).digest };
}

/** Moves the plan run's first journal record to a time its run id does not name: the run list judges it damaged. */
async function damage(made: Made): Promise<void> {
  const journal = path.join(made.base, "work", ".codaryn", "runs", made.planRunId, "journal.jsonl");
  const lines = (await readFile(journal, "utf8")).split("\n");
  const first = JSON.parse(lines[0] as string) as Record<string, unknown>;
  lines[0] = JSON.stringify({ ...first, at: "2000-01-01T00:00:00.000Z" });
  await writeFile(journal, lines.join("\n"));
}

const codeOf = (outcome: unknown): string => ((outcome as { error?: { code?: string } }).error?.code ?? "ok");

describe("checkApply judges a run plan's records as plan() and apply do (N-27)", () => {
  test("a damaged run plan: plan() and checkApply both refuse it with invalid_run_record", async () => {
    const made = await runPlanMade();
    await damage(made);
    assert.equal(codeOf(await made.app.plan({ settings: made.form, runId: made.planRunId })), "invalid_run_record", "plan() refuses it (prepareFor)");
    const checked = await made.app.checkApply({ settings: made.form, planRunId: made.planRunId, digest: made.digest });
    assert.equal(codeOf(checked), "invalid_run_record", JSON.stringify(checked));
  });

  test("a run plan as the run left it: checkApply's output is as before", async () => {
    const made = await runPlanMade();
    const checked = await made.app.checkApply({ settings: made.form, planRunId: made.planRunId, digest: made.digest });
    assert.ok(checked.ok, JSON.stringify(checked));
    const output = checked.output as unknown as Record<string, unknown>;
    assert.equal(typeof output["checkedAt"], "string");
    assert.deepEqual(JSON.stringify({ ...output, checkedAt: "<clock>" }), JSON.stringify({
      kind: "plan_check",
      planKind: "changes",
      planRunId: made.planRunId,
      digest: made.digest,
      checkedAt: "<clock>",
      problems: [],
      unsafeMoves: [],
      inventoryLimitReached: false,
      probesLeft: 0,
      probesRemoved: 0,
      lockLeft: false,
    }));
  });
});
