/**
 * Unit U-342 (cross-model review XO-1, XO-2; PM fix-cli-held-key): a current key that holds a registered
 * value. Here another provider's key of 18 characters (under MIN_OTHER_PROVIDER_KEY_LENGTH, so not
 * registered itself, and no key shape) has a task secret of 10 characters inside. The CLI masked the
 * text with the run's gateway first and hid the key values set now after that, so the value inside
 * became a token, the key no longer matched, and its other characters showed on both sides of the token.
 * - (가) a run's progress line, its end summary and the text fields of its JSON line, an apply's progress
 *   line and the text fields of its JSON line now judge the registered places and the key values set now
 *   in one pass with the run's (the apply's) gateway, and `changes`, `revert` and `review`, which show
 *   recorded text, find a current key around a record's token: one `[key]`, no piece beside a token;
 * - (나) the app's review() gives the recorded checklist as `review --json` does (the key values set now hidden);
 * - (다) a cut final message's end (atEnd) is looked at as before;
 * - (라) an output where no current key meets a registered value is as before (here: another key set).
 * The cross-model review of that fix (review-cli-held-key-codex06-08; PM fix-cli-held-key-codex4-02):
 * - HK-1: `review` read the key values before the vars file (--vars-file) was loaded, so a key set only
 *   there was missed by the CLI's text and JSON line while the app's review() hid it; now both read
 *   them after the review is recorded;
 * - HK-2: `plan`'s text (the action lines and the summary, of both plan kinds) and apply's question at a
 *   terminal show the stored plan with a current key found around its tokens too.
 * The re-review (review-cli-held-key-codex06-13; PM fix-cli-held-key-codex4-03), on shownViewText:
 * - CK-1: a run token of the same hex elsewhere, or one hex under two view tokens, made it fall back to a
 *   step that does not know the remasked token, so the key's ends showed; each token is now taken at its place;
 * - CK-2: a remasked token whose own text holds a current key (here the inner token's hex) was given back
 *   as written after the key hiding; it is now `[key]`;
 * - CK-3: many remasked tokens cost a search and a rewrite of the whole text each; now one pass.
 * Made values only (put together from parts); the scripted model, stand-in apply engine and stand-in app
 * send nothing.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, test } from "node:test";

import { createCodarynApp } from "../../../src/app/index.js";
import type { ChangedFileView, ChangesOutput } from "../../../src/app/index.js";
import type { ApplyDeps, ApplyResult, ChangesPlanOutput, ContentHash, EngineResult, JournalRecord, MaskedText, PlanOutput, VerifierResult } from "../../../src/contracts/index.js";
import { runChanges } from "../../../src/cli/changes.js";
import { renderChangesPlan, shownViewText } from "../../../src/cli/human/changes-plan.js";
import { createHumanOutput } from "../../../src/cli/human/output.js";
import { renderPlan, runApply } from "../../../src/cli/plan-commands.js";
import { createRunDisplay } from "../../../src/cli/run.js";
import { locateInWorkspace, relateRealPaths } from "../../../src/cli/security/index.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { appEnvironment, taskForm } from "../app/support.js";

const MAIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "src", "cli", "main.js");
/** The registered value: a task secret (through SECRET_VAR) of 10 characters. */
const INNER = ["Rt8s", "Lm2p", "Wx"].join("");
const HEAD = ["Hq", "3v"].join("");
const TAIL = ["Kd", "5n"].join("");
/** The current key: 18 characters with the registered value inside, no key shape (another provider's key). */
const KEY = [HEAD, INNER, TAIL].join("");
/** Another current key of 18 characters that holds no registered value: the outputs as before. */
const OTHER = ["Zq7m", "K2pX", "9wLr", "4Tb8", "Hc"].join("");
const SECRET_VAR = "HK_SECRET";
const RUN_ID = "20261228T120000Z-0a1b2c3d";
const catalog = createMessageCatalog("en");

const temporaryDirs: string[] = [];
after(async () => {
  for (const dir of temporaryDirs) await rm(dir, { recursive: true, force: true });
});

