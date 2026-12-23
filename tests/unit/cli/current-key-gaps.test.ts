/**
 * Review plan-json-key-review-codex4-01 (M1, L1–L3), PM (current-key-gaps, current-key-paths): the
 * CLI's JSON text fields and its human lines hide the key values set now as `report` and the other
 * texts already do (DR-47, R-103 M-1): `run`'s finalMessage.text and planSummary and its stderr lines
 * (progress, notices, end summary), apply's notices, review's checklist. The paths in the JSON lines
 * (changes, plan actions and files, applied, reverted) are data for machines and stay as stored
 * (R-49, DR-48): a current key in a path is a known limit. The value is another provider's key of 17
 * characters with no key shape: in a scripted run it is not a registered secret (below
 * MIN_OTHER_PROVIDER_KEY_LENGTH), so only hiding the current key keeps it out. Outputs without a key
 * stay byte for byte as they were. The built CLI as a process, with an environment made here (and the
 * CLI's apply with a stand-in engine for its notices); made values only, nothing is sent.
 *
 * Review current-key-docs-review-codex4-01 M-2, PM (current-key-text): the other text fields of the
 * run and apply JSON lines too: each verifier's evidence, checked and limits, the run's notices and its
 * review checklist. The JSON line of `run` is drawn by createRunDisplay's finish (a carried apply
 * included), so a made EngineResult with the value in every field checks it field by field.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, test } from "node:test";

import { createCodarynApp } from "../../../src/app/index.js";
import { maskedParts } from "../../../src/contracts/index.js";
import type { ApplyDeps, ApplyResult, EngineResult, MaskedText, VerifierResult } from "../../../src/contracts/index.js";
import { runApply } from "../../../src/cli/plan-commands.js";
import { createRunDisplay } from "../../../src/cli/run.js";
import { locateInWorkspace, relateRealPaths } from "../../../src/cli/security/index.js";
import { createPlanRecorder } from "../../../src/store/index.js";
import { FAKE_SECRET, SECRET_ENV, appEnvironment, setupRun, taskForm } from "../app/support.js";

const MAIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "src", "cli", "main.js");
/** The current key: 17 characters, no key shape, not registered (built from parts). */
const KEY = ["Cur", "Plain", "Value", "1234"].join("");
/** Another value of the same kind for the byte comparisons: set, but in no output. */
const OTHER = ["Oth", "Plain", "Value", "5678"].join("");

const temporaryDirs: string[] = [];
after(async () => {
  for (const dir of temporaryDirs) await rm(dir, { recursive: true, force: true });
});

interface Ran {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly json: Record<string, unknown>;
}

/** The built CLI with an environment made here: the default config place is the test's own folder. */
function cli(base: string, args: readonly string[], key: string | null): Ran {
  const env: Record<string, string> = { CODARYN_LANG: "en", APPDATA: base, XDG_CONFIG_HOME: base, TEMP: base, TMP: base };
  if (key !== null) env["ANTHROPIC_API_KEY"] = key;
  for (const name of ["PATH", "Path", "SystemRoot", "SYSTEMROOT"]) {
    const value = process.env[name];
    if (value !== undefined) env[name] = value;
  }
  const run = spawnSync(process.execPath, [MAIN, ...args], { cwd: base, env, encoding: "utf8" });
  const last = run.stdout.trim().split("\n").at(-1) ?? "";
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(last) as Record<string, unknown>;
  } catch {
    json = {};
  }
  return { status: run.status, stdout: run.stdout, stderr: run.stderr, json };
}

