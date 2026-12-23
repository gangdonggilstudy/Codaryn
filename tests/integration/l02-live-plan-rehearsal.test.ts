/**
 * docs/acceptance/live-api-plan.md 3.2 (stage 2, the practice task's repair loop) rehearsed as
 * written, with the fake Anthropic server in place of the real API: the repository's `examples`
 * copied to a new practice folder outside it, a config file outside that folder made from
 * examples/config.example.json with only the model filled in, then `doctor`, `run --json` and
 * `report --run latest --json`, and the optional observations (the limit notes and `--cancel-file`).
 * The only difference from the plan is the address variable that points the CLI at the fake server;
 * every command runs behind the network guard. Mock API verification only, not the real API.
 */

import assert from "node:assert/strict";
import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { CODARYN_API_BASE_URL_ENV, JOURNAL_FILE_NAME, RESULT_FILE_NAME, RUNS_DIR_NAME, STATE_DIR_NAME } from "../../src/contracts/index.js";
import type { CliOutput, DoctorOutput, ReportOutput } from "../../src/contracts/index.js";
import { FAKE_MODEL_CONFIG } from "../fixtures/anthropic.js";
import { createSandbox } from "../fixtures/builders.js";
import type { Sandbox } from "../fixtures/builders.js";
import { replaceTextArgs } from "../fixtures/general-tasks.js";
import { FAKE_API_KEY } from "../fixtures/secrets.js";
import { REPO_ROOT, cliEnv, startCli } from "../support/cli.js";
import { HANG, MOCK_LABEL, messagesRequests, replyText, replyTools, runGuarded, startFakeAnthropic, toolUse } from "../support/fake-anthropic.js";
import type { FakeAnthropic, FakeReply } from "../support/fake-anthropic.js";

interface Practice {
  readonly sb: Sandbox;
  /** The copy of `examples` (the plan's `$practice`). */
  readonly folder: string;
  readonly task: string;
  /** The config file outside the practice folder. */
  readonly config: string;
  /** examples/workspaces/calc in the copy, the task's workspaceRoot. */
  readonly workspace: string;
}

/** `Copy-Item -Recurse <repo>\examples $practice` and the config file with only the model filled in. */
function practice(t: TestContext, edit: { readonly taskTurns?: number; readonly configTurns?: number } = {}): Practice {
  const sb = createSandbox(t);
  const folder = join(sb.base, "practice");
  cpSync(join(REPO_ROOT, "examples"), folder, { recursive: true });
  const task = join(folder, "code-task.json");
  if (edit.taskTurns !== undefined) {
    const json = JSON.parse(readFileSync(task, "utf8")) as { limits: Record<string, number> };
    json.limits["maxModelTurns"] = edit.taskTurns;
    writeFileSync(task, JSON.stringify(json, null, 2));
  }
  const config = JSON.parse(readFileSync(join(REPO_ROOT, "examples", "config.example.json"), "utf8")) as { model: string; limits: Record<string, number> };
  assert.equal(config.model, "<모델 ID>", "the example leaves the model to fill in");
  config.model = FAKE_MODEL_CONFIG;
  if (edit.configTurns !== undefined) config.limits["maxModelTurns"] = edit.configTurns;
  const configPath = join(sb.base, "practice-config.json");
  writeFileSync(configPath, JSON.stringify(config, null, 2));
  return { sb, folder, task, config: configPath, workspace: join(folder, "workspaces", "calc") };
}

/** The fake key and, as the only addition to the plan, the fake server's address. */
const env = (api: FakeAnthropic): NodeJS.ProcessEnv => cliEnv({ fakeApiKey: FAKE_API_KEY, extra: { [CODARYN_API_BASE_URL_ENV]: api.url } });

function oneJson<T = CliOutput>(stdout: string): T {
  const lines = stdout.split(/\r?\n/).filter((line) => line.trim() !== "");
  assert.equal(lines.length, 1, `one JSON line on stdout, got: ${stdout.slice(0, 300)}`);
  return JSON.parse(lines[0] ?? "") as T;
}