/** Whether `text` shows the key as one `[key]`: no piece of it (its ends, the value inside) and the mark. */
function heldKeyHidden(text: string): boolean {
  return !text.includes(HEAD) && !text.includes(TAIL) && !text.includes(INNER) && text.includes("[key]");
}

/** A gateway that registers the value, and `stored(text)`: `text` as the run's records hold it. */
function gatewayWithValue() {
  const gateway = createPrivacyGateway({ secrets: [INNER] });
  const stored = (text: string): MaskedText => {
    const masked = gateway.mask(text);
    assert.ok(masked.ok, "the made gateway masks the text");
    return masked.text;
  };
  return { gateway, stored };
}

type DisplayParts = Parameters<typeof createRunDisplay>;

/** The CLI's run display with the English renderer; lines written go to `lines`. */
function runDisplay(env: Record<string, string>, quiet: boolean, lines: string[]) {
  const io = { env, writeProgress: (line: string) => lines.push(line), human: () => ({ output: createHumanOutput(catalog), messages: catalog }) };
  const notes = { configLanguage: null, configDefault: null, deniedToolCalls: 0, deniedCommandCalls: 0, failedToolCalls: 0 };
  return createRunDisplay(
    io as unknown as DisplayParts[0],
    { quiet, input: { kind: "task" }, profile: null } as unknown as DisplayParts[1],
    notes as unknown as DisplayParts[2],
    null,
  );
}

/** A verifier result whose three texts name `value`. */
function verifierNaming(value: string): VerifierResult {
  return {
    id: "list", kind: "command", outcome: "fail",
    evidence: `found ${value}.md` as MaskedText, checked: [`files under ${value}`] as MaskedText[], limits: [`not ${value}.bak`] as MaskedText[],
  };
}

/** An EngineResult with `value` in every text field and every path field (made, in the contract's key order). */
function resultNaming(value: string, path: string = value, truncated = false): EngineResult {
  const usage = { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 1 };
  return {
    schemaVersion: 1, kind: "run", runId: RUN_ID, taskId: "hk", status: "failed", reason: "verifier_failed", exitCode: 1, provider: "scripted",
    verifiers: [verifierNaming(value)], changes: [{ path: `${path}.md`, created: true }], usage, journalPath: `.codaryn/runs/${RUN_ID}/journal.jsonl`,
    notices: [`noted ${value}`] as MaskedText[], protectedChanged: [`${path}.lock`] as MaskedText[], stateChanged: [`.codaryn/${path}`] as MaskedText[],
    planSummary: `plan ${value}` as MaskedText, review: { checklist: [`check ${value}`] as MaskedText[] }, finalMessage: { text: `said ${value}` as MaskedText, truncated },
  } as unknown as EngineResult;
}

/** The run display's JSON line for `result` after the run's gateway is known. */
function jsonLineOf(result: EngineResult, env: Record<string, string>, gateway: ReturnType<typeof gatewayWithValue>["gateway"]): unknown {
  const shown = runDisplay(env, true, []);
  shown.ready(gateway);
  const outcome = shown.finish({ kind: "ended", result, modelNotFound: false } as unknown as Parameters<typeof shown.finish>[0]);
  assert.ok("output" in outcome, JSON.stringify(outcome));
  return outcome.output;
}

/** The run display's end summary for `result`. */
function summaryOf(result: EngineResult, env: Record<string, string>, gateway: ReturnType<typeof gatewayWithValue>["gateway"]): string {
  const lines: string[] = [];
  const shown = runDisplay(env, false, lines);
  shown.ready(gateway);
  shown.finish({ kind: "ended", result, modelNotFound: false } as unknown as Parameters<typeof shown.finish>[0]);
  return lines.join("");
}

