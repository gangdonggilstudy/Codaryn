/**
 * Unit U-218 (DR-69 B-4, after na-core's U-195 and U-196; PM (a), AC-D16): the app's applyPlan carries
 * out a run plan. The CLI's apply chooses by the task's plan setting: plan "run" goes to its
 * applyChangesPlan, which checks the approval (the adapter's digest) and then carries the plan out
 * with a model run (runPrepared with the approved plan, given the plan run's goal). The app hands
 * that way the hooks a run started through the app has:
 * - the run's events to the observer (`onRunEvent`, as startRun's observer gets them) and its
 *   permission questions to `confirm` (U-108);
 * - the cancel channel (handle.cancel) and the start gate: the handle, with the carrying run's id,
 *   comes before its first event and before its engine starts;
 * - U-193's lockLeft (U-229: no later release try, after Codex V-17b).
 * The approval is recorded as `adapter` (run_started.approval); the result is the carrying run's
 * EngineResult with planRunId and planDigest. A plan of moves applies as before.
 * The scripted model starts each run's script at its first step, so the carrying run's steps are
 * written after the plan run. Reproduced first (246ec8a, todo until the app handed the CLI its run hooks).
 * Temporary folders, scripted model, fake values only.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, test } from "node:test";
import type { TestContext } from "node:test";
import { createCodarynApp } from "../../../src/app/index.js";
import type { AppError, AppHooks, ApplyHandle, ApplyObserver, CodarynApp, PlanCheck, RunEvent, TaskForm } from "../../../src/app/index.js";
import type { ConfirmRequest, EngineResult, JournalRecord } from "../../../src/contracts/index.js";
import { runApprovedPlan as engineRunApprovedPlan } from "../../../src/engine/index.js";
import { releaseLock } from "../../../src/store/index.js";
import { WRITE_NOTES, appEnvironment, exists, readJournal, setupRun, taskForm, taskRequest } from "./support.js";

const windowsOnly = process.platform === "win32" ? false : "a handle that does not share deletion is made with PowerShell on Windows";

const REWRITE = { tools: ["read_file", "search_files", "write_file", "propose_changes"], plan: "run" };
const PROPOSE = { toolCalls: [{ name: "propose_changes", args: { summary: "add the notes", files: [{ path: "NOTES.md", change: "create" }] } }] };
const WAIT = { text: "waiting", delayMs: 30_000 };

type Hooks = Record<string, unknown>;
const hooksWith = (hooks: Hooks): AppHooks => hooks as unknown as AppHooks;
/** The observer of an apply with the run plan hooks (U-218). */
type PlanObserver = ApplyObserver & { onRunEvent?(event: RunEvent): void; confirm?(request: ConfirmRequest, signal: AbortSignal): Promise<{ decision: string }> };
type Done = { readonly ok: true; readonly output: EngineResult & { readonly planRunId?: string; readonly planDigest?: string }; readonly lockLeft?: true } | { readonly ok: false; readonly error: AppError };

interface Made {
  readonly base: string;
  readonly form: TaskForm;
  readonly app: CodarynApp;
  readonly planRunId: string;
  readonly digest: string;
}

/**
 * A run plan made through the app (a config task type with plan "run"), then the carrying run's steps
 * in the script. `more` adds task fields and files next to the workspace, and may name a variables file.
 */
