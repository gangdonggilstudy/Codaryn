/**
 * Unit U-335 (mask-order-sweep D4, D8, D9; PM display-mask-order): the exact matches come first (the
 * values the settings register now, the key values set now) and key shapes after, so a registered value
 * or a current key that holds a key shape and other characters (`.`, `!`, a line break) is hidden whole:
 * - D4: the GUI's file view and folder listing masked the registered values only after key values and
 *   key shapes were hidden, so a registered URL with a key in it showed its first part (the password).
 * - D8: the report's last message was folded into rows and its key shapes hidden before the current key
 *   was looked for, so a current key split by a line break showed its pieces.
 * - D9: the GUI's records tab hid keys in a JSON text (where a line break is the two characters `\n`)
 *   before it parsed it, so a key set after the run showed its part after the line break.
 * Made-up values only (key-shaped ones are built from parts); folders in the test's temporary folder.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { createCodarynApp, listRunEventsIn, listWorkspaceDirIn, readWorkspaceTextIn } from "../../../src/app/index.js";
import type { AppCallOutcome, RunEventsPage } from "../../../src/app/index.js";
import type { EngineResult, RunReportOutput } from "../../../src/contracts/index.js";
import { asRawText } from "../../../src/contracts/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { renderReport } from "../../../src/presentation/report.js";
import { appEnvironment, setupRun, taskRequest } from "./support.js";

const LF = String.fromCharCode(10);
const ALNUM = ["Q7w2E9r4T6", "y1U8i3O5p0", "A7s2D9f4G6", "h1J8k3L5z0"].join("");
/** A key shape (built from parts). */
const SHAPE = ["sk-", "ant-", "api03-", ALNUM].join("");
/** A registered value with a key shape inside: a proxy address with a password and a key. */
const URL_VALUE = ["https://ci:", "Hunter2", "Hunter2", "@proxy.internal/v1?key=", SHAPE].join("");
/** A value with a key-shaped middle and other characters around it (`.`, `!`). */
const DOTTED = ["corpgw.", SHAPE, "!Zz9Yx8"].join("");
/** A current key of 19 characters that is not key-like, split by a line break where it is written. */
const K19 = ["gw-local-", "2026-", "key-x"].join("");
/** A key-shaped current key set only after the run, written split by a line break. */
const LATE = ["sk-", "ant-", "api03-", "Mn4Bv7Cx1Zl9Kj2Hg5Fd", "Ui8Op2As5Df9Gh3Jk7Lz"].join("");

const dirs: string[] = [];
after(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

async function workspace(files: Readonly<Record<string, string>>): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "codaryn-u335-"));
  dirs.push(root);
  const work = path.join(root, "work");
  await mkdir(work);
  for (const [name, text] of Object.entries(files)) await writeFile(path.join(work, name), text, "utf8");
  return work;
}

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

function ok<T>(outcome: AppCallOutcome<T>): T {
  assert.equal(outcome.ok, true, JSON.stringify(outcome).slice(0, 2000));
  return (outcome as { output: T }).output;
}

function source(work: string, secrets: readonly string[], keys: readonly string[]) {
  return { workspaceRoot: work, privacy: createPrivacyGateway({ secrets: [...secrets] }), keys: [...keys], protectedPaths: undefined, settingsFiles: [] };
}

describe("U-335 D4: the GUI's file view and folder listing mask the registered values before keys are hidden", () => {
  test("a registered URL that holds a key shape is masked whole in the file view, its password too", async () => {
    const work = await workspace({ "deploy.md": `deploy with ${URL_VALUE} now${LF}` });
    const read = ok(await readWorkspaceTextIn(source(work, [URL_VALUE], []), "deploy.md")) as unknown as { status: string; text: string; masked: boolean; editable: boolean };
    assert.equal(read.status, "opened");
    assert.equal(rawPiece(read.text, URL_VALUE), "", read.text);
    assert.deepEqual([read.masked, read.editable], [true, false]);
  });

  test("a registered value with a key-shaped middle and `.`, `!` is masked whole as a listed name", async () => {
    const work = await workspace({ [`${DOTTED}.txt`]: "x" });
    const listed = ok(await listWorkspaceDirIn(source(work, [DOTTED], []), ".", 0, 50)) as unknown as { status: string; entries: { shown: string; masked: boolean; name: string | null }[] };
    assert.equal(listed.status, "listed");
    assert.equal(listed.entries.length, 1);
    const [entry] = listed.entries;
    assert.equal(rawPiece(entry?.shown ?? "", DOTTED), "", entry?.shown ?? "no entry");
    assert.deepEqual([entry?.masked, entry?.name], [true, null]);
  });

  test("a current key with `.`, `!` around a key shape stays hidden whole in the file view (no registered value)", async () => {
    const work = await workspace({ "keys.txt": `key ${DOTTED} end${LF}` });
    const read = ok(await readWorkspaceTextIn(source(work, [], [DOTTED]), "keys.txt")) as unknown as { text: string };
    assert.equal(read.text, `key [key] end${LF}`);
  });
});

