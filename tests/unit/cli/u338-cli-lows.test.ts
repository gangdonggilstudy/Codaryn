/**
 * Unit U-338 (PM cli-lows: human-lines-key's apply lines; models-mask-order-review L2): apply's lines for
 * people mask a record's strings with the apply's gate and hide the key values set now before a line is
 * drawn (as run's lines), and `scrub` replaces the longest registered value first, so the API key inside a
 * longer registered value no longer cuts that value into pieces that stay. Made-up values only (key-shaped
 * ones are built from parts); temporary folders; stand-in listers and apply.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, test } from "node:test";

import { scrub } from "../../../src/app/models-command.js";
import type { ApplyDeps, ApplyResult } from "../../../src/contracts/index.js";
import { createHumanOutput } from "../../../src/cli/human/output.js";
import { runModels } from "../../../src/cli/models.js";
import { runApply } from "../../../src/cli/plan-commands.js";
import { locateInWorkspace, relateRealPaths } from "../../../src/cli/security/index.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";

const MAIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "src", "cli", "main.js");
/** A 19-character current key with a key-shaped part after `Wv8.` (another provider's, so not registered). */
const K19 = ["Wv8.", "sk-", "ant-", "abcdefgh"].join("");
/** A registered value with a key-shaped part (as review L2 of changes-mask-review). */
const REG = ["AbCdEfGhIjKl", ".sk-", "ant-", "MnOpQrStUvWx"].join("");
const SECRET_ENV = "U338_SECRET";

const dirs: string[] = [];
after(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

/** The longest piece of `value`, 6 characters or more, that `text` still holds as it is ("" when none). */
function rawPiece(text: string, value: string): string {
  let best = "";
  for (let i = 0; i < value.length; i += 1) {
    for (let j = value.length; j - i > Math.max(5, best.length); j -= 1) {
      if (text.includes(value.slice(i, j))) {
        best = value.slice(i, j);
        break;
      }
    }
  }
  return best;
}

/** base/work, base/script.json, base/task.json (scripted, organize, one move). */
async function movePlan(to: string, secretEnv: readonly string[] = []): Promise<string> {
  const base = await mkdtemp(path.join(tmpdir(), "codaryn-u338-"));
  dirs.push(base);
  await mkdir(path.join(base, "work"));
  await writeFile(path.join(base, "work", "a.txt"), "alpha\n", "utf8");
  const steps = [{ toolCalls: [{ name: "propose_plan", args: { summary: "sort", actions: [{ kind: "move", from: "a.txt", to }] } }] }];
  await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps }), "utf8");
  await writeFile(
    path.join(base, "task.json"),
    JSON.stringify({
      schemaVersion: 1, id: "lows", goal: "g", workflow: "label", workflowRef: "organize", workspaceRoot: "./work",
      model: { provider: "scripted", scriptPath: "./script.json" },
      policy: { commands: [], network: "deny", destructive: "deny", restorePathTokens: false, planActions: ["move"] },
      privacy: { secretEnv: [...secretEnv] },
      limits: { maxModelTurns: 4, maxToolCalls: 8, maxTotalTokens: null, maxDurationMs: 60_000 }, verifiers: [],
    }),
    "utf8",
  );
  return base;
}

