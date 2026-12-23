/**
 * report-runs-spans (shared-spans review, the outputs past its four): `report` shows a run's records,
 * which the run masked already: a registered value is the run's token there. The current keys and key
 * shapes were hidden after, in a step of their own (hideKeys), so a current key holding a registered value
 * showed its pieces around the token, a key shape holding one showed its rest after `[key]` and the
 * token, and a token touching a key showed as the token beside `[key]`. Now they are found in one pass
 * with the records' tokens (maskAndHide): each such run is one `[key]`, in the Markdown and the JSON of
 * the CLI and of the app alike. A token and a key apart keep their own marks.
 * Made-up values put together from parts; temporary folders and a scripted model; the keys are set
 * only when the report is made (set during the run, the run would register them).
 */

import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, test } from "node:test";
import { ANTHROPIC_API_KEY_ENV, OPENAI_API_KEY_ENV, RESULT_FILE_NAME } from "../../../src/contracts/index.js";
import { runReport } from "../../../src/cli/report.js";
import { listRuns } from "../../../src/store/index.js";
import { createCodarynApp } from "../../../src/app/index.js";
import { shownRecordText } from "../../../src/presentation/report-core.js";
import { FAKE_SECRET, WRITE_NOTES, appEnvironment, setupRun, taskRequest } from "./support.js";

const TOKEN = /\[\[CODARYN_SECRET:[0-9a-f]{16}\]\]/;
/** A current key (not registered, not key-shaped) holding the registered value. */
const HOLDING = ["gw", "local", FAKE_SECRET, "xYz9"].join("-");
/** A current key of its own, written right after the registered value. */
const TOUCHING = ["Mn3b", "Vc8x", "Lk5j", "Hg2f", "Zz"].join("");
const KEY_HEAD = ["sk", "-ant-", "api03-"].join("");
const SHAPE_TAIL = ["Tail", "7788", "9900", "QqRr", "SsTt"].join("");

async function reportedRun(): Promise<{ base: string; workspace: string; runId: string; env: Record<string, string> }> {
  const final = `k ${HOLDING} end. t ${FAKE_SECRET}${TOUCHING} end.`;
  const base = await setupRun({}, {}, [WRITE_NOTES, { text: final }]);
  const started = await createCodarynApp(await appEnvironment(base)).startRun(taskRequest(base));
  assert.ok(started.ok, JSON.stringify(started));
  await started.handle.done;
  const workspace = path.join(base, "work");
  const runId = started.handle.runId;
  // The run's token for the registered value, from its own final message; a key shape holding it and a
  // token and a key apart, written into the result as a run's notices.
  const resultFile = path.join(workspace, ".codaryn", "runs", runId, RESULT_FILE_NAME);
  const result = JSON.parse(await readFile(resultFile, "utf8")) as { finalMessage?: { text: string }; notices?: string[] };
  const token = TOKEN.exec(result.finalMessage?.text ?? "")?.[0];
  assert.ok(token !== undefined, JSON.stringify(result.finalMessage));
  assert.ok(result.finalMessage?.text.includes(`gw-local-${token}-xYz9`), "the run kept the key's pieces around its token");
  const notices = [`s ${KEY_HEAD}Ab12${token}${SHAPE_TAIL} end`, `v ${token} and k ${TOUCHING} end`];
  await writeFile(resultFile, JSON.stringify({ ...result, notices: [...(result.notices ?? []), ...notices] }));
  const env = { ...(await appEnvironment(base)).env, [ANTHROPIC_API_KEY_ENV]: HOLDING, [OPENAI_API_KEY_ENV]: TOUCHING };
  return { base, workspace, runId, env };
}

function noPieces(name: string, text: string): void {
  for (const piece of ["gw-local-", "-xYz9", FAKE_SECRET, TOUCHING, "Ab12", SHAPE_TAIL, KEY_HEAD]) {
    assert.equal(text.includes(piece), false, `${name}: ${piece} shows\n${text}`);
  }
  assert.equal(new RegExp(`\\[key\\]${TOKEN.source}|${TOKEN.source}\\[key\\]`).test(text), false, `${name}: a token beside [key]\n${text}`);
}

function united(name: string, text: string): void {
  noPieces(name, text);
  for (const line of ["k [key] end.", "t [key] end.", "s [key] end"]) assert.ok(text.includes(line), `${name}: no "${line}"\n${text}`);
  assert.match(text, new RegExp(`v ${TOKEN.source} and k \\[key\\] end`), `${name}: a token and a key apart keep their marks`);
}

describe("report-runs-spans: report shows a key that meets a record's token as one [key]", () => {
  test("CLI report: Markdown and --json", async () => {
    const { base, workspace, runId, env } = await reportedRun();
    const io = { cwd: base, env, platform: process.platform, listRuns };
    const markdown = await runReport({ ...io, argv: ["report", "--workspace", workspace, "--run", runId] });
    assert.ok("text" in markdown);
    united("CLI Markdown", markdown.text);
    const json = await runReport({ ...io, argv: ["report", "--workspace", workspace, "--run", runId, "--json"] });
    assert.ok("text" in json, JSON.stringify(json).slice(0, 400));
    united("CLI --json", json.text);
  });

  test("app report and reportMarkdown", async () => {
    const { base, workspace, runId, env } = await reportedRun();
    const app = createCodarynApp(await appEnvironment(base, { env }));
    const markdown = await app.reportMarkdown({ workspace, runId });
    assert.ok(markdown.ok, JSON.stringify(markdown));
    united("app Markdown", markdown.output.markdown);
    const report = await app.report({ workspace, runId });
    assert.ok(report.ok, JSON.stringify(report));
    united("app report", JSON.stringify(report.output));
  });
});

describe("report-runs-spans: what of a current key beside a token is taken as the key", () => {
  const token = `[[CODARYN_SECRET:${"0123456789abcdef"}]]`;
  /** A current key of 16 characters or more (the shortest looked for) ending in `sides`. */
  const key = (sides: string) => ["Wx7", "Pq2", "Mn3b", "Vc8x", sides].join("");

  test("three or more characters of two kinds, or six of one: one [key]", () => {
    assert.equal(shownRecordText(`a Wx7${token}Zq9 b`, [`Wx7${"Vc8xLk5jHg2f"}Zq9`]), "a [key] b");
    assert.equal(shownRecordText(`a ${token}tailpart b`, [key("tailpart")]), "a [key] b");
  });

  test("fewer than three, or under six of one kind, stays beside the token as written", () => {
    assert.equal(shownRecordText(`a ${token}Zq b`, [key("Zq")]), `a ${token}Zq b`);
    assert.equal(shownRecordText(`a ${token}ends b`, [key("ends")]), `a ${token}ends b`);
  });

  test("the whole key is not a piece: a token standing for nothing of it is not the key's", () => {
    const whole = key("Zq9");
    assert.equal(shownRecordText(`a ${whole}${token} b`, [whole]), "a [key] b");
    assert.equal(shownRecordText(`a ${token} b`, [whole]), `a ${token} b`);
  });
});