async function runPlanMade(
  hooks: Hooks = {},
  carrying: readonly unknown[] = [WRITE_NOTES, { text: "done" }],
  more: { readonly task?: Record<string, unknown>; readonly prepare?: (base: string) => Promise<string | null> } = {},
): Promise<Made> {
  const base = await setupRun({}, { workflowRef: "rewrite", ...more.task }, [PROPOSE, { text: "planned" }]);
  const varsFile = (await more.prepare?.(base)) ?? null;
  const config = path.join(base, "config.json");
  await writeFile(config, JSON.stringify({ schemaVersion: 1, workflows: { rewrite: REWRITE } }));
  const app = createCodarynApp(await appEnvironment(base), hooksWith(hooks));
  const started = await app.startRun(taskRequest(base, { configPath: config, varsFile }));
  assert.ok(started.ok, JSON.stringify(started));
  const ended = await started.handle.done;
  assert.ok(ended.ok, JSON.stringify(ended));
  const plan = ended.result.plan as { digest: string; kind?: string } | undefined;
  assert.deepEqual([ended.result.reason, plan?.kind], ["plan_pending", "changes"], JSON.stringify(ended.result));
  await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps: carrying }));
  return { base, form: taskForm(base, { configPath: config, varsFile }), app, planRunId: ended.result.runId, digest: (plan as { digest: string }).digest };
}

const request = (made: Made, overrides: Record<string, unknown> = {}) => ({ settings: made.form, planRunId: made.planRunId, digest: made.digest, cancelFile: null, unsafeMoveConsent: null, ...overrides });
const records = (events: readonly RunEvent[]): JournalRecord[] => events.flatMap((event) => (event.kind === "record" ? [event.record] : []));
const failed = (outcome: { ok: boolean }): string => (outcome as unknown as { error: AppError }).error.code;

async function started(app: CodarynApp, made: Made, observer?: PlanObserver): Promise<ApplyHandle> {
  const applied = await app.applyPlan(request(made), observer);
  assert.ok(applied.ok, JSON.stringify(applied));
  return applied.handle;
}

/** A real owned handle; null means the parent explicitly releases it. */
interface HeldFile { readonly closed: Promise<void>; release(): Promise<void> }
async function holdOpen(t: TestContext, file: string, autoCloseMs: number | null = null, share: "Read" | "None" = "Read"): Promise<HeldFile> {
  // A timed hold is a .NET sleep, not Start-Sleep, whose first run looks the command up and adds 0.4-0.7 s
  // (u176-lock-release.test.ts). The cases here release explicitly (null), so they wait for stdin.
  const wait = autoCloseMs === null ? 'if ([Console]::In.ReadLine() -ne "release") { exit 2 }' : '[System.Threading.Thread]::Sleep(' + autoCloseMs + ')';
  const script = '$h = [System.IO.File]::Open($env:U218_FILE, "Open", "Read", "' + share + '"); try { [Console]::Out.WriteLine("held"); ' + wait + ' } finally { $h.Dispose() }';
  const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { env: { ...process.env, U218_FILE: file }, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  let ended = false, released = false, expired = false, output = "", errors = "";
  child.stderr.on("data", (chunk: Buffer) => { errors = (errors + chunk.toString()).slice(-2048); });
  child.stdin.on("error", () => undefined);
  // A safety bound, independent of the release/retry timing the case verifies.
  const watchdog = setTimeout(() => { expired = true; if (child.exitCode === null && child.signalCode === null) child.kill(); }, 60_000);
  watchdog.unref();
  const closed = new Promise<void>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => {
      ended = true; clearTimeout(watchdog);
      if (code === 0 && !expired) resolve(); else reject(new Error('holder failed (watchdog=' + expired + ', code=' + code + '): ' + errors));
    });
  });
  void closed.catch(() => undefined);
  const release = async (): Promise<void> => {
    if (!ended && !released) { released = true; child.stdin.end("release\n"); }
    await closed;
  };
  t.after(release);
  await new Promise<void>((resolve, reject) => {
    child.stdout.on("data", (chunk: Buffer) => { output += chunk.toString(); if (output.includes("held")) resolve(); });
    child.once("error", reject);
    child.once("close", () => reject(new Error('holder ended before readiness: ' + errors)));
  });
  return { closed, release };
}