const readSum = (id: string): FakeReply => replyTools([toolUse(id, "read_file", { path: "sum.mjs" })]);
const WRONG = "let total = values[0] ?? 1;";
const RIGHT = "let total = values[0] ?? 0;";

test(`${MOCK_LABEL} LP-1 3.2 순서대로: 복사 → doctor → run --json(틀린 수정 → 재수정 1회 → 통과) → report --run latest --json`, { timeout: 90_000 }, async (t) => {
  const p = practice(t);
  const sumPath = join(p.workspace, "sum.mjs");
  const testPath = join(p.workspace, "sum.test.mjs");
  const sumBefore = readFileSync(sumPath, "utf8");
  const testBefore = readFileSync(testPath);
  const afterWrong = sumBefore.replace("let total = values[0];", WRONG);
  const api = await startFakeAnthropic(t, [
    readSum("toolu_r1"),
    replyTools([toolUse("toolu_w1", "write_file", replaceTextArgs("sum.mjs", sumBefore, "let total = values[0];", WRONG))]),
    replyText("고쳤다."),
    // The failed `tests` verifier goes back to the model (maxRepairAttempts 2): the second fix.
    replyTools([toolUse("toolu_w2", "write_file", replaceTextArgs("sum.mjs", afterWrong, WRONG, RIGHT))]),
    replyText("다시 고쳤다."),
  ]);

  // doctor, as the plan writes it (no --json): ok, no network, nothing changed.
  const doctor = await runGuarded(p.sb, ["doctor", "--task", p.task, "--config", p.config], env(api));
  assert.equal(doctor.exitCode, 0, doctor.stdout + doctor.stderr);
  assert.match(doctor.stdout, /doctor: ok \(exit code 0\)/);
  assert.equal(api.requests.length, 0, "doctor sends nothing");

  const run = await runGuarded(p.sb, ["run", "--task", p.task, "--config", p.config, "--json"], env(api));
  const output = oneJson(run.stdout);
  if (output.kind !== "run") assert.fail(`the CLI stopped before the run: ${output.code} (${output.message})`);
  assert.deepEqual([run.exitCode, output.status, output.reason, output.exitCode], [0, "done", "verified", 0]);
  assert.deepEqual(output.verifiers.map((verifier) => [verifier.id, verifier.outcome]), [["tests", "pass"], ["test-kept", "pass"]]);
  assert.equal(output.usage.repairAttempts, 1, "the repair path was taken once");
  assert.deepEqual(output.protectedChanged, [], "protectedPaths is set, so the integrity check runs and reports an empty list");
  assert.deepEqual(readFileSync(testPath), testBefore, "sum.test.mjs stays as written");
  assert.equal(readFileSync(sumPath, "utf8"), afterWrong.replace(WRONG, RIGHT));
  assert.notEqual(run.stderr.trim(), "", "stderr carries the end summary");
  assert.equal(messagesRequests(api).length, 5);
  const runDir = join(p.workspace, STATE_DIR_NAME, RUNS_DIR_NAME, output.runId);
  assert.ok(existsSync(join(runDir, RESULT_FILE_NAME)) && existsSync(join(runDir, JOURNAL_FILE_NAME)), "result.json and journal.jsonl are recorded");

  const report = await runGuarded(p.sb, ["report", "--workspace", p.workspace, "--run", "latest", "--json"], env(api));
  const shown = oneJson<ReportOutput>(report.stdout);
  assert.deepEqual([report.exitCode, shown.kind, shown.runId, shown.status, shown.exitCode], [0, "report", output.runId, "complete", 0]);
  assert.equal(shown.result?.usage.repairAttempts, 1);
  assert.equal(shown.journal.repairs, 1);
  assert.equal(messagesRequests(api).length, 5, "report sends nothing");
});