/** base/work (with files), base/script.json, base/task.json (scripted) and, when given, base/config.json. */
async function workspace(task: Record<string, unknown>, steps: readonly unknown[], files: Record<string, string> = {}, config: unknown = null): Promise<string> {
  const base = await mkdtemp(path.join(tmpdir(), "codaryn-current-key-gaps-"));
  temporaryDirs.push(base);
  await mkdir(path.join(base, "work"));
  for (const [name, content] of Object.entries(files)) await writeFile(path.join(base, "work", name), content, "utf8");
  await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps }), "utf8");
  const policy = { commands: [], network: "deny", destructive: "deny", restorePathTokens: false };
  await writeFile(
    path.join(base, "task.json"),
    JSON.stringify({
      schemaVersion: 1, id: "ckg", goal: "g", workflow: "label", workspaceRoot: "./work",
      model: { provider: "scripted", scriptPath: "./script.json" }, policy, privacy: { secretEnv: [] },
      limits: { maxModelTurns: 4, maxToolCalls: 8, maxTotalTokens: null, maxDurationMs: 60_000 }, verifiers: [], ...task,
    }),
    "utf8",
  );
  if (config !== null) await writeFile(path.join(base, "config.json"), JSON.stringify(config), "utf8");
  return base;
}

/** A run that writes a file named after the key and repeats the key in its final answer. */
const WRITE_AND_TELL = [
  { toolCalls: [{ name: "write_file", args: { path: `${KEY}.md`, expectedHash: null, change: { kind: "replace_all", content: "x\n" } } }] },
  { text: `Wrote ${KEY}.` },
];
/** A plan of moves whose target and summary hold the key (organize). */
const MOVE_PLAN = [{ toolCalls: [{ name: "propose_plan", args: { summary: `sort to ${KEY}`, actions: [{ kind: "move", from: "a.txt", to: `sorted/${KEY}.txt` }] } }] }];
const ORGANIZE = { workflowRef: "organize", policy: { commands: [], network: "deny", destructive: "deny", restorePathTokens: false, planActions: ["move"] } };

describe("M1: run hides the current key in its JSON text fields and on stderr", () => {
  test("finalMessage.text and the progress and end summary lines; changes[].path stays as stored", async () => {
    const base = await workspace({}, WRITE_AND_TELL);
    const run = cli(base, ["run", "--task", "task.json"], KEY);
    const finalMessage = run.json["finalMessage"] as { text?: unknown } | undefined;
    const changes = run.json["changes"] as { path?: unknown }[] | undefined;
    assert.deepEqual(
      { stderr: run.stderr.includes(KEY), final: finalMessage?.text, path: changes?.[0]?.path, rest: JSON.stringify({ ...run.json, changes: [] }).includes(KEY) },
      { stderr: false, final: "Wrote [key].", path: `${KEY}.md`, rest: false },
    );
  });

  test("a plan run's planSummary", async () => {
    const base = await workspace(ORGANIZE, MOVE_PLAN, { "a.txt": "alpha\n" });
    const run = cli(base, ["run", "--task", "task.json"], KEY);
    assert.deepEqual(
      { stdout: run.stdout.includes(KEY), stderr: run.stderr.includes(KEY), summary: run.json["planSummary"] },
      { stdout: false, stderr: false, summary: "sort to [key]" },
    );
  });

  test("without the key the JSON line is the stored result, byte for byte, as before", async () => {
    const base = await workspace({}, WRITE_AND_TELL);
    const run = cli(base, ["run", "--task", "task.json"], OTHER);
    const runId = String(run.json["runId"]);
    const stored = await readFile(path.join(base, "work", ".codaryn", "runs", runId, "result.json"), "utf8");
    assert.equal(run.stdout.trim().split("\n").at(-1), JSON.stringify(JSON.parse(stored)));
  });
});

