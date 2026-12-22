/**
 * R-36 L-2 (PM, plan A): an apply run tells what the task type's rules left out of the given
 * policy or verifiers (DR-41, DR-43 (a)) as a run does. Its `apply_started` record keeps the same
 * optional `policyNarrowings` as `run_started` (absent when nothing was left out, DR-48: fields
 * are only added), and the CLI's apply start line ends with the same existing texts
 * (`progress.workflow_policy.*`, joined by " · "). An apply that leaves nothing out records and
 * draws exactly as before; the ApplyResult and the exit code do not change.
 * The plan run and the apply are real (engine, store, tools, scripted model) with a task type of
 * the config's own (`plan: "apply"`) whose own verifier shares its id with the task's. Nothing is sent.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import type { ApplyJournalEvent, ApplyResult, EngineResult, VerifierConfig } from "../../../src/contracts/index.js";
import { assembleRun } from "../../../src/cli/assemble.js";
import { createHumanOutput } from "../../../src/cli/human/index.js";
import { runApply } from "../../../src/cli/plan-commands.js";
import { runCli } from "../../../src/cli/run.js";
import { locateInWorkspace, relateRealPaths } from "../../../src/cli/security/index.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";

const temporaryDirs: string[] = [];
after(async () => {
  for (const dir of temporaryDirs) await rm(dir, { recursive: true, force: true });
});
/** Real time (DR-19 judges future times damaged), moving one second per call. */
let now = Date.now() - 600_000;
const clock = { now: () => (now += 1000) };
let seed = 37;
const randomBytes = (size: number): Uint8Array => new Uint8Array(size).fill(seed++ % 250);

const catalog = createMessageCatalog("en");
const exists = (id: string, file: string): VerifierConfig => ({ id, kind: "file_rules", rules: [{ type: "exists", path: file }] });
const OWN = exists("sort-must", "must.txt");
/** The same id as the task type's own check but another check: left out and told (verifiers_dropped). */
const CLASH = exists("sort-must", "other.txt");
const CONFIG = {
  schemaVersion: 1,
  workflows: {
    sort: {
      label: "Sorting",
      tools: ["read_file", "search_files", "inspect_files", "propose_plan"],
      plan: "apply",
      allowCommands: false,
      policy: { commands: [], network: "deny", destructive: "deny", restorePathTokens: false, planActions: ["move"] },
      verifiers: [OWN],
    },
  },
};
const task = (verifiers: readonly VerifierConfig[]) => ({
  schemaVersion: 1,
  id: "r36",
  goal: "g",
  workflow: "label",
  workspaceRoot: "./ws",
  model: { provider: "scripted", scriptPath: "./script.json" },
  policy: { commands: [], network: "deny", destructive: "deny", restorePathTokens: false, planActions: ["move"] },
  privacy: { secretEnv: [] },
  limits: { maxModelTurns: 4, maxToolCalls: 8, maxTotalTokens: null, maxDurationMs: 60_000 },
  verifiers,
  workflowRef: "sort",
});
/** The keys `apply_started` had before R-36, in their order (seq, at and runId come from the store). */
const BEFORE_KEYS = ["seq", "at", "runId", "type", "schemaVersion", "planRunId", "taskId", "digest", "approval", "actions", "maxDurationMs", "unsafeMoveConsent"];

const io = (base: string, argv: readonly string[]) => ({
  argv,
  env: {},
  cwd: base,
  readFile: (file: string) => readFile(file, "utf8"),
  isDirectory: async (dir: string) => (await stat(dir).catch(() => null))?.isDirectory() ?? false,
  loadEnvFile: () => {},
  locateInWorkspace: (file: string, root: string) => locateInWorkspace(file, root),
  relatePaths: (target: string, root: string) => relateRealPaths(target, root),
  clock,
  randomBytes,
  cancelSignal: () => ({ signal: new AbortController().signal, dispose: () => {} }),
});

interface Applied {
  readonly outcome: Awaited<ReturnType<typeof runApply>>;
  readonly started: Record<string, unknown>;
  readonly startLine: string;
  readonly lines: readonly string[];
}