test(`${MOCK_LABEL} LP-2 한도 초과: 문서대로 task·설정을 함께 낮추든 task만 낮추든 budget-exhausted(종료 4, max_model_turns)`, { timeout: 90_000 }, async (t) => {
  for (const edit of [{ taskTurns: 2, configTurns: 2 }, { taskTurns: 2 }]) {
    const p = practice(t, edit);
    const api = await startFakeAnthropic(t, [readSum("toolu_r1"), readSum("toolu_r2"), readSum("toolu_r3")]);
    const run = await runGuarded(p.sb, ["run", "--task", p.task, "--config", p.config, "--json"], env(api));
    const output = oneJson(run.stdout);
    if (output.kind !== "run") assert.fail(`${JSON.stringify(edit)}: the CLI stopped before the run: ${output.code} (${output.message})`);
    assert.deepEqual([run.exitCode, output.status, output.reason], [4, "budget-exhausted", "max_model_turns"], JSON.stringify(edit));
    assert.equal(messagesRequests(api).length, 2, JSON.stringify(edit));
  }
});

test(`${MOCK_LABEL} LP-3 설정만 낮추면 API 전에 invalid_task(종료 2), doctor도 task_file 실패(종료 1)`, { timeout: 90_000 }, async (t) => {
  const p = practice(t, { configTurns: 2 });
  const api = await startFakeAnthropic(t, []);
  const run = await runGuarded(p.sb, ["run", "--task", p.task, "--config", p.config, "--json"], env(api));
  const output = oneJson(run.stdout);
  assert.deepEqual([run.exitCode, output.kind, output.kind === "error" ? output.code : null], [2, "error", "invalid_task"]);
  const doctor = await runGuarded(p.sb, ["doctor", "--task", p.task, "--config", p.config, "--json"], env(api));
  const checks = oneJson<DoctorOutput>(doctor.stdout);
  assert.deepEqual([doctor.exitCode, checks.status, checks.checks.find((check) => check.id === "task_file")?.status], [1, "fail", "fail"]);
  assert.equal(api.requests.length, 0, "nothing was sent");
});

async function until(condition: () => boolean, ms: number): Promise<void> {
  const end = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > end) assert.fail("the run did not get that far in time");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

test(`${MOCK_LABEL} LP-4 --cancel-file: 실행 중 작업 공간 밖에 만들면 cancelled(종료 5), 이미 쓴 변경은 남음; 작업 공간 안이면 시작 전 invalid_arguments(종료 2)`, { timeout: 90_000 }, async (t) => {
  const p = practice(t);
  const sumPath = join(p.workspace, "sum.mjs");
  const sumBefore = readFileSync(sumPath, "utf8");
  const api = await startFakeAnthropic(t, [
    readSum("toolu_r1"),
    replyTools([toolUse("toolu_w1", "write_file", replaceTextArgs("sum.mjs", sumBefore, "let total = values[0];", WRONG))]),
    HANG,
  ]);
  const log = join(p.sb.base, "net-guard.log");
  const started = startCli(["run", "--task", p.task, "--config", p.config, "--cancel-file", p.sb.cancelFile, "--json"], { cwd: p.sb.base, env: env(api), timeoutMs: 60_000, netGuardLog: log });
  await until(() => api.requests.length >= 3, 30_000);
  writeFileSync(p.sb.cancelFile, "");
  const run = await started.done;
  assert.equal(existsSync(log) ? readFileSync(log, "utf8").trim() : "", "", "no host other than the fake server");
  const output = oneJson(run.stdout);
  if (output.kind !== "run") assert.fail(`the CLI stopped before the run: ${output.code} (${output.message})`);
  assert.deepEqual([run.exitCode, output.status, output.reason], [5, "cancelled", "cancelled"]);
  assert.equal(readFileSync(sumPath, "utf8"), sumBefore.replace("let total = values[0];", WRONG), "the change already written stays");

  const inside = practice(t);
  const insideApi = await startFakeAnthropic(t, []);
  const refused = await runGuarded(inside.sb, ["run", "--task", inside.task, "--config", inside.config, "--cancel-file", join(inside.workspace, "cancel.flag"), "--json"], env(insideApi));
  const error = oneJson(refused.stdout);
  assert.deepEqual([refused.exitCode, error.kind, error.kind === "error" ? error.code : null], [2, "error", "invalid_arguments"]);
  assert.equal(insideApi.requests.length, 0);
});
