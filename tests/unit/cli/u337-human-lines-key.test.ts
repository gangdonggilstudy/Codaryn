/**
 * Unit U-337 (mask-order-sweep D7, changes-mask-review L1 and L2; PM human-lines-key): the CLI's lines
 * for people hide the key values set now (and, where the run's gate is at hand, mask the registered
 * values) in the record's strings before a line is drawn, so a path cut at 200 characters, a control or
 * format character replaced by `?`, or a key shape hidden first cannot leave a piece of such a value:
 * - D7: run's progress lines and end summary (createRunDisplay), revert's summary and apply's progress
 *   lines (main's renderer) hid the current key only on the finished line.
 * - L1: finalLine's key-shape step skipped control characters but not format characters (a zero-width
 *   space), so a key shape split by one became "[key]" and a piece.
 * - L2: progress lines cut a path (shownPath) before the run's gate masked the line.
 * Made-up values only (key-shaped ones are built from parts); temporary folders.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, test } from "node:test";

import { finalLine, hideKeysAcrossControls } from "../../../src/app/input/format.js";
import type { EngineResult, JournalEvent, MaskedText } from "../../../src/contracts/index.js";
import { createHumanOutput } from "../../../src/cli/human/output.js";
import { englishProgressLines, maskedStrings, writeProgressLines } from "../../../src/cli/progress.js";
import { createRunDisplay } from "../../../src/cli/run.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";

const MAIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "src", "cli", "main.js");
const ALNUM = ["Q7w2E9r4T6", "y1U8i3O5p0", "A7s2D9f4G6", "h1J8k3L5z0"].join("");
/** A key shape (built from parts). */
const SHAPE = ["sk-", "ant-", "api03-", ALNUM].join("");
/** A current key of 16 characters (another provider's, so not registered). */
const K16 = ["Kp4vXr", "9tLm2Q", "wZ7n"].join("");
/** A current key of 18 characters that is not key-like. */
const K18 = ["mylocal", "proxy", "secret"].join("");
/** A current key with a key-shaped middle and `.`, `!` around it. */
const DOTTED = ["corpgw.", SHAPE, "!Zz9Yx8"].join("");
/** A registered value with a key-shaped part (review L2's form). */
const REG = ["AbCdEfGhIjKl", ".sk-", "ant-", "MnOpQrStUvWx"].join("");
const RLO = String.fromCharCode(0x202e);
const ZWSP = String.fromCharCode(0x200b);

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

/** A run display as the CLI makes it, with `env` as the command's environment; its stderr lines are collected. */
function display(env: Record<string, string>, secrets: readonly string[], withRenderer: boolean) {
  const lines: string[] = [];
  const catalog = createMessageCatalog("en");
  const io = {
    env,
    writeProgress: (line: string) => lines.push(line),
    ...(withRenderer ? { human: () => ({ output: createHumanOutput(catalog), messages: catalog }) } : {}),
  };
  const notes = { configLanguage: null, configDefault: null, deniedToolCalls: 0, deniedCommandCalls: 0 };
  const shown = createRunDisplay(
    io as unknown as Parameters<typeof createRunDisplay>[0],
    { quiet: false, input: { kind: "task" }, profile: null } as unknown as Parameters<typeof createRunDisplay>[1],
    notes as unknown as Parameters<typeof createRunDisplay>[2],
    null,
  );
  shown.ready(createPrivacyGateway({ secrets: [...secrets] }));
  return { lines, shown };
}

const fileChanged = (p: string) => ({ type: "file_changed", seq: 2, runId: "20261223T120000Z-0a1b2c3d", at: "2026-12-23T12:00:00.000Z", callId: "c1", path: p, previousHash: null, newHash: "0".repeat(64), created: true });
const deepPath = (value: string) => `out/${"d/".repeat(94)}${value}.md`;

function progress(env: Record<string, string>, p: string, secrets: readonly string[] = [], withRenderer = true): string {
  const { lines, shown } = display(env, secrets, withRenderer);
  (shown.observer.onStoredRecord as (record: unknown) => void)(fileChanged(p));
  return lines.join("");
}