describe("U-218: applyPlan carries out a run plan through the CLI's way", () => {
  test("the handle names the carrying run before its first event; its events reach onRunEvent; the result names the plan run", async () => {
    const made = await runPlanMade();
    const runEvents: RunEvent[] = [];
    const applyEvents: unknown[] = [];
    const handle = await started(made.app, made, { onEvent: (event) => applyEvents.push(event), onRunEvent: (event) => runEvents.push(event) });
    assert.equal(runEvents.length, 0, "no event before the handle");
    assert.notEqual(handle.runId, made.planRunId, "a new run carries the plan out");
    const done = (await handle.done) as unknown as Done;
    assert.ok(done.ok, JSON.stringify(done));
    assert.deepEqual([done.output.kind, done.output.status, done.output.runId], ["run", "done", handle.runId]);
    assert.deepEqual([done.output.planRunId, done.output.planDigest], [made.planRunId, made.digest]);
    assert.equal(await readFile(path.join(made.base, "work", "NOTES.md"), "utf8"), "# Notes\n", "the planned file is written");
    const seen = records(runEvents);
    assert.ok(seen.length > 0, "the run's records reach onRunEvent");
    assert.ok(seen.every((record) => record.runId === handle.runId));
    assert.equal(applyEvents.length, 0, "no apply events: no move is made");
    const startedRecord = (await readJournal(made.base, handle.runId)).find((record) => record.type === "run_started") as unknown as { approval?: string; planRunId?: string };
    assert.deepEqual([startedRecord?.approval, startedRecord?.planRunId], ["adapter", made.planRunId], "the approval is the adapter's");
  });

  test("the carrying run's permission questions reach the observer's confirm", async () => {
    const question: ConfirmRequest = { kind: "permission", id: "c-1", callId: "call-1", tool: "run_command", permission: "command", subject: "node" as ConfirmRequest["subject"], argumentCount: 1 };
    let answer: unknown = null;
    const made = await runPlanMade({
      runApprovedPlan: async (deps: Parameters<typeof engineRunApprovedPlan>[0]) => {
        answer = await deps.confirm?.(question, new AbortController().signal);
        return engineRunApprovedPlan(deps);
      },
    });
    const asked: ConfirmRequest[] = [];
    const handle = await started(made.app, made, {
      confirm: async (request) => {
        asked.push(request);
        return { decision: "allow_once" };
      },
    });
    const done = (await handle.done) as unknown as Done;
    assert.ok(done.ok, JSON.stringify(done));
    assert.deepEqual(asked, [question]);
    assert.deepEqual(answer, { decision: "allow_once" });
  });

  test("handle.cancel() ends the carrying run as cancelled", async () => {
    const made = await runPlanMade({}, [WRITE_NOTES, WAIT]);
    let handle: ApplyHandle | undefined;
    let cancelledWithHandle = false;
    handle = await started(made.app, made, {
      onRunEvent: (event) => {
        if (event.kind === "record" && event.record.type === "file_changed") {
          cancelledWithHandle = handle !== undefined;
          handle?.cancel();
        }
      },
    });
    const done = (await handle.done) as unknown as Done;
    assert.ok(done.ok, JSON.stringify(done));
    assert.equal(cancelledWithHandle, true);
    assert.deepEqual([done.output.status, done.output.reason], ["cancelled", "cancelled"]);
  });

  test("DR-4: the carrying run's command verifier gets the variables file's LANG from the apply's own environment copy", async () => {
    // Short enough not to be registered as a secret (S-4), so it reaches the child, as in U-71.
    const lang = "u218ko";
    const made = await runPlanMade({}, [WRITE_NOTES, { text: "done" }], {
      task: { verifiers: [{ id: "lang", kind: "command", executable: process.execPath, args: [path.join("..", "check-lang.mjs")], expectExitCode: 0 }] },
      prepare: async (base) => {
        await writeFile(path.join(base, "check-lang.mjs"), `process.exit(process.env.LANG === ${JSON.stringify(lang)} ? 0 : 3);\n`, "utf8");
        const varsFile = path.join(base, "run.vars");
        await writeFile(varsFile, `LANG=${lang}\n`, "utf8");
        return varsFile;
      },
    });
    const done = (await (await started(made.app, made)).done) as unknown as Done;
    assert.ok(done.ok, JSON.stringify(done));
    const verifier = done.output.verifiers.find((item) => item.id === "lang");
    assert.equal(verifier?.outcome, "pass", JSON.stringify(done.output.verifiers));
    assert.equal(process.env["LANG"] === lang, false, "not from this process's environment");
  });

  test("a lock left at the carrying run's end is told, and stays", { skip: windowsOnly }, async (t) => {
    let holder: HeldFile | null = null;
    let work = "";
    const made = await runPlanMade({
      runApprovedPlan: async (deps: Parameters<typeof engineRunApprovedPlan>[0]) => {
        const result = await engineRunApprovedPlan(deps);
        holder = await holdOpen(t, path.join(work, ".codaryn", "lock.json"));
        return result;
      },
    });
    work = path.join(made.base, "work");
    const handle = await started(made.app, made);
    const done = (await handle.done) as unknown as Done;
    try {
      assert.ok(done.ok, JSON.stringify(done));
      assert.equal(done.lockLeft, true);
      // No later try (Codex V-17b, PM): once the other process let the file go, the lock still stays.
      await (holder as HeldFile | null)?.release();
      await new Promise((resolve) => setTimeout(resolve, 500));
      assert.equal(await exists(path.join(work, ".codaryn", "lock.json")), true, "the lock is left");
    } finally {
      await (holder as HeldFile | null)?.release();
      if (await exists(path.join(work, ".codaryn", "lock.json"))) await releaseLock({ workspaceRoot: work, runId: handle.runId });
    }
  });
});

