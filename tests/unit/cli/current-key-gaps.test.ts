/**
 * Review plan-json-key-review-codex4-01 (M1, L1–L3), PM (current-key-gaps): the CLI's JSON lines and
 * stderr lines hide the key values set now as `report`, `runs` and `changes` already do (DR-47, R-49,
 * R-103 M-1), for `run` (EngineResult and its progress and end summary lines), `plan --json` (the
 * paths of both plan kinds, and the app's plan() for a run plan), `apply` and `revert` (their JSON
 * lines) and `review --json` (its checklist). The value is another provider's key of 17 characters
 * with no key shape: in a scripted run it is not a registered secret (below
 * MIN_OTHER_PROVIDER_KEY_LENGTH), so only hiding the current key keeps it out. Outputs without a key
 * stay byte for byte as they were. The built CLI as a process, with an environment made here; made
 * values only, nothing is sent.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, test } from "node:test";

import { createCodarynApp } from "../../../src/app/index.js";
import { maskedParts } from "../../../src/contracts/index.js";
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

describe("M1: run hides the current key in its JSON line and on stderr", () => {
  test("finalMessage, changes[].path and the progress and end summary lines", async () => {
    const base = await workspace({}, WRITE_AND_TELL);
    const run = cli(base, ["run", "--task", "task.json"], KEY);
    const finalMessage = run.json["finalMessage"] as { text?: unknown } | undefined;
    const changes = run.json["changes"] as { path?: unknown }[] | undefined;
    assert.deepEqual(
      { stdout: run.stdout.includes(KEY), stderr: run.stderr.includes(KEY), final: finalMessage?.text, path: changes?.[0]?.path },
      { stdout: false, stderr: false, final: "Wrote [key].", path: "[key].md" },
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

describe("L1: plan --json hides the current key in the paths of both plan kinds", () => {
  test("a plan of moves: actions[].to; the line without the key is the same bytes with or without another key", async () => {
    const base = await workspace(ORGANIZE, MOVE_PLAN, { "a.txt": "alpha\n" });
    const planned = cli(base, ["run", "--task", "task.json"], null);
    const runId = String(planned.json["runId"]);
    const shown = cli(base, ["plan", "--task", "task.json", "--run", runId, "--json"], KEY);
    const actions = shown.json["actions"] as { to?: unknown }[] | undefined;
    assert.deepEqual({ stdout: shown.stdout.includes(KEY), to: actions?.[0]?.to }, { stdout: false, to: "sorted/[key].txt" });
    assert.equal(cli(base, ["plan", "--task", "task.json", "--run", runId, "--json"], OTHER).stdout, cli(base, ["plan", "--task", "task.json", "--run", runId, "--json"], null).stdout);
  });

  test("a run plan: files[].path in the CLI's JSON line and the app's plan()", async () => {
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
    assert.deepEqual({ cli: json.files[0]?.path, app: appFiles[0]?.path }, { cli: "notes/[key].md", app: "notes/[key].md" });
  });
});

describe("L2: apply and revert hide the current key in their JSON lines", () => {
  test("apply: applied[].action paths", async () => {
    const base = await workspace(ORGANIZE, MOVE_PLAN, { "a.txt": "alpha\n" });
    const planned = cli(base, ["run", "--task", "task.json"], null);
    const plan = planned.json["plan"] as { digest: string };
    const applied = cli(base, ["apply", "--task", "task.json", "--run", String(planned.json["runId"]), "--digest", plan.digest.slice(0, 12)], KEY);
    const first = (applied.json["applied"] as { action: { to?: unknown } }[] | undefined)?.[0];
    assert.deepEqual({ stdout: applied.stdout.includes(KEY), to: first?.action.to }, { stdout: false, to: "sorted/[key].txt" });
  });

  test("revert: the reverted paths", async () => {
    const base = await workspace({}, WRITE_AND_TELL);
    cli(base, ["run", "--task", "task.json"], null);
    const reverted = cli(base, ["revert", "--workspace", "work", "--run", "latest"], KEY);
    const first = (reverted.json["reverted"] as { path?: unknown }[] | undefined)?.[0];
    assert.deepEqual({ stdout: reverted.stdout.includes(KEY), path: first?.path }, { stdout: false, path: "[key].md" });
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
