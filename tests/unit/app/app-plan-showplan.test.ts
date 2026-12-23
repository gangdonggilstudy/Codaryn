/**
 * PM (a), AC-D16 (app-plan-showplan): the app's plan() shows a run plan through the shared showPlan
 * (src/app/plan-view.ts), as the CLI's `plan --json` does, instead of its own view (U-196's
 * runPlanView). The same stored run plan, the same task form and the same environment give the same
 * output object from both, the summary hidden in it as review R-103 M-1 asks (registered secrets,
 * then the current key and key shapes, then control characters, trimmed). A run that is not there
 * gives the same error code from both. Temporary folders, fake values only; no registered secret
 * appears in the plan, since its token differs between two gateways.
 */

import assert from "node:assert/strict";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { createCodarynApp } from "../../../src/app/index.js";
import type { AppEnvironment } from "../../../src/app/index.js";
import { runPlan } from "../../../src/cli/plan-commands.js";
import { locateInWorkspace, relateRealPaths } from "../../../src/cli/security/index.js";
import { maskedParts } from "../../../src/contracts/index.js";
import { createPlanRecorder } from "../../../src/store/index.js";
import { FAKE_SECRET, SECRET_ENV, appEnvironment, setupRun, taskForm } from "./support.js";

const PLAN_RUN = "20261101T120000Z-0a1b2c3d";
const MISSING_RUN = "20261101T120000Z-0f0e0d0c";
/** Key shaped (sk-ant-…), fake; built from parts. */
const KEY_SHAPED = ["sk", "ant", "api03", "FAKE".repeat(20)].join("-");
/** The current key: 17 characters, not key shaped and too short to be registered, so only the key hiding takes it out. */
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
  const started = { seq: 1, at: "2026-11-01T12:00:01.000Z", runId: PLAN_RUN, type: "run_started", schemaVersion: 1, taskId: "app-task", workflow: "write", provider: "scripted", limits: { maxModelTurns: 2, maxToolCalls: 2, maxTotalTokens: null, maxDurationMs: 1000 } };
  const finished = { seq: 2, at: "2026-11-01T12:00:02.000Z", runId: PLAN_RUN, type: "run_finished", status: "needs-input", reason: "plan_pending", usage: { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 1, repairAttempts: 0 } };
  await writeFile(path.join(dir, "journal.jsonl"), `${JSON.stringify(started)}\n${JSON.stringify(finished)}\n`);
  const result = {
    schemaVersion: 1, kind: "run", runId: PLAN_RUN, taskId: "app-task", status: "needs-input", reason: "plan_pending", exitCode: 3, provider: "scripted", verifiers: [], changes: [],
    usage: { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 1 }, journalPath: `.codaryn/runs/${PLAN_RUN}/journal.jsonl`, notices: [],
    plan: { digest, actions: 1, kind: "changes" },
  };
  await writeFile(path.join(dir, "result.json"), `${JSON.stringify(result)}\n`);
}

/** The CLI's `codaryn plan --task <task.json> --run <runId> --json`, with the app's environment. */
async function cliPlan(base: string, environment: AppEnvironment, runId: string) {
  return runPlan({
    argv: ["plan", "--task", path.join(base, "task.json"), "--run", runId, "--json"],
    env: { ...environment.env },
    cwd: base,
    readFile: (file: string) => readFile(file, "utf8"),
    isDirectory: async (dir: string) => (await stat(dir).catch(() => null))?.isDirectory() ?? false,
    loadEnvFile: () => {},
    locateInWorkspace: (file: string, root: string) => locateInWorkspace(file, root),
    relatePaths: (target: string, root: string) => relateRealPaths(target, root),
    installDir: environment.installDir,
    clock: environment.clock,
    randomBytes: environment.randomBytes,
  });
}

test("a run plan: the app's plan() gives the CLI's plan --json output, the summary hidden alike", async () => {
  const base = await setupRun({}, {}, []);
  await storeRunPlan(base, `  Use ${KEY_SHAPED} and ${CURRENT_KEY} here${BEL} and go  `);
  const environment = await appEnvironment(base, { env: { [SECRET_ENV]: FAKE_SECRET, ANTHROPIC_API_KEY: CURRENT_KEY } });
  const app = await createCodarynApp(environment).plan({ settings: taskForm(base), runId: PLAN_RUN });
  const cli = await cliPlan(base, environment, PLAN_RUN);
  assert.ok(app.ok, JSON.stringify(app));
  assert.ok("output" in cli, JSON.stringify(cli));
  assert.deepEqual(app.output, cli.output);
  const summary = (app.output as unknown as { summary: string }).summary;
  assert.equal(summary, "Use [key] and [key] here? and go", "R-103 M-1: hidden, cleaned, trimmed");
  assert.equal(JSON.stringify(app).includes(CURRENT_KEY), false, "not the current key");
});

test("a run that is not there: the same error code from the app's plan() and the CLI's plan", async () => {
  const base = await setupRun({}, {}, []);
  await storeRunPlan(base, "Write the changelog");
  const environment = await appEnvironment(base);
  const app = await createCodarynApp(environment).plan({ settings: taskForm(base), runId: MISSING_RUN });
  const cli = await cliPlan(base, environment, MISSING_RUN);
  assert.equal(app.ok, false, JSON.stringify(app));
  assert.ok("output" in cli && cli.output.kind === "error", JSON.stringify(cli));
  assert.equal(app.ok ? null : app.error.code, (cli.output as { code: string }).code);
});
