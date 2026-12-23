/**
 * Review R-49 R49-M1 and R-103 M-1 (PM, plan-json-key): a run plan's summary is hidden in every output
 * that carries it, and so in `codaryn plan --json` too, as a plan of mode apply's summary is: the
 * secrets registered now, the current key and key-shaped text, control characters. Investigation
 * app-plan-view-codex3-01 (S1): the shared plan view (showPlan's changesView, the CLI's path) gave the
 * current key through when it is neither key-shaped nor registered as a secret, while the app's own
 * view and the CLI's text hid it.
 * - The built CLI as a process, with an environment made here: a current key of 17 characters (not
 *   key-shaped; below MIN_OTHER_PROVIDER_KEY_LENGTH, so not registered as a secret), a key-shaped
 *   value and a control character in the stored summary. Its JSON line equals the app's plan() output.
 * - A plain summary: the JSON line and the app's output stay as they were, byte for byte.
 * Fake values only; nothing is sent.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { createCodarynApp } from "../../../src/app/index.js";
import { maskedParts } from "../../../src/contracts/index.js";
import { createPlanRecorder } from "../../../src/store/index.js";
import { FAKE_SECRET, SECRET_ENV, appEnvironment, setupRun, taskForm } from "../app/support.js";

const MAIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "src", "cli", "main.js");
const PLAN_RUN = "20261101T120000Z-0a1b2c3d";
/** Key shaped (sk-ant-…), fake; built from parts. */
const KEY_SHAPED = ["sk", "ant", "api03", "FAKE".repeat(20)].join("-");
/** The current key: 17 characters, not key shaped, not registered (MIN_OTHER_PROVIDER_KEY_LENGTH is 20). */
const CURRENT_KEY = ["Cur", "Plain", "Value", "1234"].join("");
const BEL = String.fromCharCode(7);

/** A run plan with `summary`, stored as the store writes it, with its plan run's records. */
async function storeRunPlan(base: string, summary: string): Promise<void> {
  const work = path.join(base, "work");
  const digest = await createPlanRecorder({ workspaceRoot: work, runId: PLAN_RUN }).saveChangesPlan!({
    summary: maskedParts(summary),
    files: [{ path: "docs/CHANGELOG.md", change: "create", sha256: null, shown: maskedParts("docs/CHANGELOG.md") }],
  });
  const dir = path.join(work, ".codaryn", "runs", PLAN_RUN);
  await mkdir(dir, { recursive: true });
  const usage = { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 1 };
  const started = { seq: 1, at: "2026-11-01T12:00:01.000Z", runId: PLAN_RUN, type: "run_started", schemaVersion: 1, taskId: "app-task", workflow: "write", provider: "scripted" };
  const finished = { seq: 2, at: "2026-11-01T12:00:02.000Z", runId: PLAN_RUN, type: "run_finished", status: "needs-input", reason: "plan_pending", usage };
  await writeFile(path.join(dir, "journal.jsonl"), `${JSON.stringify(started)}\n${JSON.stringify(finished)}\n`);
  const result = {
    schemaVersion: 1, kind: "run", runId: PLAN_RUN, taskId: "app-task", status: "needs-input", reason: "plan_pending", exitCode: 3, provider: "scripted",
    verifiers: [], changes: [], usage, journalPath: `.codaryn/runs/${PLAN_RUN}/journal.jsonl`, notices: [],
    plan: { digest, actions: 1, kind: "changes" },
  };
  await writeFile(path.join(dir, "result.json"), `${JSON.stringify(result)}\n`);
}

/** The made environment both sides get: the registered secret and, when given, the current key. */
function madeEnv(currentKey: string | null): Record<string, string> {
  return currentKey === null ? { [SECRET_ENV]: FAKE_SECRET } : { [SECRET_ENV]: FAKE_SECRET, ANTHROPIC_API_KEY: currentKey };
}

/** The built CLI's `plan --task … --run … --json`, with an environment made here (config place in the test's folder). */
function cliPlan(base: string, made: Record<string, string>): { status: number | null; json: Record<string, unknown>; stderr: string } {
  const env: Record<string, string> = { ...made, CODARYN_LANG: "en", APPDATA: base, XDG_CONFIG_HOME: base, TEMP: base, TMP: base };
  for (const name of ["PATH", "Path", "SystemRoot", "SYSTEMROOT"]) {
    const value = process.env[name];
    if (value !== undefined) env[name] = value;
  }
  const run = spawnSync(process.execPath, [MAIN, "plan", "--task", path.join(base, "task.json"), "--run", PLAN_RUN, "--json"], { cwd: base, env, encoding: "utf8" });
  return { status: run.status, json: JSON.parse(run.stdout) as Record<string, unknown>, stderr: run.stderr };
}

async function appPlan(base: string, made: Record<string, string>): Promise<unknown> {
  const app = createCodarynApp(await appEnvironment(base, { env: made }));
  const outcome = await app.plan({ settings: taskForm(base), runId: PLAN_RUN });
  assert.equal(outcome.ok, true, JSON.stringify(outcome));
  return (outcome as { output: unknown }).output;
}

test("R-103 M-1 in the CLI: plan --json hides the current key in a run plan's summary, as the app's plan() does", async () => {
  const base = await setupRun({}, {}, []);
  await storeRunPlan(base, `  Use ${KEY_SHAPED} and ${CURRENT_KEY} here${BEL} and go  `);
  const made = madeEnv(CURRENT_KEY);
  const cli = cliPlan(base, made);
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(cli.json["planKind"], "changes");
  assert.equal(cli.json["summary"], "Use [key] and [key] here? and go", "the current key, the key shape and the control character are hidden");
  assert.equal(JSON.stringify(cli.json).includes(CURRENT_KEY), false, "the JSON line holds no part of the current key");
  assert.equal(cli.stderr.includes(CURRENT_KEY), false, "nor does the text");
  assert.deepEqual(cli.json, await appPlan(base, made), "the CLI's JSON line is the app's plan() output");
});

test("a run plan's summary without a key: plan --json and plan() stay as they were", async () => {
  const base = await setupRun({}, {}, []);
  await storeRunPlan(base, "Add the changelog entry.");
  const made = madeEnv(CURRENT_KEY);
  const cli = cliPlan(base, made);
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(cli.json["summary"], "Add the changelog entry.");
  assert.deepEqual(cli.json, await appPlan(base, made));
  assert.deepEqual(Object.keys(cli.json), ["schemaVersion", "kind", "planKind", "runId", "status", "exitCode", "digest", "files", "summary", "appliedBy"]);
});