describe("U-337 D7: run's progress lines hide the current key before the path is cut, cleaned or shape-hidden", () => {
  test("a 16-character key that the 200-character cut would split", () => {
    // Folders after the key keep the line over 200 characters once the key is "[key]", so it is still cut.
    const p = `${deepPath(K16).slice(0, -3)}/${"tail/".repeat(4)}x.md`;
    assert.equal(p.indexOf(K16), 192);
    const text = progress({ OPENAI_API_KEY: K16 }, p);
    assert.ok(text.includes("..."), text);
    assert.equal(rawPiece(text, K16), "", text);
  });

  test("a key that is not key-like, split by U+202E (replaced by ? when the line is cleaned)", () => {
    const text = progress({ OPENAI_API_KEY: K18 }, `docs/${K18.slice(0, 12)}${RLO}${K18.slice(12)}.txt`);
    assert.equal(rawPiece(text, K18), "", text);
  });

  test("a key with `.`, `!` around a key shape", () => {
    const text = progress({ OPENAI_API_KEY: DOTTED }, `docs/${DOTTED}.txt`);
    assert.equal(rawPiece(text, DOTTED), "", text);
    assert.ok(text.includes("[key]"), text);
  });

  test("the English lines (no renderer) too", () => {
    const text = progress({ OPENAI_API_KEY: K16 }, deepPath(K16), [], false);
    assert.equal(rawPiece(text, K16), "", text);
  });
});

describe("U-337 L2: progress lines mask a raw record's strings with the run's gate before the path is drawn", () => {
  test("a registered value with a key-shaped part in a raw record path (renderer)", () => {
    const text = progress({}, `notes/${REG}.md`, [REG]);
    assert.equal(rawPiece(text, REG), "", text);
  });

  test("the same with the English lines", () => {
    const text = progress({}, `notes/${REG}.md`, [REG], false);
    assert.equal(rawPiece(text, REG), "", text);
  });
});

describe("U-337 D7: run's end summary hides the current key before its paths are cut", () => {
  test("a changed file whose 16-character key the cut would split", () => {
    const { lines, shown } = display({ OPENAI_API_KEY: K16 }, [], true);
    const usage = { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 1 };
    const result = {
      schemaVersion: 1, kind: "run", runId: "20261223T120000Z-0a1b2c3d", taskId: "t", status: "done", reason: "verified", exitCode: 0, provider: "scripted",
      verifiers: [], changes: [{ path: deepPath(K16) as MaskedText, created: true }], usage, journalPath: "journal.jsonl", notices: [],
    } as unknown as EngineResult;
    shown.finish({ kind: "ended", result, modelNotFound: false } as unknown as Parameters<typeof shown.finish>[0]);
    const text = lines.join("");
    assert.ok(text.length > 0, "a summary was written");
    assert.equal(rawPiece(text, K16), "", text);
  });
});

describe("U-337 L1: finalLine finds a key shape split by a format character", () => {
  test("a zero-width space inside a key shape: hidden whole, no piece", () => {
    const split = `${SHAPE.slice(0, 33)}${ZWSP}${SHAPE.slice(33)}`;
    const line = finalLine(`key ${split} end`);
    assert.equal(rawPiece(line, SHAPE), "", line);
    assert.equal(line, "key [key] end");
  });

  test("a text without a key shape is as before (format characters still shown as cleaned)", () => {
    const text = `plain ${ZWSP}words and${RLO} more`;
    assert.equal(finalLine(text), `plain ${ZWSP}words and? more`);
  });
});

/** base/work, base/script.json, base/task.json (scripted). */
async function workspace(task: Record<string, unknown>, steps: readonly unknown[], files: Record<string, string> = {}): Promise<string> {
  const base = await mkdtemp(path.join(tmpdir(), "codaryn-u337-"));
  dirs.push(base);
  await mkdir(path.join(base, "work"));
  for (const [name, content] of Object.entries(files)) await writeFile(path.join(base, "work", name), content, "utf8");
  await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps }), "utf8");
  const policy = { commands: [], network: "deny", destructive: "deny", restorePathTokens: false };
  await writeFile(
    path.join(base, "task.json"),
    JSON.stringify({
      schemaVersion: 1, id: "hlk", goal: "g", workflow: "label", workspaceRoot: "./work",
      model: { provider: "scripted", scriptPath: "./script.json" }, policy, privacy: { secretEnv: [] },
      limits: { maxModelTurns: 4, maxToolCalls: 8, maxTotalTokens: null, maxDurationMs: 60_000 }, verifiers: [], ...task,
    }),
    "utf8",
  );
  return base;
}

