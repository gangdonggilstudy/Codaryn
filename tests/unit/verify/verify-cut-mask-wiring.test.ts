/**
 * verify-cut-mask (finding 2 of verifier-id-mask-codex1-01): the run's and the apply's verifier runner
 * get the run's mask (src/app/assembly.ts, src/app/apply-life.ts), as they get its unreadable paths, so
 * a `contains` rule whose text is a long registered value is masked before it is cut. Before, a real
 * run left the value's head raw in verifier_result.checked and the evidence, and a repair sent it to
 * the model; the apply recorded it the same way. Real plan run, run and apply (engine, store, tools,
 * scripted model, in process, as tests/unit/cli/r36-apply-started-narrowings.test.ts). Nothing is sent.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import type { ApplyResult, EngineResult, VerifierConfig } from "../../../src/contracts/index.js";
import { assembleRun } from "../../../src/cli/assemble.js";
import { createHumanOutput } from "../../../src/cli/human/index.js";
import { runApply } from "../../../src/cli/plan-commands.js";
import { runCli } from "../../../src/cli/run.js";
import { locateInWorkspace, relateRealPaths } from "../../../src/cli/security/index.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";

/** Synthetic, clearly not a key: 90 characters, registered through the task's secretEnv. */
const LONG = ["fake", "long", "secret", "VALUE", "alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india", "juliet", "kilo"].join("-");
const HEAD = LONG.slice(0, 16);
const ENV = "VERIFY_CUT_MASK_SECRET";
const temporaryDirs: string[] = [];
after(async () => {
  for (const dir of temporaryDirs) await rm(dir, { recursive: true, force: true });
});
let now = Date.now() - 600_000;
const clock = { now: () => (now += 1000) };
let seed = 53;
const randomBytes = (size: number): Uint8Array => new Uint8Array(size).fill(seed++ % 250);
const catalog = createMessageCatalog("en");
const contains: VerifierConfig = { id: "plain-check", kind: "file_rules", rules: [{ type: "contains", path: "present.txt", text: LONG }] };
const policy = { commands: [], network: "deny", destructive: "deny", restorePathTokens: false, planActions: ["move"] };

const io = (base: string, argv: readonly string[]) => ({
  argv,
  env: { [ENV]: LONG },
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

async function workspace(): Promise<string> {
  const base = await mkdtemp(path.join(tmpdir(), "codaryn-verify-cut-"));
  temporaryDirs.push(base);
  await mkdir(path.join(base, "ws"));
  await writeFile(path.join(base, "ws", "present.txt"), "nothing like it\n", "utf8");
  await writeFile(path.join(base, "ws", "a.txt"), "alpha\n", "utf8");
  return base;
}

const journalOf = async (base: string, runId: string): Promise<string> =>
  readFile(path.join(base, "ws", ".codaryn", "runs", runId, "journal.jsonl"), "utf8");

describe("verify-cut-mask: the runs pass their mask to the verifier runner", () => {
  test("a run: no raw head in verifier_result or in the repair request sent to the model", async () => {
    const base = await workspace();
    const steps = [{ text: "done" }, { text: "done again" }];
    await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps }), "utf8");
    const task = {
      schemaVersion: 1, id: "vcm-run", workflow: "general", goal: "check", workspaceRoot: "./ws",
      model: { provider: "scripted", scriptPath: "./script.json" }, policy: { ...policy, planActions: undefined },
      privacy: { secretEnv: [ENV] },
      limits: { maxModelTurns: 4, maxToolCalls: 4, maxTotalTokens: null, maxDurationMs: 60_000, maxRepairAttempts: 1, maxSameFailures: 3 },
      verifiers: [contains],
    };
    await writeFile(path.join(base, "task.json"), JSON.stringify(task), "utf8");
    const out = await runCli({ ...io(base, ["run", "--task", "task.json", "--quiet"]), assemble: assembleRun });
    const result = out.output as EngineResult;
    assert.deepEqual([result.status, result.reason], ["failed", "verifier_failed"], JSON.stringify(result));
    const journal = await journalOf(base, result.runId);
    const requests = journal.split(/\r?\n/).filter((line) => line.includes('"type":"model_request"'));
    assert.equal(requests.length, 2);
    assert.equal(journal.includes(HEAD), false, "no raw head in the run's journal (verifier_result, model_request)");
    assert.equal(JSON.stringify(result).includes(HEAD), false, "no raw head in the result");
    assert.match(requests[1] ?? "", /contains the literal text \\"\[\[CODARYN_SECRET:[0-9a-f]{16}\]\]/);
  });

  test("an apply: no raw head in its verifier_result or ApplyResult", async () => {
    const base = await workspace();
    const steps = [{ toolCalls: [{ name: "propose_plan", args: { summary: "sort", actions: [{ kind: "move", from: "a.txt", to: "sorted/a.txt" }] } }] }];
    await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps }), "utf8");
    const config = {
      schemaVersion: 1,
      workflows: { sort: { label: "Sorting", tools: ["read_file", "search_files", "inspect_files", "propose_plan"], plan: "apply", allowCommands: false, policy } },
    };
    const task = {
      schemaVersion: 1, id: "vcm-apply", goal: "g", workflow: "label", workspaceRoot: "./ws",
      model: { provider: "scripted", scriptPath: "./script.json" }, policy,
      privacy: { secretEnv: [ENV] },
      limits: { maxModelTurns: 4, maxToolCalls: 8, maxTotalTokens: null, maxDurationMs: 60_000 },
      verifiers: [contains], workflowRef: "sort",
    };
    await writeFile(path.join(base, "task.json"), JSON.stringify(task), "utf8");
    await writeFile(path.join(base, "config.json"), JSON.stringify(config), "utf8");
    const planned = await runCli({ ...io(base, ["run", "--task", "task.json", "--config", "config.json", "--quiet"]), assemble: assembleRun });
    const plan = planned.output as EngineResult;
    assert.equal(plan.reason, "plan_pending", JSON.stringify(plan));
    const outcome = await runApply({
      ...io(base, ["apply", "--task", "task.json", "--config", "config.json", "--run", plan.runId, "--digest", (plan.plan?.digest ?? "").slice(0, 12)]),
      messages: catalog,
      human: createHumanOutput(catalog),
      writeProgress: () => {},
    });
    assert.ok("output" in outcome && outcome.output.kind === "apply", JSON.stringify(outcome));
    const result = outcome.output as ApplyResult;
    const journal = await journalOf(base, result.runId);
    assert.ok(journal.includes('"type":"verifier_result"'), "the apply verified");
    assert.equal(journal.includes(HEAD), false, "no raw head in the apply's journal");
    assert.equal(JSON.stringify(result).includes(HEAD), false, "no raw head in the ApplyResult");
  });
});