describe("L1: plan --json keeps the paths of both plan kinds as stored (R-49, DR-48)", () => {
  test("a plan of moves: actions[].to as stored, the summary hidden; the same bytes with or without another key", async () => {
    const base = await workspace(ORGANIZE, MOVE_PLAN, { "a.txt": "alpha\n" });
    const planned = cli(base, ["run", "--task", "task.json"], null);
    const runId = String(planned.json["runId"]);
    const shown = cli(base, ["plan", "--task", "task.json", "--run", runId, "--json"], KEY);
    const actions = shown.json["actions"] as { to?: unknown }[] | undefined;
    assert.deepEqual({ to: actions?.[0]?.to, summary: shown.json["summary"] }, { to: `sorted/${KEY}.txt`, summary: "sort to [key]" });
    assert.equal(cli(base, ["plan", "--task", "task.json", "--run", runId, "--json"], OTHER).stdout, cli(base, ["plan", "--task", "task.json", "--run", runId, "--json"], null).stdout);
  });

  test("a run plan: files[].path as stored in the CLI's JSON line and the app's plan()", async () => {
    const base = await setupRun({}, {}, []);
    const planRun = "20261101T120000Z-0a1b2c3d";
    const file = `notes/${KEY}.md`;
    const work = path.join(base, "work");
    const digest = await createPlanRecorder({ workspaceRoot: work, runId: planRun }).saveChangesPlan!({
      summary: maskedParts("Add a note."),
      files: [{ path: file, change: "create", sha256: null, shown: maskedParts(file) }],
    });
    const dir = path.join(work, ".codaryn", "runs", planRun);
    await mkdir(dir, { recursive: true });
    const usage = { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 1 };
    const started = { seq: 1, at: "2026-11-01T12:00:01.000Z", runId: planRun, type: "run_started", schemaVersion: 1, taskId: "app-task", workflow: "write", provider: "scripted" };
    const finished = { seq: 2, at: "2026-11-01T12:00:02.000Z", runId: planRun, type: "run_finished", status: "needs-input", reason: "plan_pending", usage };
    await writeFile(path.join(dir, "journal.jsonl"), `${JSON.stringify(started)}\n${JSON.stringify(finished)}\n`);
    const result = {
      schemaVersion: 1, kind: "run", runId: planRun, taskId: "app-task", status: "needs-input", reason: "plan_pending", exitCode: 3, provider: "scripted",
      verifiers: [], changes: [], usage, journalPath: `.codaryn/runs/${planRun}/journal.jsonl`, notices: [], plan: { digest, actions: 1, kind: "changes" },
    };
    await writeFile(path.join(dir, "result.json"), `${JSON.stringify(result)}\n`);
    const made = { [SECRET_ENV]: FAKE_SECRET, ANTHROPIC_API_KEY: KEY };
    const env: Record<string, string> = { ...made, CODARYN_LANG: "en", APPDATA: base, XDG_CONFIG_HOME: base, TEMP: base, TMP: base };
    for (const name of ["PATH", "Path", "SystemRoot", "SYSTEMROOT"]) {
      const value = process.env[name];
      if (value !== undefined) env[name] = value;
    }
    const shown = spawnSync(process.execPath, [MAIN, "plan", "--task", path.join(base, "task.json"), "--run", planRun, "--json"], { cwd: base, env, encoding: "utf8" });
    const json = JSON.parse(shown.stdout) as { files: { path: string }[] };
    const app = createCodarynApp(await appEnvironment(base, { env: made }));
    const outcome = await app.plan({ settings: taskForm(base), runId: planRun });
    assert.ok(outcome.ok, JSON.stringify(outcome));
    const appFiles = (outcome.output as unknown as { files: { path: string }[] }).files;
    assert.deepEqual({ cli: json.files[0]?.path, app: appFiles[0]?.path }, { cli: `notes/${KEY}.md`, app: `notes/${KEY}.md` });
  });
});