/** A real plan run, then a real apply of its plan with --digest, drawing its progress lines. */
async function planAndApply(verifiers: readonly VerifierConfig[]): Promise<Applied> {
  const base = await mkdtemp(path.join(tmpdir(), "codaryn-r36-"));
  temporaryDirs.push(base);
  await mkdir(path.join(base, "ws"));
  await writeFile(path.join(base, "ws", "a.txt"), "alpha\n", "utf8");
  await writeFile(path.join(base, "ws", "must.txt"), "here\n", "utf8");
  const steps = [{ toolCalls: [{ name: "propose_plan", args: { summary: "sort", actions: [{ kind: "move", from: "a.txt", to: "sorted/a.txt" }] } }] }];
  await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps }), "utf8");
  await writeFile(path.join(base, "task.json"), JSON.stringify(task(verifiers)), "utf8");
  await writeFile(path.join(base, "config.json"), JSON.stringify(CONFIG), "utf8");
  const planned = await runCli({ ...io(base, ["run", "--task", "task.json", "--config", "config.json", "--quiet"]), assemble: assembleRun });
  assert.equal(planned.output.kind, "run", JSON.stringify(planned.output));
  const plan = planned.output as EngineResult;
  const digest = plan.plan?.digest ?? "";
  assert.equal(plan.reason, "plan_pending", JSON.stringify(plan));
  const lines: string[] = [];
  const outcome = await runApply({
    ...io(base, ["apply", "--task", "task.json", "--config", "config.json", "--run", plan.runId, "--digest", digest.slice(0, 12)]),
    messages: catalog,
    human: createHumanOutput(catalog),
    writeProgress: (line: string) => lines.push(line),
  });
  assert.ok("output" in outcome && outcome.output.kind === "apply", JSON.stringify(outcome));
  const result = outcome.output as ApplyResult;
  const journal = await readFile(path.join(base, "ws", ".codaryn", "runs", result.runId, "journal.jsonl"), "utf8");
  const started = JSON.parse(journal.split("\n")[0] ?? "") as Record<string, unknown>;
  assert.equal(started["type"], "apply_started");
  const head = catalog.format("progress.apply_started", { actions: 1, approval: catalog.format("approval.cli-flag") });
  const startLine = lines.find((line) => line.includes(head)) ?? "";
  assert.notEqual(startLine, "", `no apply start line in ${JSON.stringify(lines)}`);
  return { outcome, started, startLine, lines };
}

const DROPPED_TEXT = catalog.format("progress.workflow_policy.verifiers_dropped", { count: 1 });

describe("R-36 L-2: an apply tells the task type's narrowings as a run does", () => {
  test("a verifier left out: apply_started records it and the start line tells it with the existing text", async () => {
    const { outcome, started, startLine } = await planAndApply([CLASH]);
    // (a) the record and (b) the person's start line, in one comparison so both show when missing.
    assert.deepEqual(
      { recorded: started["policyNarrowings"], told: startLine.trimEnd().endsWith(` · ${DROPPED_TEXT}`), line: startLine.trimEnd() },
      { recorded: [{ kind: "verifiers_dropped", count: 1 }], told: true, line: startLine.trimEnd() },
    );
    assert.deepEqual(Object.keys(started), [...BEFORE_KEYS, "policyNarrowings"]);
    // The ApplyResult and the exit code are the apply's own, as before.
    assert.ok("output" in outcome);
    const result = outcome.output as ApplyResult;
    assert.deepEqual([result.status, result.reason, outcome.exitCode], ["done", "verified", 0]);
    assert.equal("policyNarrowings" in result, false);
  });

  test("nothing left out: apply_started and the start line are exactly as before", async () => {
    const { outcome, started, startLine } = await planAndApply([]);
    assert.deepEqual(Object.keys(started), BEFORE_KEYS);
    const head = catalog.format("progress.apply_started", { actions: 1, approval: catalog.format("approval.cli-flag") });
    assert.equal(startLine, `codaryn: ${head}\n`);
    assert.ok("output" in outcome);
    const result = outcome.output as ApplyResult;
    assert.deepEqual([result.status, result.reason, outcome.exitCode], ["done", "verified", 0]);
  });

  test("the renderer: the narrowings follow the start text and the unsafe move consent, in record order", () => {
    const human = createHumanOutput(catalog);
    const started = (more: Record<string, unknown>): ApplyJournalEvent =>
      ({
        type: "apply_started",
        schemaVersion: 1,
        planRunId: "20261113T010203Z-0a1b2c3d",
        taskId: "t",
        digest: "a".repeat(64),
        approval: "cli-flag",
        actions: 2,
        maxDurationMs: 60_000,
        unsafeMoveConsent: null,
        ...more,
      }) as unknown as ApplyJournalEvent;
    const head = catalog.format("progress.apply_started", { actions: 2, approval: catalog.format("approval.cli-flag") });
    const consent = catalog.format("progress.unsafe_move_consent", { approval: catalog.format("approval.cli-flag") });
    const commands = catalog.format("progress.workflow_policy.commands_dropped", { count: 2 });
    const restore = catalog.format("progress.workflow_policy.restore_path_tokens_off");
    const narrowings = [{ kind: "commands_dropped", count: 2 }, { kind: "restore_path_tokens_off", count: 1 }, { kind: "verifiers_dropped", count: 1 }];
    assert.equal(human.applyProgressLine?.(started({ policyNarrowings: narrowings })), [head, commands, restore, DROPPED_TEXT].join(" · "));
    assert.equal(
      human.applyProgressLine?.(started({ unsafeMoveConsent: "cli-flag", policyNarrowings: [{ kind: "verifiers_dropped", count: 1 }] })),
      [head, consent, DROPPED_TEXT].join(" · "),
    );
    // As before: none, an empty list, or entries that are not narrowings add nothing.
    for (const more of [{}, { policyNarrowings: [] }, { policyNarrowings: [{ kind: "unknown", count: 1 }, { kind: "verifiers_dropped", count: 0 }] }]) {
      assert.equal(human.applyProgressLine?.(started(more)), head, JSON.stringify(more));
    }
  });
});