const gateway = createPrivacyGateway({ secrets: [] });
function masked(text: string) {
  const out = gateway.mask(asRawText(text));
  assert.ok(out.ok);
  return out.text;
}
function reportWith(text: string, truncated: boolean): RunReportOutput {
  const result: EngineResult = {
    schemaVersion: 1, kind: "run", runId: "r", taskId: "task", status: "done", reason: "verified", exitCode: 0,
    provider: "scripted", verifiers: [], changes: [], notices: [], journalPath: "journal.jsonl",
    usage: { modelTurns: 1, toolCalls: 0, inputTokens: null, outputTokens: null, durationMs: 1 },
    finalMessage: { text: masked(text), truncated },
  };
  return {
    schemaVersion: 1, kind: "report", runId: "r", status: "complete", exitCode: 0, result,
    journal: {
      taskId: "task", workflow: masked("coding"), provider: "scripted", records: 1,
      limits: { maxModelTurns: 2, maxToolCalls: 3, maxTotalTokens: null, maxDurationMs: 10 },
      modelRequests: 1, deniedToolCalls: 0, repairs: 0, lastRound: [], changes: [], integrityChecks: [], finished: null,
    },
  } as RunReportOutput;
}

describe("U-335 D8: the report's last message hides the current key before it is folded into rows", () => {
  test("a current key split by a line break shows no piece", () => {
    const text = renderReport(reportWith(`token: ${K19.slice(0, 14)}${LF}${K19.slice(14)} done`, false), [K19]);
    assert.ok(text.includes("## The agent's last message"), text);
    assert.equal(rawPiece(text, K19), "", text);
  });

  test("a current key with `.`, `!` around a key shape shows no piece", () => {
    const text = renderReport(reportWith(`use ${DOTTED} please`, false), [DOTTED]);
    assert.equal(rawPiece(text, DOTTED), "", text);
    assert.ok(text.includes("[key]"), text);
  });

  test("the cut note and a recorded [key] stay as they were (privacy.md 5: cut at 2,000, never inside [key])", () => {
    const text = renderReport(reportWith(`start ${K19.slice(0, 14)}${LF}${K19.slice(14)} and the end [key]`, true), [K19]);
    assert.ok(text.includes("(cut: only the first 2000 characters are shown)"), text);
    assert.ok(text.includes("the end [key]"), text);
    assert.equal(rawPiece(text, K19), "", text);
  });
});

describe("U-335 D9: the GUI's records tab parses a JSON text before keys are hidden in it", () => {
  test("a key set after the run, written split by a line break, shows no piece in the records", async () => {
    const content = `a ${LATE.slice(0, 33)}${LF}${LATE.slice(33)} b${LF}`;
    const steps = [{ toolCalls: [{ name: "write_file", args: { path: "out.md", expectedHash: null, change: { kind: "replace_all", content } } }] }, { text: "done" }];
    const base = await setupRun({}, {}, steps);
    const app = createCodarynApp(await appEnvironment(base));
    const started = await app.startRun(taskRequest(base));
    assert.ok(started.ok, JSON.stringify(started));
    await started.handle.done;
    const page = ok(await listRunEventsIn(source(path.join(base, "work"), [], [LATE]), started.handle.runId, 0, 1000, null)) as RunEventsPage;
    const all = JSON.stringify(page.records);
    assert.ok(all.includes("out.md"), "the write is in the records");
    assert.equal(rawPiece(all, LATE), "", all.slice(0, 3000));
  });
});