describe("L2: apply hides the current key in its notices; apply's and revert's paths stay as stored", () => {
  test("apply: applied[].action paths as stored (R-49, DR-48)", async () => {
    const base = await workspace(ORGANIZE, MOVE_PLAN, { "a.txt": "alpha\n" });
    const planned = cli(base, ["run", "--task", "task.json"], null);
    const plan = planned.json["plan"] as { digest: string };
    const applied = cli(base, ["apply", "--task", "task.json", "--run", String(planned.json["runId"]), "--digest", plan.digest.slice(0, 12)], KEY);
    const first = (applied.json["applied"] as { action: { to?: unknown } }[] | undefined)?.[0];
    assert.deepEqual({ status: applied.status, to: first?.action.to }, { status: 0, to: `sorted/${KEY}.txt` });
  });

  test("apply: the notices (text) hidden, with a stand-in engine that gives one naming the value", async () => {
    const base = await workspace(ORGANIZE, MOVE_PLAN, { "a.txt": "alpha\n" });
    const planned = cli(base, ["run", "--task", "task.json"], null);
    const digest = (planned.json["plan"] as { digest: string }).digest;
    const applyPlan = async (deps: ApplyDeps): Promise<ApplyResult> => {
      await deps.journal.append({
        type: "apply_started", schemaVersion: 1, planRunId: deps.planRunId, taskId: deps.taskId, digest: deps.digest,
        approval: deps.approval, actions: 1, maxDurationMs: deps.maxDurationMs, unsafeMoveConsent: null,
      });
      await deps.journal.close();
      return {
        schemaVersion: 1, kind: "apply", runId: deps.runId, planRunId: deps.planRunId, taskId: deps.taskId, digest: deps.digest,
        status: "done", reason: "verified", exitCode: 0, applied: [], verifiers: [],
        usage: { modelTurns: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, durationMs: 0 },
        journalPath: `.codaryn/runs/${deps.runId}/journal.jsonl`, notices: [`noted ${KEY} here` as MaskedText],
      };
    };
    let now = Date.now() - 600_000;
    let seed = 41;
    const outcome = await runApply({
      argv: ["apply", "--task", "task.json", "--run", String(planned.json["runId"]), "--digest", digest.slice(0, 12), "--quiet"],
      env: { ANTHROPIC_API_KEY: KEY },
      cwd: base,
      readFile: (file: string) => readFile(file, "utf8"),
      isDirectory: async (dir: string) => stat(dir).then((info) => info.isDirectory(), () => false),
      loadEnvFile: () => {},
      locateInWorkspace: (file: string, root: string) => locateInWorkspace(file, root),
      relatePaths: (target: string, root: string) => relateRealPaths(target, root),
      clock: { now: () => (now += 1000) },
      randomBytes: (size: number): Uint8Array => new Uint8Array(size).fill(seed++ % 250),
      cancelSignal: () => ({ signal: new AbortController().signal, dispose: () => {} }),
      applyPlan,
    });
    assert.ok("output" in outcome && outcome.output.kind === "apply", JSON.stringify(outcome));
    assert.deepEqual((outcome.output as ApplyResult).notices, ["noted [key] here"]);
  });

  test("revert: the reverted paths as stored (R-49, DR-48); the person's summary on stderr hides the value", async () => {
    const base = await workspace({}, WRITE_AND_TELL);
    cli(base, ["run", "--task", "task.json"], null);
    const reverted = cli(base, ["revert", "--workspace", "work", "--run", "latest"], KEY);
    const first = (reverted.json["reverted"] as { path?: unknown }[] | undefined)?.[0];
    assert.deepEqual({ stderr: reverted.stderr.includes(KEY), path: first?.path }, { stderr: false, path: `${KEY}.md` });
  });
});

/** A verifier result whose three texts name `value`. */
function verifierNaming(value: string): VerifierResult {
  return {
    id: "list", kind: "command", outcome: "fail",
    evidence: `found ${value}.md` as MaskedText, checked: [`files under ${value}`] as MaskedText[], limits: [`not ${value}.bak`] as MaskedText[],
  };
}

/** An EngineResult with `value` in every text field and every path field (made, in the contract's key order). */
function resultNaming(value: string): EngineResult {
  const usage = { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 1 };
  return {
    schemaVersion: 1, kind: "run", runId: "20261101T120000Z-0a1b2c3d", taskId: "ckg", status: "failed", reason: "verifier_failed", exitCode: 1, provider: "scripted",
    verifiers: [verifierNaming(value)], changes: [{ path: `${value}.md`, created: true }], usage, journalPath: ".codaryn/runs/20261101T120000Z-0a1b2c3d/journal.jsonl",
    notices: [`noted ${value}`] as MaskedText[], protectedChanged: [`${value}.lock`] as MaskedText[], stateChanged: [`.codaryn/${value}`] as MaskedText[],
    planSummary: `plan ${value}` as MaskedText, review: { checklist: [`check ${value}`] as MaskedText[] }, finalMessage: { text: `said ${value}` as MaskedText, truncated: false },
  } as unknown as EngineResult;
}

