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

  // report-runs-fix (review L-4): the title told the opposite of the first assertion. The whole key is no
  // piece around the token (rule (1) wants fewer than the whole key), but a key touching a token takes the
  // token into its one [key] (maskAndHide's touch grouping), as designed.
  test("the whole key touching a token: one [key] with the token in it; the token alone keeps its mark", () => {
    const whole = key("Zq9");
    assert.equal(shownRecordText(`a ${whole}${token} b`, [whole]), "a [key] b");
    assert.equal(shownRecordText(`a ${token}${whole} b`, [whole]), "a [key] b");
    assert.equal(shownRecordText(`a ${token} b`, [whole]), `a ${token} b`);
  });
});

describe("report-runs-fix: a token holding a current key, a key's public head, a key shape touching a token", () => {
  /** report-runs-fix (review M-1): a current key of 16 lower case hex, as a token's own part is. */
  const HEXKEY = ["0a1b", "2c3d", "4e5f", "6a7b"].join("");
  /** An `sk-` current key (review L-1): its public head is `sk-ant-api03-`. */
  const SKKEY = [KEY_HEAD, "Ab12", "Cd34", "Ef56", "Gh78", "Ij90", "Kl"].join("");
  const token = `[[CODARYN_SECRET:${"0123456789abcdef"}]]`;

  test("M-1: a record's token holding the current key shows as [key], never the key", () => {
    const forged = `[[CODARYN_SECRET:${HEXKEY}]]`;
    assert.equal(shownRecordText(`out ${forged} end`, [HEXKEY]), "out [key] end");
    assert.equal(shownRecordText(`out ${forged}`, [HEXKEY], { atEnd: true }), "out [key]");
    // A key that is the same 16 hex without its separator (hideKeys finds a key across white space).
    const spaced = [HEXKEY.slice(0, 8), HEXKEY.slice(8)].join(" ");
    assert.equal(shownRecordText(`out ${forged} end`, [spaced]), "out [key] end");
    // Another token, and the same token without that key, keep their marks.
    assert.equal(shownRecordText(`out ${forged} and ${token} end`, [HEXKEY]), `out [key] and ${token} end`);
    assert.equal(shownRecordText(`out ${forged} end`, [SKKEY]), `out ${forged} end`);
  });

  test("M-1 through report: a run's notice holding the key in a token's form", async () => {
    const { base, workspace, runId } = await reportedRun();
    const resultFile = path.join(workspace, ".codaryn", "runs", runId, RESULT_FILE_NAME);
    const result = JSON.parse(await readFile(resultFile, "utf8")) as { notices?: string[] };
    await writeFile(resultFile, JSON.stringify({ ...result, notices: [...(result.notices ?? []), `f [[CODARYN_SECRET:${HEXKEY}]] end`] }));
    const env = { ...(await appEnvironment(base)).env, [ANTHROPIC_API_KEY_ENV]: HEXKEY };
    const io = { cwd: base, env, platform: process.platform, listRuns };
    for (const argv of [["report", "--workspace", workspace, "--run", runId], ["report", "--workspace", workspace, "--run", runId, "--json"]]) {
      const shown = await runReport({ ...io, argv });
      assert.ok("text" in shown);
      assert.equal(shown.text.includes(HEXKEY), false, shown.text);
      assert.ok(shown.text.includes("f [key] end"), shown.text);
    }
  });

  test("L-1: the public head alone before a token is not the key's", () => {
    for (const word of ["task-", "risk-", "disk-", KEY_HEAD, "sk-"]) {
      assert.equal(shownRecordText(`a ${word}${token} b`, [SKKEY]), `a ${word}${token} b`, word);
    }
    // Past the head, one character is too few. (`…api03-Ab` is a key shape of its own, hidden by hideKeys
    // with no current key; not this rule.)
    assert.equal(shownRecordText(`a ${KEY_HEAD}A${token} b`, [SKKEY]), `a ${KEY_HEAD}A${token} b`);
  });

  // report-head-shared (re-check L-a): `sk-ant-` and eight characters are a key shape already, so an `sk-ant-`
  // key cannot show rule (1) on its own. A plain `sk-` key with fewer than 32 characters after `sk-` makes no
  // key shape, and a key shape across the token (rule (2)) is shown with no current key, so each test needs
  // its own rule.
  test("rule (1) past a plain sk- head: three of two kinds right before or after a token are the key's", () => {
    const plain = ["sk", "-", "Ab1", "Cd2", "Ef3", "Gh4", "Ij5"].join("");
    assert.equal(shownRecordText(`a sk-Ab1${token} b`, [plain]), "a [key] b");
    assert.equal(shownRecordText(`a sk-A${token} b`, [plain]), `a sk-A${token} b`);
    // The head before the token is not taken; the key's last three characters after it are.
    assert.equal(shownRecordText(`a sk-${token}Ij5 b`, [plain]), "a sk-[key] b");
    assert.equal(shownRecordText(`a sk-${token}j5 b`, [plain]), `a sk-${token}j5 b`);
  });

  test("rule (2): a key shape found with the token taken out that reaches across it is one [key]", () => {
    assert.equal(shownRecordText(`a ${KEY_HEAD}${token}0Kl b`, null), "a [key] b");
    assert.equal(shownRecordText(`a ${KEY_HEAD}${token} 0Kl b`, null), `a ${KEY_HEAD}${token} 0Kl b`);
  });

  test("a key shape that only touches a token: one [key] with the token; apart, each its own mark", () => {
    const shape = `${KEY_HEAD}${SHAPE_TAIL}`;
    assert.equal(shownRecordText(`a ${shape}${token} b`, null), "a [key] b");
    assert.equal(shownRecordText(`a ${token}${shape} b`, null), "a [key] b");
    assert.equal(shownRecordText(`a ${shape} ${token} b`, null), `a [key] ${token} b`);
  });
});