/** The built CLI with an environment made here; `key` (when given) as OPENAI_API_KEY. */
function cli(base: string, args: readonly string[], key: string | null) {
  const env: Record<string, string> = { CODARYN_LANG: "en", APPDATA: base, XDG_CONFIG_HOME: base, TEMP: base, TMP: base };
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

describe("U-337 D7: main's renderer gets the key values hidden first (revert's summary, apply's progress)", () => {
  test("revert: a reverted path with a key-shaped current key and `.`, `!` around it", async () => {
    const write = { toolCalls: [{ name: "write_file", args: { path: `${DOTTED}.md`, expectedHash: null, change: { kind: "replace_all", content: "x\n" } } }] };
    const base = await workspace({}, [write, { text: "done" }]);
    const ran = cli(base, ["run", "--task", "task.json"], null);
    assert.ok(ran.stderr.includes("created "), ran.stderr + ran.stdout);
    const reverted = cli(base, ["revert", "--workspace", "work", "--run", "latest"], DOTTED);
    assert.equal(reverted.status, 0, reverted.stderr + reverted.stdout);
    assert.ok(reverted.stderr.length > 0, "a summary on stderr");
    assert.equal(rawPiece(reverted.stderr, DOTTED), "", reverted.stderr);
  });

  test("apply: a move plan's target with a 19-character current key, `.` before a key shape (not registered)", async () => {
    // Under 20 characters another provider's key is not registered (DR-34 (b)), so the plan run and the
    // apply mask the plan's paths alike; only the key hiding of the lines for people meets it.
    const k19 = ["Wv8.", "sk-", "ant-", "abcdefgh"].join("");
    assert.equal(k19.length, 19);
    const organize = { workflowRef: "organize", policy: { commands: [], network: "deny", destructive: "deny", restorePathTokens: false, planActions: ["move"] } };
    const plan = { toolCalls: [{ name: "propose_plan", args: { summary: "sort", actions: [{ kind: "move", from: "a.txt", to: `sorted/${k19}.txt` }] } }] };
    const base = await workspace(organize, [plan], { "a.txt": "alpha\n" });
    const planned = cli(base, ["run", "--task", "task.json"], null);
    const digest = (planned.json["plan"] as { digest?: string } | undefined)?.digest ?? "";
    assert.ok(digest.length > 0, planned.stderr + planned.stdout);
    const applied = cli(base, ["apply", "--task", "task.json", "--run", String(planned.json["runId"]), "--digest", digest.slice(0, 12)], k19);
    assert.equal(applied.status, 0, applied.stderr + applied.stdout);
    assert.ok(applied.stderr.includes("[key]"), applied.stderr);
    assert.equal(applied.stderr.includes("Wv8."), false, applied.stderr);
    // human-lines-fix (review: applySummary untested): the end summary's move line, apart from the progress line.
    const summaryMoves = applied.stderr.split("\n").filter((line) => line.startsWith("  ") && line.includes("→"));
    assert.ok(summaryMoves.length > 0, applied.stderr);
    assert.ok(summaryMoves.every((line) => line.includes("[key]")), applied.stderr);
  });
});

// human-lines-fix (review of human-lines-key: L-1, L-4, L-5 and the untested cases).
const OPENAI_SHAPE = ["sk-", "proj-", ALNUM.slice(0, 24)].join("");
const CONTROLS: readonly (readonly [string, string])[] = [["CR", "\r"], ["LF", "\n"], ["TAB", "\t"], ["ESC", "\u001b"]];

describe("U-337 fix L-1: a format character before an OpenAI key shape keeps the word start the shape needs", () => {
  test("x, a zero-width space, then an OpenAI key shape: hidden in finalLine and hideKeysAcrossControls", () => {
    const text = `x${ZWSP}${OPENAI_SHAPE} end`;
    const line = finalLine(text);
    assert.equal(rawPiece(line, OPENAI_SHAPE), "", line);
    assert.ok(line.includes("[key]"), line);
    assert.equal(rawPiece(hideKeysAcrossControls(text), OPENAI_SHAPE), "", hideKeysAcrossControls(text));
  });

  test("a zero-width space inside the OpenAI key shape: hidden whole", () => {
    const text = `see ${OPENAI_SHAPE.slice(0, 14)}${ZWSP}${OPENAI_SHAPE.slice(14)} end`;
    assert.equal(rawPiece(finalLine(text), OPENAI_SHAPE), "", finalLine(text));
  });
});

describe("U-337 fix: a current key split by CR, LF, TAB or ESC in a path stays hidden in run's progress line", () => {
  for (const [name, char] of CONTROLS) {
    test(`split by ${name}`, () => {
      const text = progress({ OPENAI_API_KEY: K18 }, `docs/${K18.slice(0, 9)}${char}${K18.slice(9)}.txt`);
      assert.equal(rawPiece(text, K18), "", text);
    });
  }
});

describe("U-337 fix L-4: run's end summary masks the result's strings with the run's gate first", () => {
  test("a raw changed path that holds a registered value with a key-shaped part", () => {
    const { lines, shown } = display({}, [REG], true);
    const usage = { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 1 };
    const result = {
      schemaVersion: 1, kind: "run", runId: "20261224T120000Z-0a1b2c3d", taskId: "t", status: "done", reason: "verified", exitCode: 0, provider: "scripted",
      verifiers: [], changes: [{ path: `notes/${REG}.md` as MaskedText, created: true }], usage, journalPath: "journal.jsonl", notices: [],
    } as unknown as EngineResult;
    shown.finish({ kind: "ended", result, modelNotFound: false } as unknown as Parameters<typeof shown.finish>[0]);
    const text = lines.join("");
    assert.ok(text.includes("notes/"), text);
    assert.equal(rawPiece(text, REG), "", text);
  });
});

describe("U-337 fix: the gate's refusal leaves the line out", () => {
  test("maskedStrings gives null when one string cannot be masked", () => {
    const mask = (text: string) => (text.includes("refused") ? null : (text as MaskedText));
    assert.equal(maskedStrings({ a: "fine", b: { c: ["refused here"] } }, mask), null);
    assert.deepEqual(maskedStrings({ a: "fine", b: { c: ["also fine"] } }, mask), { a: "fine", b: { c: ["also fine"] } });
  });

  test("writeProgressLines writes nothing for a record whose path cannot be masked", () => {
    const written: string[] = [];
    const mask = (text: string) => (text.includes("refused") ? null : (text as MaskedText));
    writeProgressLines(fileChanged("docs/refused.md") as unknown as JournalEvent, mask, (line) => written.push(line), englishProgressLines());
    writeProgressLines(fileChanged("docs/fine.md") as unknown as JournalEvent, mask, (line) => written.push(line), englishProgressLines());
    assert.deepEqual(written.length, 1, written.join(""));
    assert.ok(written[0]?.includes("docs/fine.md"), written.join(""));
  });
});

describe("U-337 fix L-5: the gate does not walk text no progress line draws", () => {
  const BIG = "z".repeat(200_000);
  const envelope = { seq: 3, runId: "20261224T120000Z-0a1b2c3d", at: "2026-12-24T12:00:00.000Z" };
  const records = [
    { ...envelope, type: "model_request", turn: 2, system: null, newMessages: [{ role: "user", content: [{ type: "text", text: BIG }] }] },
    { ...envelope, type: "model_response", turn: 2, stop: "end_turn", text: BIG, toolCalls: [], usage: null },
    { ...envelope, type: "tool_result", result: { callId: "c1", tool: "read_file", ok: true, content: BIG } },
    { ...envelope, type: "tool_result", result: { callId: "c2", tool: "write_file", ok: false, errorCode: "path_refused", content: BIG } },
  ];
  for (const record of records) {
    const label = `${record.type}${"result" in record ? ` (${(record.result as { tool: string }).tool})` : ""}`;
    test(`${label}: the gate sees no string longer than 1,000 characters, and the lines are as before`, () => {
      let longest = 0;
      const mask = (text: string) => {
        longest = Math.max(longest, text.length);
        return text as MaskedText;
      };
      const written: string[] = [];
      writeProgressLines(record as unknown as JournalEvent, mask, (line) => written.push(line), englishProgressLines());
      assert.ok(longest <= 1000, `the gate saw ${longest} characters`);
      assert.equal(written.join("").includes("zzzzzzzz"), false, written.join(""));
    });
  }
});

// human-lines-judged (review of human-lines-fix: M1, L1, L2).
function drawRun(secrets: readonly string[], env: Record<string, string> = {}): string {
  const { lines, shown } = display(env, secrets, true);
  const envelope = { runId: "20261224T120000Z-0a1b2c3d", at: "2026-12-24T12:00:00.000Z" };
  const verifier = { id: "v1", kind: "command", outcome: "pass", evidence: "all good" as MaskedText, checked: ["the build" as MaskedText], limits: [] };
  (shown.observer.onStoredRecord as (record: unknown) => void)({ ...envelope, seq: 5, type: "verifier_result", result: verifier });
  (shown.observer.onStoredRecord as (record: unknown) => void)({ ...envelope, seq: 6, type: "run_finished", status: "done", reason: "verified" });
  const usage = { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 1 };
  const result = {
    schemaVersion: 1, kind: "run", runId: envelope.runId, taskId: "t", status: "done", reason: "verified", exitCode: 0, provider: "scripted",
    verifiers: [verifier], changes: [], usage, journalPath: "journal.jsonl", notices: [],
  } as unknown as EngineResult;
  shown.finish({ kind: "ended", result, modelNotFound: false } as unknown as Parameters<typeof shown.finish>[0]);
  return lines.join("");
}

describe("U-337 judged fields (review M1): a registered value that is a word the renderer judges changes no line", () => {
  const plain = drawRun([]);
  for (const word of ["pass", "verified", "done"]) {
    test(`registered value "${word}": the same lines, the checks counted, a heading`, () => {
      const text = drawRun([word]);
      assert.equal(text.split("\n").length, plain.split("\n").length, `${text}\n---\n${plain}`);
      assert.ok(text.includes("1 of 1"), text);
      assert.equal(text.includes("── ? ("), false, text);
    });
  }
});

describe("U-337 judged (review L1): run's summary counts changed files by their paths before keys are hidden", () => {
  test("two files named after two current keys and one more: Files changed: 3", () => {
    const keyA = ["Kp4vXr", "9tLm2Q", "wZ7nAa"].join("");
    const keyB = ["Hb3cYt", "8sKm1P", "vX6mBb"].join("");
    const { lines, shown } = display({ ANTHROPIC_API_KEY: keyA, OPENAI_API_KEY: keyB }, [], true);
    const usage = { modelTurns: 1, toolCalls: 3, inputTokens: null, outputTokens: null, durationMs: 1 };
    const result = {
      schemaVersion: 1, kind: "run", runId: "20261224T120000Z-0a1b2c3d", taskId: "t", status: "done", reason: "verified", exitCode: 0, provider: "scripted", verifiers: [],
      changes: [{ path: `out/${keyA}.md`, created: true }, { path: `out/${keyB}.md`, created: true }, { path: "out/plain.md", created: true }], usage, journalPath: "journal.jsonl", notices: [],
    } as unknown as EngineResult;
    shown.finish({ kind: "ended", result, modelNotFound: false } as unknown as Parameters<typeof shown.finish>[0]);
    const text = lines.join("");
    assert.ok(text.includes("Files changed: 3"), text);
    assert.equal(rawPiece(text, keyA) + rawPiece(text, keyB), "", text);
  });
});

describe("U-337 judged (review L2): the terminal's permission question hides the current key before it is cleaned", () => {
  for (const [name, char] of [["BEL", "\u0007"], ["ESC", "\u001b"], ["CR", "\r"]] as const) {
    test(`an executable name with an 18-character key split by ${name}`, async () => {
      const asked: string[] = [];
      const catalog = createMessageCatalog("en");
      const io = {
        env: { OPENAI_API_KEY: K18 },
        writeProgress: () => {},
        ask: async (question: string) => {
          asked.push(question);
          return null;
        },
        human: () => ({ output: createHumanOutput(catalog), messages: catalog }),
      };
      const notes = { configLanguage: null, configDefault: null, deniedToolCalls: 0, deniedCommandCalls: 0 };
      const shown = createRunDisplay(
        io as unknown as Parameters<typeof createRunDisplay>[0],
        { quiet: false, input: { kind: "task" }, profile: null } as unknown as Parameters<typeof createRunDisplay>[1],
        notes as unknown as Parameters<typeof createRunDisplay>[2],
        null,
      );
      shown.ready(createPrivacyGateway({ secrets: [] }));
      const request = { kind: "permission", id: "q1", callId: "c1", tool: "run_command", permission: "command", subject: `${K18.slice(0, 9)}${char}${K18.slice(9)}`, argumentCount: 1 };
      await (shown.observer.confirm as (request: unknown, signal: AbortSignal) => Promise<unknown>)(request, new AbortController().signal);
      assert.equal(asked.length, 1);
      assert.equal(rawPiece(asked[0] ?? "", K18), "", asked[0] ?? "no question");
    });
  }
});
