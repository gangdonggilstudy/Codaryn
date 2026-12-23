/**
 * mask-fp-cost (PM: the key piece rules are for outputs a cut made, output-key-pieces review L-2): the GUI
 * file view and the listed names show a workspace file as written, so `…` there is the person's own text
 * and `[key]` followed by more is no key-shape step's form. Those rules made such a file read-only when a
 * current key happened to begin with the characters before `…`. They stay for the records tab and the
 * report. Made-up values put together from parts; temporary folders and a scripted model.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { createCodarynApp, listRunEventsIn, listWorkspaceDirIn, readWorkspaceTextIn } from "../../../src/app/index.js";
import type { AppCallOutcome, RunEventsPage } from "../../../src/app/index.js";
import type { EngineResult, MaskedText, RunReportOutput } from "../../../src/contracts/index.js";
import { renderReport } from "../../../src/presentation/report.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { appEnvironment, setupRun, taskRequest } from "./support.js";

const LF = String.fromCharCode(10);
/** A made-up 18-character hex current key (another provider's: only in `keys`). */
const HEX = ["3fa9", "c27d", "81e0", "b45f", "6a"].join("");
/** A made-up current key built of words. */
const WORDY = ["your", "api", "key", "here", "x1"].join("-");
/** A made-up 19-character value whose first 15 characters have a key shape. */
const SHAPED = ["sk", "-ant-", "AbCd1234", ".Zq9"].join("");

const dirs: string[] = [];
after(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

function ok<T>(outcome: AppCallOutcome<T>): T {
  assert.equal(outcome.ok, true, JSON.stringify(outcome).slice(0, 2000));
  return (outcome as { output: T }).output;
}

async function work(files: Readonly<Record<string, string>>): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "codaryn-mask-fp-"));
  dirs.push(root);
  const dir = path.join(root, "work");
  await mkdir(dir);
  for (const [name, text] of Object.entries(files)) await writeFile(path.join(dir, name), text, "utf8");
  return dir;
}

const source = (dir: string, keys: readonly string[]) => ({ workspaceRoot: dir, privacy: createPrivacyGateway({ secrets: [] }), keys: [...keys], protectedPaths: undefined, settingsFiles: [] });

describe("the file view shows a file as written: no piece rule, no key-shape form", () => {
  for (const [name, key, text] of [
    ["a hex key's first characters before `…`", HEX, `hash ${HEX.slice(0, 4)}… and more${LF}`],
    ["a word-built key's first characters before `…`", WORDY, `see your-… for it${LF}`],
    ["`[key]` and a key's tail written in the file", SHAPED, `note [key].Zq9 here${LF}`],
  ] as const) {
    test(`${name}: shown as written and editable`, async () => {
      const dir = await work({ "f.txt": text });
      const read = ok(await readWorkspaceTextIn(source(dir, [key]), "f.txt")) as unknown as { text: string; masked: boolean; editable: boolean };
      assert.deepEqual({ text: read.text, masked: read.masked, editable: read.editable }, { text, masked: false, editable: true });
    });
  }

  test("a listed name holding a key's first characters before `…` is shown and can be opened", async () => {
    const dir = await work({ [`${HEX.slice(0, 4)}….txt`]: "x" });
    const listed = ok(await listWorkspaceDirIn(source(dir, [HEX]), ".", 0, 50)) as unknown as { entries: { shown: string; masked: boolean; name: string | null }[] };
    const [entry] = listed.entries;
    assert.deepEqual({ shown: entry?.shown, masked: entry?.masked }, { shown: `${HEX.slice(0, 4)}….txt`, masked: false });
  });

  test("a whole key in the file is still `[key]` and makes it read-only", async () => {
    const dir = await work({ "f.txt": `k ${HEX} end${LF}` });
    const read = ok(await readWorkspaceTextIn(source(dir, [HEX]), "f.txt")) as unknown as { text: string; masked: boolean; editable: boolean };
    assert.deepEqual({ text: read.text, masked: read.masked, editable: read.editable }, { text: `k [key] end${LF}`, masked: true, editable: false });
  });
});

describe("the piece rules stay for outputs a cut made", () => {
  test("the records tab still hides a key's first characters before `…`", async () => {
    const steps = [{ toolCalls: [{ name: "write_file", args: { path: "out.md", expectedHash: null, change: { kind: "replace_all", content: `hash ${HEX.slice(0, 4)}… end` } } }] }, { text: "done" }];
    const base = await setupRun({}, {}, steps);
    const app = createCodarynApp(await appEnvironment(base));
    const started = await app.startRun(taskRequest(base));
    assert.ok(started.ok, JSON.stringify(started));
    await started.handle.done;
    const page = ok(await listRunEventsIn({ workspaceRoot: path.join(base, "work"), privacy: createPrivacyGateway({ secrets: [] }), keys: [HEX] }, started.handle.runId, 0, 1000, null)) as RunEventsPage;
    const all = JSON.stringify(page.records);
    assert.ok(all.includes("hash [key]… end"), all.slice(0, 400));
  });

  test("the report still hides it in a verifier's evidence", () => {
    const result = {
      schemaVersion: 1, kind: "run", runId: "r", taskId: "task", status: "failed", reason: "verifier_failed", exitCode: 1,
      provider: "scripted", verifiers: [{ id: "v", kind: "file_rules", outcome: "fail", evidence: `item "${HEX.slice(0, 4)}…" missing`, checked: ["c"], limits: [] }],
      changes: [], notices: [], journalPath: "journal.jsonl", usage: { modelTurns: 1, toolCalls: 0, inputTokens: null, outputTokens: null, durationMs: 1 },
    } as unknown as EngineResult;
    const report = {
      schemaVersion: 1, kind: "report", runId: "r", status: "complete", exitCode: 1, result,
      journal: { taskId: "task", workflow: "coding" as MaskedText, provider: "scripted", records: 1, limits: { maxModelTurns: 2, maxToolCalls: 3, maxTotalTokens: null, maxDurationMs: 10 }, modelRequests: 1, deniedToolCalls: 0, repairs: 0, lastRound: [], changes: [], integrityChecks: [], finished: null },
    } as unknown as RunReportOutput;
    const text = renderReport(report, [HEX]);
    assert.ok(text.includes('item "[key]…" missing'), text.slice(-500));
  });
});