/** The built CLI with an environment made here and `extra` variables. */
function cli(base: string, args: readonly string[], extra: Record<string, string>) {
  const env: Record<string, string> = { CODARYN_LANG: "en", APPDATA: base, XDG_CONFIG_HOME: base, TEMP: base, TMP: base, ...extra };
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

describe("U-338: apply's progress lines hide the current key before a path is cut or a key shape hidden", () => {
  test("a move plan's target with a 19-character current key, `.` before a key shape", async () => {
    const base = await movePlan(`sorted/${K19}.txt`);
    const planned = cli(base, ["run", "--task", "task.json"], {});
    const digest = (planned.json["plan"] as { digest?: string } | undefined)?.digest ?? "";
    assert.ok(digest.length > 0, planned.stderr + planned.stdout);
    const applied = cli(base, ["apply", "--task", "task.json", "--run", String(planned.json["runId"]), "--digest", digest.slice(0, 12)], { OPENAI_API_KEY: K19 });
    assert.equal(applied.status, 0, applied.stderr + applied.stdout);
    assert.ok(applied.stderr.includes("[key]"), applied.stderr);
    assert.equal(applied.stderr.includes("Wv8."), false, applied.stderr);
  });
});

describe("U-338: apply's progress lines mask a raw record's strings with the apply's gate first", () => {
  test("a stored move record whose target holds a registered value with a key-shaped part", async () => {
    const base = await movePlan("sorted/a.txt", [SECRET_ENV]);
    const planned = cli(base, ["run", "--task", "task.json"], { [SECRET_ENV]: REG });
    const digest = (planned.json["plan"] as { digest?: string } | undefined)?.digest ?? "";
    assert.ok(digest.length > 0, planned.stderr + planned.stdout);
    const lines: string[] = [];
    const applyPlan = async (deps: ApplyDeps): Promise<ApplyResult> => {
      await deps.journal.append({
        type: "apply_started", schemaVersion: 1, planRunId: deps.planRunId, taskId: deps.taskId, digest: deps.digest,
        approval: deps.approval, actions: 1, maxDurationMs: deps.maxDurationMs, unsafeMoveConsent: null,
      } as Parameters<ApplyDeps["journal"]["append"]>[0]);
      // A raw record (as a command allowed during the run could leave): the registered value as it is.
      await deps.journal.append({ type: "file_moved", index: 0, from: "a.txt", to: `sorted/${REG}.txt`, sha256: "0".repeat(64) } as unknown as Parameters<ApplyDeps["journal"]["append"]>[0]);
      await deps.journal.close();
      return {
        schemaVersion: 1, kind: "apply", runId: deps.runId, planRunId: deps.planRunId, taskId: deps.taskId, digest: deps.digest,
        status: "done", reason: "verified", exitCode: 0, applied: [], verifiers: [],
        usage: { modelTurns: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, durationMs: 0 },
        journalPath: `.codaryn/runs/${deps.runId}/journal.jsonl`, notices: [],
      } as unknown as ApplyResult;
    };
    const catalog = createMessageCatalog("en");
    let now = Date.now() - 600_000;
    let seed = 41;
    const outcome = await runApply({
      argv: ["apply", "--task", "task.json", "--run", String(planned.json["runId"]), "--digest", digest.slice(0, 12)],
      env: { [SECRET_ENV]: REG },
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
      messages: catalog,
      human: createHumanOutput(catalog),
      writeProgress: (line: string) => lines.push(line),
    } as unknown as Parameters<typeof runApply>[0]);
    assert.ok("output" in outcome, JSON.stringify(outcome));
    const text = lines.join("");
    assert.ok(text.includes("sorted/"), text);
    assert.equal(rawPiece(text, REG), "", text);
  });
});

describe("U-338 (review L1): the fields the lines are drawn by stay as recorded; the last mask hides the value", () => {
  test("a registered value that is a reason (`verified`): the summary's heading, its advice and the finished line are drawn", async () => {
    const base = await movePlan("sorted/a.txt", [SECRET_ENV]);
    const reason = ["veri", "fied"].join("");
    const planned = cli(base, ["run", "--task", "task.json"], { [SECRET_ENV]: reason });
    const digest = (planned.json["plan"] as { digest?: string } | undefined)?.digest ?? "";
    assert.ok(digest.length > 0, planned.stderr + planned.stdout);
    const lines: string[] = [];
    const applyPlan = async (deps: ApplyDeps): Promise<ApplyResult> => {
      await deps.journal.append({
        type: "apply_started", schemaVersion: 1, planRunId: deps.planRunId, taskId: deps.taskId, digest: deps.digest,
        approval: deps.approval, actions: 1, maxDurationMs: deps.maxDurationMs, unsafeMoveConsent: null,
      } as Parameters<ApplyDeps["journal"]["append"]>[0]);
      await deps.journal.append({ type: "file_moved", index: 0, from: "a.txt", to: "sorted/a.txt", sha256: "0".repeat(64) } as unknown as Parameters<ApplyDeps["journal"]["append"]>[0]);
      await deps.journal.append({ type: "run_finished", status: "done", reason } as unknown as Parameters<ApplyDeps["journal"]["append"]>[0]);
      await deps.journal.close();
      return {
        schemaVersion: 1, kind: "apply", runId: deps.runId, planRunId: deps.planRunId, taskId: deps.taskId, digest: deps.digest,
        status: "done", reason, exitCode: 0,
        applied: [{ index: 0, action: { kind: "move", from: "a.txt", to: "sorted/a.txt" } }], verifiers: [],
        usage: { modelTurns: 0, toolCalls: 0, inputTokens: 0, outputTokens: 0, durationMs: 0 },
        journalPath: `.codaryn/runs/${deps.runId}/journal.jsonl`, notices: [],
      } as unknown as ApplyResult;
    };
    const catalog = createMessageCatalog("en");
    let now = Date.now() - 600_000;
    let seed = 43;
    const outcome = await runApply({
      argv: ["apply", "--task", "task.json", "--run", String(planned.json["runId"]), "--digest", digest.slice(0, 12)],
      env: { [SECRET_ENV]: reason },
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
      messages: catalog,
      human: createHumanOutput(catalog),
      writeProgress: (line: string) => lines.push(line),
    } as unknown as Parameters<typeof runApply>[0]);
    assert.ok("output" in outcome, JSON.stringify(outcome));
    const text = lines.join("");
    const token = String.raw`\[\[CODARYN_SECRET:[0-9a-f]{16}\]\]`;
    assert.match(text, new RegExp(String.raw`── Result: done — every configured check passed \(done/${token}\) ──`), text);
    assert.ok(text.includes("Read the report, and revert if needed."), text);
    assert.match(text, new RegExp(String.raw`finished — done \(${token}\)`), text);
    assert.ok(text.includes("sorted/a.txt"), text);
    assert.equal(text.includes(reason), false, text);
  });
});

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const made = (length: number, step: number, start: number): string =>
  Array.from({ length }, (_, i) => ALPHABET[(i * step + start) % ALPHABET.length]).join("");
const CURRENT = ["synthetic", "lows", "text", made(10, 7, 2)].join("-");
/** A registered value (the variables file) that holds the API key: "Bearer-<key>-<tail>". */
const AROUND = ["Bearer", CURRENT, made(9, 5, 3)].join("-");

describe("U-338 (models L2): scrub replaces the longest registered value first", () => {
  test("the API key inside a longer registered value: the longer value goes whole", () => {
    assert.equal(scrub(`x ${AROUND} y`, [CURRENT, AROUND]), "x [secret] y");
  });

  test("values that do not hold each other are replaced as before, whatever their order", () => {
    const a = made(12, 3, 1);
    const b = made(16, 5, 4);
    assert.equal(scrub(`${a} and ${b}`, [a, b]), "[secret] and [secret]");
    assert.equal(scrub(`${a} and ${b}`, [b, a]), "[secret] and [secret]");
  });

  test("codaryn models: a listed name with the variables file's value that holds the API key", async () => {
    const env: Record<string, string> = { ANTHROPIC_API_KEY: CURRENT };
    const outcome = await runModels({
      argv: ["models", "--vars-file", "vars.env"],
      env,
      cwd: "D:/synthetic-u338",
      readFile: async () => "",
      loadEnvFile: () => {
        Object.assign(env, { U338_TOKEN: AROUND });
      },
      listModels: async () => ({ ok: true, models: [{ id: "model-a", displayName: `Team ${AROUND}`, createdAt: null, maxInputTokens: null, maxOutputTokens: null }] }),
    });
    assert.ok("text" in outcome, JSON.stringify(outcome));
    assert.equal(rawPiece(outcome.text, AROUND), "", outcome.text);
    assert.ok(outcome.text.includes("Team [secret]"), outcome.text);
  });
});