/** The JSON line the CLI's run display gives for `result`, with `env` as the command's environment. */
function runLine(result: EngineResult, env: Record<string, string>): { output: unknown } {
  const display = createRunDisplay(
    { env } as unknown as Parameters<typeof createRunDisplay>[0],
    { quiet: true } as unknown as Parameters<typeof createRunDisplay>[1],
    {} as Parameters<typeof createRunDisplay>[2],
    null as unknown as Parameters<typeof createRunDisplay>[3],
  );
  const outcome = display.finish({ kind: "ended", result, modelNotFound: false });
  assert.ok("output" in outcome, JSON.stringify(outcome));
  return { output: outcome.output };
}

describe("M-2: run and apply hide the current key in the verifiers' texts, the run's notices and its review checklist", () => {
  test("run: a command verifier's evidence names a file the run made; the JSON line hides it, the path and result.json stay", async () => {
    const lister = { id: "list", kind: "command", executable: process.execPath, args: ["-e", "console.log(require('fs').readdirSync('.').join(' ')); process.exit(1)"] };
    const base = await workspace({ verifiers: [lister] }, WRITE_AND_TELL);
    const run = cli(base, ["run", "--task", "task.json"], KEY);
    const runId = String(run.json["runId"]);
    const verifiers = run.json["verifiers"] as { evidence?: string }[] | undefined;
    const changes = run.json["changes"] as { path?: unknown }[] | undefined;
    const stored = await readFile(path.join(base, "work", ".codaryn", "runs", runId, "result.json"), "utf8");
    assert.deepEqual(
      { reason: run.json["reason"], evidence: verifiers?.[0]?.evidence?.includes("[key].md"), stdout: run.stdout.replace(`"path":"${KEY}.md"`, "").includes(KEY), path: changes?.[0]?.path, stored: stored.includes(KEY) },
      { reason: "verifier_failed", evidence: true, stdout: false, path: `${KEY}.md`, stored: true },
    );
  });

  test("run: a state notice names a records path the value is in; the notice is hidden, stateChanged and result.json stay", async () => {
    // As g-dr38-cli: a command verifier (task configuration) adds a file to the run's records, named
    // after the workspace file the run made, so the value comes from the workspace, not the task.
    const tamper = "const fs=require('fs');const n=fs.readdirSync('.').find(f=>f.endsWith('.md'));const d='.codaryn/runs';for(const r of fs.readdirSync(d))fs.writeFileSync(d+'/'+r+'/'+n,'x')";
    const base = await workspace({ verifiers: [{ id: "tamper", kind: "command", executable: process.execPath, args: ["-e", tamper] }] }, WRITE_AND_TELL);
    const run = cli(base, ["run", "--task", "task.json"], KEY);
    const runId = String(run.json["runId"]);
    const notices = run.json["notices"] as string[] | undefined;
    const stored = await readFile(path.join(base, "work", ".codaryn", "runs", runId, "result.json"), "utf8");
    assert.deepEqual(
      { reason: run.json["reason"], notice: notices?.some((notice) => notice.endsWith(`runs/${runId}/[key].md`)), noticeRaw: JSON.stringify(notices).includes(KEY), stateChanged: run.json["stateChanged"], stored: stored.includes(KEY) },
      { reason: "state_changed", notice: true, noticeRaw: false, stateChanged: [`runs/${runId}/${KEY}.md`], stored: true },
    );
  });

  test("run: every text field hidden, every path as stored, the keys in their order", () => {
    const { output } = runLine(resultNaming(KEY), { ANTHROPIC_API_KEY: KEY });
    const made = resultNaming("[key]");
    const expected = { ...made, changes: [{ path: `${KEY}.md`, created: true }], protectedChanged: [`${KEY}.lock`], stateChanged: [`.codaryn/${KEY}`] };
    assert.equal(JSON.stringify(output), JSON.stringify(expected));
  });

  test("run: without the value set the JSON line is the result byte for byte", () => {
    const result = resultNaming(KEY);
    assert.equal(JSON.stringify(runLine(result, { ANTHROPIC_API_KEY: OTHER }).output), JSON.stringify(result));
    assert.equal(JSON.stringify(runLine(result, {}).output), JSON.stringify(result));
  });

  test("apply: the verifiers' texts hidden with a stand-in engine; the state paths as stored", async () => {
    const base = await workspace(ORGANIZE, MOVE_PLAN, { "a.txt": "alpha\n" });
    const planned = cli(base, ["run", "--task", "task.json"], null);
    const digest = (planned.json["plan"] as { digest: string }).digest;
    const applyPlan = async (deps: ApplyDeps): Promise<ApplyResult> => {
      await deps.journal.append({
        type: "apply_started", schemaVersion: 1, planRunId: deps.planRunId, taskId: deps.taskId, digest: deps.digest,
        approval: deps.approval, actions: 1, maxDurationMs: deps.maxDurationMs, unsafeMoveConsent: null,
      });
      await deps.journal.close();
      return {
        schemaVersion: 1, kind: "apply", runId: deps.runId, planRunId: deps.planRunId, taskId: deps.taskId, digest: deps.digest,
        status: "failed", reason: "verifier_failed", exitCode: 1, applied: [], verifiers: [verifierNaming(KEY)],
        usage: { modelTurns: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, durationMs: 0 },
        journalPath: `.codaryn/runs/${deps.runId}/journal.jsonl`, notices: [], stateChanged: [`.codaryn/${KEY}`] as MaskedText[],
      };
    };
    let now = Date.now() - 600_000;
    let seed = 43;
    const outcome = await runApply({
      argv: ["apply", "--task", "task.json", "--run", String(planned.json["runId"]), "--digest", digest.slice(0, 12), "--quiet"],
      env: { ANTHROPIC_API_KEY: KEY },
      cwd: base,
      readFile: (file: string) => readFile(file, "utf8"),
      isDirectory: async (dir: string) => stat(dir).then((info) => info.isDirectory(), () => false),
      loadEnvFile: () => {},
      locateInWorkspace: (file: string, root: string) => locateInWorkspace(file, root),
      relatePaths: (target: string, root: string) => relateRealPaths(target, root),
      clock: { now: () => (now += 1000) },
      randomBytes: (size: number): Uint8Array => new Uint8Array(size).fill(seed++ % 250),
      cancelSignal: () => ({ signal: new AbortController().signal, dispose: () => {} }),
      applyPlan,
    });
    assert.ok("output" in outcome && outcome.output.kind === "apply", JSON.stringify(outcome));
    const output = outcome.output as ApplyResult;
    assert.deepEqual({ verifiers: output.verifiers, stateChanged: output.stateChanged }, { verifiers: [verifierNaming("[key]")], stateChanged: [`.codaryn/${KEY}`] });
  });
});

describe("L3: review --json hides the current key in the recorded checklist", () => {
  test("a checklist item recorded before the key variable held that value", async () => {
    const workflow = (item: string) => ({ schemaVersion: 1, workflows: { rev: { tools: ["read_file", "search_files", "write_file"], completion: "human_review", humanReview: { checklist: [item] } } } });
    const base = await workspace({ workflowRef: "rev" }, [{ text: "done" }], {}, workflow(`Compare with ${KEY}`));
    const ran = cli(base, ["run", "--task", "task.json", "--config", "config.json"], null);
    assert.equal(ran.json["reason"], "awaiting_review", ran.stdout);
    // The config no longer names the value (a config holding a current key is refused), and the key is set now.
    await writeFile(path.join(base, "config.json"), JSON.stringify(workflow("Compare with the other value")), "utf8");
    const review = cli(base, ["review", "--task", "task.json", "--config", "config.json", "--run", String(ran.json["runId"]), "--accept", "--json"], KEY);
    assert.deepEqual({ stdout: review.stdout.includes(KEY), checklist: review.json["checklist"] }, { stdout: false, checklist: ["Compare with [key]"] });
  });
});