describe("U-218: what refuses a run plan's apply", () => {
  test("a digest that is not the plan's: plan_not_approved, nothing run", async () => {
    const made = await runPlanMade();
    const applied = await made.app.applyPlan(request(made, { digest: "0".repeat(64) }));
    assert.equal(failed(applied), "plan_not_approved");
    assert.equal(await exists(path.join(made.base, "work", "NOTES.md")), false);
  });

  test("a second apply of the same plan: plan_already_applied", async () => {
    const made = await runPlanMade();
    const first = await started(made.app, made);
    assert.ok((await first.done).ok);
    assert.equal(failed(await made.app.applyPlan(request(made))), "plan_already_applied");
  });

  test("the consent to unsafe moves is for moves: invalid_arguments", async () => {
    const made = await runPlanMade();
    assert.equal(failed(await made.app.applyPlan(request(made, { unsafeMoveConsent: { digest: made.digest } }))), "invalid_arguments");
  });

  test("a task form that does not resolve to plan \"run\": run_not_plan, as the CLI says", async () => {
    const made = await runPlanMade();
    // The same task type without plan "run": the CLI's apply takes the task's plan setting, not the plan's kind.
    const other = path.join(made.base, "config-none.json");
    await writeFile(other, JSON.stringify({ schemaVersion: 1, workflows: { rewrite: { tools: REWRITE.tools } } }));
    const applied = await made.app.applyPlan(request(made, { settings: taskForm(made.base, { configPath: other }) }));
    assert.equal(failed(applied), "run_not_plan");
  });
});

describe("U-218: checkApply on a run plan with the plan run's own form", () => {
  test("a plan_check of kind changes with no problem (no setting could resolve to plan \"run\" before U-195)", async () => {
    const made = await runPlanMade();
    const checked = await made.app.checkApply({ settings: made.form, planRunId: made.planRunId, digest: made.digest });
    assert.ok(checked.ok, JSON.stringify(checked));
    const check = (checked as { output: PlanCheck }).output;
    assert.deepEqual([check.kind, check.planKind, check.problems, check.lockLeft], ["plan_check", "changes", [], false]);
  });

  test("after the apply, the check says plan_already_applied", async () => {
    const made = await runPlanMade();
    const first = await started(made.app, made);
    assert.ok((await first.done).ok);
    assert.equal(failed(await made.app.checkApply({ settings: made.form, planRunId: made.planRunId, digest: made.digest })), "plan_already_applied");
  });
});