describe("U-342 (가) run: the progress line, the end summary and the JSON line show the key as one [key]", () => {
  test("a progress line from a stored record and from a raw one", () => {
    const { gateway, stored } = gatewayWithValue();
    const lines: string[] = [];
    const shown = runDisplay({ OPENAI_API_KEY: KEY }, false, lines);
    shown.ready(gateway);
    const record = (filePath: string): JournalRecord => ({ seq: 1, at: "2026-12-28T12:00:01.000Z", runId: RUN_ID, type: "file_changed", path: filePath, created: true }) as unknown as JournalRecord;
    shown.observer.onStoredRecord?.(record(stored(`notes/${KEY}.md`)));
    shown.observer.onStoredRecord?.(record(`raw/${KEY}.md`));
    assert.equal(lines.length, 2, lines.join(""));
    assert.deepEqual(lines.map(heldKeyHidden), [true, true], lines.join(""));
  });

  test("the end summary: the changed file and the agent's last message", () => {
    const { gateway, stored } = gatewayWithValue();
    const text = summaryOf(resultNaming(stored(KEY)), { OPENAI_API_KEY: KEY }, gateway);
    assert.ok(text.includes("said [key]"), text);
    assert.ok(heldKeyHidden(text), text);
  });

  test("the end summary of a cut last message that ends with the key (다: its end looked at as before)", () => {
    const { gateway, stored } = gatewayWithValue();
    const text = summaryOf(resultNaming(stored(KEY), stored(KEY), true), { OPENAI_API_KEY: KEY }, gateway);
    assert.ok(heldKeyHidden(text), text);
  });

  test("the JSON line: every text field one [key], every path as stored, the keys in their order", () => {
    const { gateway, stored } = gatewayWithValue();
    for (const truncated of [false, true]) {
      const output = jsonLineOf(resultNaming(stored(KEY), stored(KEY), truncated), { OPENAI_API_KEY: KEY }, gateway);
      assert.equal(JSON.stringify(output), JSON.stringify(resultNaming("[key]", stored(KEY), truncated)));
    }
  });

  test("(다) the JSON line: a cut message's end that is the key's first characters is hidden, an uncut one stays", () => {
    const { gateway } = gatewayWithValue();
    const message = (truncated: boolean) => ({ ...resultNaming("x"), finalMessage: { text: `cut at ${HEAD}Rt` as MaskedText, truncated } }) as EngineResult;
    const cut = jsonLineOf(message(true), { OPENAI_API_KEY: KEY }, gateway) as EngineResult;
    const whole = jsonLineOf(message(false), { OPENAI_API_KEY: KEY }, gateway) as EngineResult;
    assert.deepEqual([cut.finalMessage?.text, whole.finalMessage?.text], ["cut at [key]", `cut at ${HEAD}Rt`]);
  });

  test("(라) with another key set, or none, the JSON line and the end summary are as before", () => {
    const { gateway, stored } = gatewayWithValue();
    const result = resultNaming(stored(KEY));
    for (const env of [{ OPENAI_API_KEY: OTHER }, {}] as Record<string, string>[]) assert.equal(JSON.stringify(jsonLineOf(result, env, gateway)), JSON.stringify(result));
    assert.equal(summaryOf(result, { OPENAI_API_KEY: OTHER }, gateway), summaryOf(result, {}, gateway));
  });
});

/** base/work (with files), base/script.json, base/task.json (scripted, the value registered through SECRET_VAR) and, when given, base/config.json. */
async function workspace(task: Record<string, unknown>, steps: readonly unknown[], files: Record<string, string> = {}, config: unknown = null): Promise<string> {
  const base = await mkdtemp(path.join(tmpdir(), "codaryn-u342-"));
  temporaryDirs.push(base);
  await mkdir(path.join(base, "work"));
  for (const [name, content] of Object.entries(files)) await writeFile(path.join(base, "work", name), content, "utf8");
  await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps }), "utf8");
  const policy = { commands: [], network: "deny", destructive: "deny", restorePathTokens: false };
  await writeFile(
    path.join(base, "task.json"),
    JSON.stringify({
      schemaVersion: 1, id: "hk", goal: "g", workflow: "label", workspaceRoot: "./work",
      model: { provider: "scripted", scriptPath: "./script.json" }, policy, privacy: { secretEnv: [SECRET_VAR] },
      limits: { maxModelTurns: 4, maxToolCalls: 8, maxTotalTokens: null, maxDurationMs: 60_000 }, verifiers: [], ...task,
    }),
    "utf8",
  );
  if (config !== null) await writeFile(path.join(base, "config.json"), JSON.stringify(config), "utf8");
  return base;
}

