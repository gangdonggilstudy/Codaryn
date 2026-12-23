/**
 * display-mask-fix (review display-mask-review-codex4-01 L1, L2):
 * - L1: the GUI's file view and folder listing mask the registered values first (U-335), so a current key
 *   that is not registered (another provider's key under 20 characters) but holds a registered value lost
 *   that value to a token first and was no longer found whole: its rest showed (`gw-local-[token]-x`),
 *   where the code before U-335 showed `[key]` (privacy.md: such keys are hidden on screens). Now such a
 *   key is looked for as the gateway leaves it, and hidden whole.
 * - L2: the records tab parsed a tool call's or a tool result's JSON text one level deep. A JSON document
 *   held in a string of it (a file the run wrote, a command's output) kept its escapes, and a key split
 *   there by an escaped line break (`\n`, two characters) showed its tail. Now such a JSON text is parsed
 *   too (up to three levels), masked, and written again only when something in it was hidden.
 * Made-up values only (key-shaped ones are built from parts); folders in the test's temporary folder.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { createCodarynApp, listRunEventsIn, listWorkspaceDirIn, readWorkspaceTextIn } from "../../../src/app/index.js";
import type { AppCallOutcome, RunEventsPage } from "../../../src/app/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { appEnvironment, setupRun, taskRequest } from "./support.js";

const LF = String.fromCharCode(10);
const BACKSLASH = String.fromCharCode(92);
/** A current key of 19 characters (another provider's, so only in `keys`), not key-like. */
const K19 = ["gw-local-", "2026-", "key-x"].join("");
/** A registered value that is a piece of that key. */
const PART = ["2026-", "key"].join("");
/** A key-shaped current key set only after the run (built from parts). */
const LATE = ["sk-", "ant-", "api03-", "Mn4Bv7Cx1Zl9Kj2Hg5Fd", "Ui8Op2As5Df9Gh3Jk7Lz"].join("");

const dirs: string[] = [];
after(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

async function workspace(files: Readonly<Record<string, string>>): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "codaryn-display-fix-"));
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

async function viewed(text: string, secrets: readonly string[], keys: readonly string[]) {
  const work = await workspace({ "f.txt": text });
  return ok(await readWorkspaceTextIn(source(work, secrets, keys), "f.txt")) as unknown as { text: string; masked: boolean; editable: boolean };
}

describe("display-mask-fix L1: a current key holding a registered value stays hidden whole", () => {
  test("in the file view", async () => {
    const read = await viewed(`k ${K19} end${LF}`, [PART], [K19]);
    assert.deepEqual({ piece: rawPiece(read.text, K19), text: read.text, masked: read.masked, editable: read.editable }, { piece: "", text: `k [key] end${LF}`, masked: true, editable: false });
  });

  test("in the file view, the key split by a zero-width space", async () => {
    const read = await viewed(`k ${K19.slice(0, 9)}​${K19.slice(9)} end${LF}`, [PART], [K19]);
    assert.deepEqual({ piece: rawPiece(read.text, K19), hidden: read.text.includes("[key]") }, { piece: "", hidden: true });
  });

  test("as a listed name", async () => {
    const work = await workspace({ [`${K19}.txt`]: "x" });
    const listed = ok(await listWorkspaceDirIn(source(work, [PART], [K19]), ".", 0, 50)) as unknown as { entries: { shown: string; masked: boolean; name: string | null }[] };
    const [entry] = listed.entries;
    assert.deepEqual({ shown: entry?.shown, masked: entry?.masked, name: entry?.name }, { shown: "[key].txt", masked: true, name: null });
  });

  test("a current key registered itself stays one token (display-mask-order's choice)", async () => {
    const read = await viewed(`k ${K19} end${LF}`, [K19, PART], [K19]);
    assert.match(read.text, /^k \[\[CODARYN_SECRET:[0-9a-f]{16}\]\] end\n$/);
  });

  test("the registered value alone, outside the key, is still a token", async () => {
    const read = await viewed(`v ${PART} and k ${K19}${LF}`, [PART], [K19]);
    assert.match(read.text, /^v \[\[CODARYN_SECRET:[0-9a-f]{16}\]\] and k \[key\]\n$/);
  });
});

/** The records tab of a run whose one step writes `out.md` with `content`, read with `keys` set now. */
async function recordsOf(content: string, keys: readonly string[]): Promise<string> {
  const steps = [{ toolCalls: [{ name: "write_file", args: { path: "out.md", expectedHash: null, change: { kind: "replace_all", content } } }] }, { text: "done" }];
  const base = await setupRun({}, {}, steps);
  const app = createCodarynApp(await appEnvironment(base));
  const started = await app.startRun(taskRequest(base));
  assert.ok(started.ok, JSON.stringify(started));
  await started.handle.done;
  const page = ok(await listRunEventsIn(source(path.join(base, "work"), [], keys), started.handle.runId, 0, 1000, null)) as RunEventsPage;
  const all = JSON.stringify(page.records);
  assert.ok(all.includes("out.md"), "the write is in the records");
  return all;
}

describe("display-mask-fix L2: the records tab parses a JSON text held in a string of a JSON text", () => {
  test("a key split by an escaped line break in a JSON document the run wrote shows no piece", async () => {
    const all = await recordsOf(`{"token":"${LATE.slice(0, 33)}${BACKSLASH}n${LATE.slice(33)}"}${LF}`, [LATE]);
    assert.deepEqual({ piece: rawPiece(all, LATE), hidden: all.includes("[key]") }, { piece: "", hidden: true });
  });

  test("one level deeper (a JSON text in a string of that document) too", async () => {
    const inner = JSON.stringify({ token: `${LATE.slice(0, 33)}${LF}${LATE.slice(33)}` });
    const all = await recordsOf(`${JSON.stringify({ inner })}${LF}`, [LATE]);
    assert.deepEqual({ piece: rawPiece(all, LATE), hidden: all.includes("[key]") }, { piece: "", hidden: true });
  });

  test("a JSON document without a key is given as it was written (spacing and escapes kept)", async () => {
    const content = `{${LF}  "a": 1.50,${LF}  "b": "x${BACKSLASH}u0041 y",${LF}  "c": [true, null]${LF}}${LF}`;
    const all = await recordsOf(content, [LATE]);
    assert.ok(all.includes(JSON.stringify(JSON.stringify(content)).slice(1, -1)), all.slice(0, 3000));
  });
});