interface Ran {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly json: Record<string, unknown>;
}

/** The built CLI with an environment made here: the value set in SECRET_VAR, `key` (when given) as another provider's key. */
function cli(base: string, args: readonly string[], key: string | null): Ran {
  const env: Record<string, string> = { CODARYN_LANG: "en", APPDATA: base, XDG_CONFIG_HOME: base, TEMP: base, TMP: base, [SECRET_VAR]: INNER };
  if (key !== null) env["OPENAI_API_KEY"] = key;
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

/** A run that writes a file named after the key and repeats the key in its final answer. */
const WRITE_AND_TELL = [
  { toolCalls: [{ name: "write_file", args: { path: `${KEY}.md`, expectedHash: null, change: { kind: "replace_all", content: "x\n" } } }] },
  { text: `Wrote ${KEY}.` },
];

describe("U-342 (가) the built CLI: run, changes and revert", () => {
  test("run's stderr and JSON text, then changes' text and revert's summary; the JSON paths stay as stored", async () => {
    const base = await workspace({}, WRITE_AND_TELL);
    const run = cli(base, ["run", "--task", "task.json"], KEY);
    const runId = String(run.json["runId"]);
    const finalMessage = run.json["finalMessage"] as { text?: unknown } | undefined;
    const changes = run.json["changes"] as { path?: string }[] | undefined;
    assert.deepEqual(
      { stderr: heldKeyHidden(run.stderr), final: finalMessage?.text, path: changes?.[0]?.path?.startsWith(`${HEAD}[[CODARYN_SECRET:`) },
      { stderr: true, final: "Wrote [key].", path: true },
      run.stderr,
    );
    const shownChanges = cli(base, ["changes", "--task", "task.json", "--run", runId], KEY);
    assert.ok(heldKeyHidden(shownChanges.stdout), shownChanges.stdout);
    const reverted = cli(base, ["revert", "--workspace", "work", "--run", runId], KEY);
    assert.ok(heldKeyHidden(reverted.stderr), reverted.stderr);
  });
});

describe("U-342 (가) changes: the text and the JSON line find the key around a record's token", () => {
  test("a path and a changed line that hold the key with the record's token inside", async () => {
    const storedKey = `${HEAD}[[CODARYN_SECRET:${"0123456789abcdef"}]]${TAIL}`;
    const file: ChangedFileView = {
      path: `notes/${storedKey}.md` as MaskedText, created: false, state: "as_run_left",
      before: "a\nb\n" as MaskedText, after: `a\nnote ${storedKey} end\nb\n` as MaskedText, unavailable: null,
    };
    const output: ChangesOutput = { schemaVersion: 1, kind: "changes", runId: RUN_ID, exitCode: 0, masking: "current_secrets", files: [file] };
    const app = { changes: async () => ({ ok: true as const, output }) };
    const env = { OPENAI_API_KEY: KEY };
    const text = await runChanges({ argv: ["changes", "--workspace", "w", "--run", RUN_ID], env, app });
    const json = await runChanges({ argv: ["changes", "--workspace", "w", "--run", RUN_ID, "--json"], env, app });
    assert.ok("text" in text && "text" in json, JSON.stringify({ text, json }));
    assert.deepEqual([heldKeyHidden(text.text), heldKeyHidden(json.text)], [true, true], `${text.text}\n${json.text}`);
    const before = await runChanges({ argv: ["changes", "--workspace", "w", "--run", RUN_ID], env: { OPENAI_API_KEY: OTHER }, app });
    assert.ok("text" in before && before.text.includes(storedKey), "(라) with another key set the text is as recorded");
  });
});

/** A plan of moves to a plain path (organize). */
const MOVE_PLAN = [{ toolCalls: [{ name: "propose_plan", args: { summary: "sort", actions: [{ kind: "move", from: "a.txt", to: "sorted/a.txt" }] } }] }];
const ORGANIZE = { workflowRef: "organize", policy: { commands: [], network: "deny", destructive: "deny", restorePathTokens: false, planActions: ["move"] } };

describe("U-342 (가) apply: its progress line and the text fields of its JSON line", () => {
  test("a stand-in engine records a move to a path with the key and names it in a notice and a verifier", async () => {
    const base = await workspace(ORGANIZE, MOVE_PLAN, { "a.txt": "alpha\n" });
    const planned = cli(base, ["run", "--task", "task.json"], null);
    const digest = (planned.json["plan"] as { digest: string } | undefined)?.digest ?? "";
    assert.equal(digest.length > 12, true, planned.stdout);
    const applyPlan = async (deps: ApplyDeps): Promise<ApplyResult> => {
      const masked = (text: string): MaskedText => {
        const shown = deps.privacy.mask(text);
        assert.ok(shown.ok);
        return shown.text;
      };
      await deps.journal.append({
        type: "apply_started", schemaVersion: 1, planRunId: deps.planRunId, taskId: deps.taskId, digest: deps.digest,
        approval: deps.approval, actions: 1, maxDurationMs: deps.maxDurationMs, unsafeMoveConsent: null,
      });
      await deps.journal.append({ type: "file_moved", index: 0, from: "a.txt" as MaskedText, to: `sorted/${KEY}.txt` as MaskedText, sha256: "0".repeat(64) } as Parameters<ApplyDeps["journal"]["append"]>[0]);
      await deps.journal.close();
      return {
        schemaVersion: 1, kind: "apply", runId: deps.runId, planRunId: deps.planRunId, taskId: deps.taskId, digest: deps.digest,
        status: "failed", reason: "verifier_failed", exitCode: 1, applied: [], verifiers: [verifierNaming(masked(KEY))],
        usage: { modelTurns: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, durationMs: 0 },
        journalPath: `.codaryn/runs/${deps.runId}/journal.jsonl`, notices: [masked(`noted ${KEY} here`)],
      };
    };
    const lines: string[] = [];
    let now = Date.now() - 600_000;
    let seed = 47;
    const outcome = await runApply({
      argv: ["apply", "--task", "task.json", "--run", String(planned.json["runId"]), "--digest", digest.slice(0, 12)],
      env: { [SECRET_VAR]: INNER, OPENAI_API_KEY: KEY },
      cwd: base,
      readFile: (file: string) => readFile(file, "utf8"),
      isDirectory: async (dir: string) => stat(dir).then((info) => info.isDirectory(), () => false),
      loadEnvFile: () => {},
      locateInWorkspace: (file: string, root: string) => locateInWorkspace(file, root),
      relatePaths: (target: string, root: string) => relateRealPaths(target, root),
      clock: { now: () => (now += 1000) },
      randomBytes: (size: number): Uint8Array => new Uint8Array(size).fill(seed++ % 250),
      cancelSignal: () => ({ signal: new AbortController().signal, dispose: () => {} }),
      writeProgress: (line: string) => lines.push(line),
      human: createHumanOutput(catalog),
      messages: catalog,
      applyPlan,
    });
    assert.ok("output" in outcome && outcome.output.kind === "apply", JSON.stringify(outcome));
    const output = outcome.output as ApplyResult;
    const moved = lines.find((line) => line.includes("sorted/")) ?? "";
    assert.ok(heldKeyHidden(moved), lines.join(""));
    assert.deepEqual({ notices: output.notices, verifiers: output.verifiers }, { notices: ["noted [key] here"], verifiers: [verifierNaming("[key]")] });
  });
});

/** A config whose task type asks for a person's review with one checklist item. */
const reviewConfig = (item: string) => ({ schemaVersion: 1, workflows: { rev: { tools: ["read_file", "search_files", "write_file"], completion: "human_review", humanReview: { checklist: [item] } } } });

describe("U-342 (가)(나) review: the CLI's text and JSON line and the app's review() give the same checklist", () => {
  test("a checklist item recorded with the value masked inside the key", async () => {
    const base = await workspace({ workflowRef: "rev" }, [{ text: "done" }], {}, reviewConfig(`Compare with ${KEY}`));
    const ran = cli(base, ["run", "--task", "task.json", "--config", "config.json"], null);
    assert.equal(ran.json["reason"], "awaiting_review", ran.stdout);
    const runId = String(ran.json["runId"]);
    // The config no longer names the key (a config holding a current key is refused), and the key is set now.
    await writeFile(path.join(base, "config.json"), JSON.stringify(reviewConfig("Compare with the other value")), "utf8");
    const json = cli(base, ["review", "--task", "task.json", "--config", "config.json", "--run", runId, "--accept", "--json"], KEY);
    const text = cli(base, ["review", "--task", "task.json", "--config", "config.json", "--run", runId, "--accept"], KEY);
    const app = createCodarynApp(await appEnvironment(base, { env: { [SECRET_VAR]: INNER, OPENAI_API_KEY: KEY } }));
    const reviewed = await app.review({ settings: taskForm(base, { configPath: path.join(base, "config.json") }), runId, decision: "accept", note: null });
    assert.ok(reviewed.ok, JSON.stringify(reviewed));
    assert.deepEqual(
      { cli: json.json["checklist"], app: reviewed.output.checklist, text: heldKeyHidden(text.stdout) },
      { cli: ["Compare with [key]"], app: ["Compare with [key]"], text: true },
      text.stdout,
    );
  });
});

describe("U-342 HK-1: review reads the key values after the vars file is loaded, as the app's review() does", () => {
  test("a key set only in the vars file: the CLI's JSON line, its text and the app's review() hide it alike", async () => {
    const base = await workspace({ workflowRef: "rev" }, [{ text: "done" }], {}, reviewConfig(`Compare with ${KEY}`));
    const ran = cli(base, ["run", "--task", "task.json", "--config", "config.json"], null);
    assert.equal(ran.json["reason"], "awaiting_review", ran.stdout);
    const runId = String(ran.json["runId"]);
    await writeFile(path.join(base, "config.json"), JSON.stringify(reviewConfig("Compare with the other value")), "utf8");
    // The key is in no environment variable of the command: only the vars file sets it.
    await writeFile(path.join(base, "vars.env"), `OPENAI_API_KEY=${KEY}\n`, "utf8");
    const form = ["--task", "task.json", "--config", "config.json", "--vars-file", "vars.env", "--run", runId, "--accept"];
    const json = cli(base, ["review", ...form, "--json"], null);
    const text = cli(base, ["review", ...form], null);
    const app = createCodarynApp(await appEnvironment(base, { env: { [SECRET_VAR]: INNER } }));
    const reviewed = await app.review({
      settings: taskForm(base, { configPath: path.join(base, "config.json"), varsFile: path.join(base, "vars.env") }), runId, decision: "accept", note: null,
    });
    assert.ok(reviewed.ok, JSON.stringify(reviewed));
    assert.deepEqual(
      { cli: json.json["checklist"], app: reviewed.output.checklist, text: heldKeyHidden(text.stdout) },
      { cli: ["Compare with [key]"], app: ["Compare with [key]"], text: true },
      `${json.stdout}\n${text.stdout}`,
    );
  });
});

/** The key as a plan view shows a path: the registered value inside as the view's token (made). */
const STORED_KEY = `${HEAD}[[CODARYN_SECRET:${"89abcdef01234567"}]]${TAIL}`;
/** The key as a plan view shows the plan run's summary: the run's token masked again by the view, its marker the view's token (made). */
const REMASKED_KEY = `${HEAD}[[[[CODARYN_SECRET:${"0f1e2d3c4b5a6978"}]]:${"89abcdef01234567"}]]${TAIL}`;
const DIGEST: ContentHash = "a".repeat(64);

/** A plan of moves (the view's output) with the key in an action's paths and in the summary. */
function movesPlan(value: string, summary: string = value): PlanOutput {
  return {
    schemaVersion: 1, kind: "plan", runId: RUN_ID, status: "pending", exitCode: 0, digest: DIGEST,
    actions: [{ kind: "move", from: `in/${value}.txt` as MaskedText, to: `sorted/${value}.txt` as MaskedText }, { kind: "discard", path: `old/${value}.tmp` as MaskedText, sha256: DIGEST }],
    inventoryLimitReached: false, appliedBy: null, summary: `sort to ${summary}` as MaskedText,
  } as PlanOutput;
}

/** A run plan (the view's output) with the key in a file's path and in the summary. */
function changesPlan(value: string, summary: string = value): ChangesPlanOutput {
  return {
    schemaVersion: 1, kind: "plan", planKind: "changes", runId: RUN_ID, status: "pending", exitCode: 0, digest: DIGEST,
    files: [{ path: `notes/${value}.md` as MaskedText, change: "create", sha256: null }], summary: `Add ${summary} notes.` as MaskedText, appliedBy: null,
  };
}

describe("U-342 HK-2: plan's text and apply's question show the key around the stored plan's tokens as one [key]", () => {
  test("a plan of moves (renderPlan): the action lines and the remasked summary; with another key the text is as without one", () => {
    const text = renderPlan(movesPlan(STORED_KEY, REMASKED_KEY), KEY, catalog);
    assert.ok(heldKeyHidden(text) && text.includes("sort to [key]"), text);
    assert.equal(text.split("[key]").length - 1, 4, text);
    const without = renderPlan(movesPlan(STORED_KEY, REMASKED_KEY), null, catalog);
    assert.equal(renderPlan(movesPlan(STORED_KEY, REMASKED_KEY), OTHER, catalog), without);
    assert.ok(without.includes(`sort to ${REMASKED_KEY}`) && without.includes(`sorted/${STORED_KEY}.txt`), without);
  });

  test("a run plan (renderChangesPlan): the file line and the summary, plain or remasked; with another key the text is as without one", () => {
    for (const summary of [STORED_KEY, REMASKED_KEY]) {
      const text = renderChangesPlan(changesPlan(STORED_KEY, summary), KEY, catalog);
      assert.ok(heldKeyHidden(text) && text.includes("Add [key] notes."), text);
      assert.equal(text.split("[key]").length - 1, 2, text);
      const without = renderChangesPlan(changesPlan(STORED_KEY, summary), null, catalog);
      assert.equal(renderChangesPlan(changesPlan(STORED_KEY, summary), OTHER, catalog), without);
      // The summary is folded to the terminal's width (quoteModelText): the remasked token stays as the view wrote it.
      assert.ok(without.includes(`Add ${summary}`), without);
    }
  });

  test("the built CLI's plan text and apply's question at a terminal, for a plan run that named the key", async () => {
    const plan = [{ toolCalls: [{ name: "propose_plan", args: { summary: `sort to ${KEY}`, actions: [{ kind: "move", from: "a.txt", to: `sorted/${KEY}.txt` }] } }] }];
    const base = await workspace(ORGANIZE, plan, { "a.txt": "alpha\n" });
    const planned = cli(base, ["run", "--task", "task.json"], null);
    const runId = String(planned.json["runId"]);
    assert.equal(planned.json["reason"], "plan_pending", planned.stdout);
    const shown = cli(base, ["plan", "--task", "task.json", "--run", runId], KEY);
    assert.ok(shown.stdout.includes("sort to [key]") && shown.stdout.includes("sorted/[key].txt") && heldKeyHidden(shown.stdout), shown.stdout);
    const asked: string[] = [];
    let now = Date.now() - 600_000;
    let seed = 53;
    await runApply({
      argv: ["apply", "--task", "task.json", "--run", runId],
      env: { [SECRET_VAR]: INNER, OPENAI_API_KEY: KEY },
      cwd: base,
      readFile: (file: string) => readFile(file, "utf8"),
      isDirectory: async (dir: string) => stat(dir).then((info) => info.isDirectory(), () => false),
      loadEnvFile: () => {},
      locateInWorkspace: (file: string, root: string) => locateInWorkspace(file, root),
      relatePaths: (target: string, root: string) => relateRealPaths(target, root),
      clock: { now: () => (now += 1000) },
      randomBytes: (size: number): Uint8Array => new Uint8Array(size).fill(seed++ % 250),
      cancelSignal: () => ({ signal: new AbortController().signal, dispose: () => {} }),
      ask: async (question: string) => {
        asked.push(question);
        return "n";
      },
      messages: catalog,
    });
    assert.equal(asked.length, 1, JSON.stringify(asked));
    assert.ok((asked[0] ?? "").includes("sort to [key]") && heldKeyHidden(asked[0] ?? ""), asked[0] ?? "no question");
  });
});

/** A run token of `hex` as a later gateway masked it again, its marker that gateway's token of `inner` (made). */
const remaskedToken = (inner: string, hex: string): string => `[[[[CODARYN_SECRET:${inner}]]:${hex}]]`;
const RUN_HEX = ["89abcdef", "01234567"].join("");
const VIEW_HEX = ["0f1e2d3c", "4b5a6978"].join("");

describe("U-342 CK-1·CK-2·CK-3: shownViewText takes each remasked token at its place", () => {
  test("CK-1: a run token of the same hex elsewhere does not open the key beside the remasked one", () => {
    const text = `sort to ${HEAD}${remaskedToken(VIEW_HEX, RUN_HEX)}${TAIL}, see [[CODARYN_SECRET:${RUN_HEX}]]`;
    const shown = shownViewText(text, KEY);
    assert.equal(shown, `sort to [key], see [[CODARYN_SECRET:${RUN_HEX}]]`);
  });

  test("CK-1: one run hex under two view tokens: the key beside the first is [key], the second stays as written", () => {
    const second = remaskedToken(["1a2b3c4d", "5e6f7081"].join(""), RUN_HEX);
    const text = `sort to ${HEAD}${remaskedToken(VIEW_HEX, RUN_HEX)}${TAIL} and ${second}`;
    assert.equal(shownViewText(text, KEY), `sort to [key] and ${second}`);
  });

  test("CK-2: a remasked token whose own text holds a current key is [key], not given back as written", () => {
    // A current key of 16 lower-case hex digits that is the inner token's hex (made).
    const hexKey = VIEW_HEX;
    const text = `sort to ${remaskedToken(hexKey, RUN_HEX)} now`;
    const shown = shownViewText(text, hexKey);
    assert.equal(shown, "sort to [key] now");
    assert.equal(shownViewText(text, OTHER), text, "(라) with another key the token stays as written");
  });

  test("CK-3: many remasked tokens and no key beside them: as written, in one pass", () => {
    const measure = (tokens: number): number => {
      const hex = (n: number): string => n.toString(16).padStart(16, "0");
      const parts: string[] = [];
      for (let i = 0; i < tokens; i += 1) parts.push(`item ${remaskedToken(hex(i + 1), hex(tokens + i + 1))}`);
      const text = parts.join(" ");
      // Warm the same path before taking five samples; assertions are outside the timed region.
      assert.equal(shownViewText(text, KEY), text);
      const times: number[] = [];
      for (let repeat = 0; repeat < 5; repeat += 1) {
        const started = performance.now();
        const shown = shownViewText(text, KEY);
        times.push(performance.now() - started);
        assert.equal(shown, text);
      }
      return Math.min(...times);
    };
    const small = measure(2_500);
    const large = measure(20_000);
    const ratio = large / small;
    console.log(`CK-3 scaling: N=${small.toFixed(3)} ms, 8N=${large.toFixed(3)} ms, ratio=${ratio.toFixed(3)}`);
    // Eight times the input: linear/n-log-n growth has room; quadratic growth approaches sixty-four.
    assert.ok(ratio < 24, `8N/N=${ratio.toFixed(3)} (${small.toFixed(3)} -> ${large.toFixed(3)} ms)`);
  });
});
