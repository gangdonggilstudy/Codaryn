/**
 * key-pieces-tail (output-key-pieces review M-1, L-1, L-3; cli-lows L2): what was left.
 * - M-1: the report's last message hides keys before the rows fold it, but did not say the text was cut,
 *   so a key's first characters at the cut end stayed when the rows show that end (scenario A: few rows,
 *   long white space). A key whole inside a long word at the 20th row is hidden whole (scenario B).
 * - L-3: the cut end is looked at for `finalMessage` only, not for any `{ text, truncated }`.
 * - L-1: the capture note is a cut mark too.
 * - cli-lows L2: two registered values that overlap are one `[secret]` in scrub, in either order.
 * Made-up values put together from parts.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { hideKeys, hideKeysInStrings } from "../../../src/app/input/text-safety.js";
import { scrub } from "../../../src/app/models-command.js";
import type { EngineResult, MaskedText, RunReportOutput } from "../../../src/contracts/index.js";
import { finalMessageOf } from "../../../src/engine/final-message.js";
import { renderReport } from "../../../src/presentation/report.js";

/** Another provider's made-up key of 18 characters (hidden in outputs, not registered). */
const K18 = ["Zq7m", "K2pX", "9wRt", "4Bv8", "Nc"].join("");
const identity = (text: string) => ({ ok: true as const, text: text as MaskedText });

/** The longest piece of `key` (3 characters or more) still in `out`, or "". */
function piece(out: string, key: string): string {
  for (let length = key.length; length >= 3; length -= 1) {
    for (let at = 0; at + length <= key.length; at += 1) if (out.includes(key.slice(at, at + length))) return key.slice(at, at + length);
  }
  return "";
}

function reportWith(text: string, truncated: boolean): RunReportOutput {
  const result: EngineResult = {
    schemaVersion: 1, kind: "run", runId: "r", taskId: "task", status: "done", reason: "verified", exitCode: 0,
    provider: "scripted", verifiers: [], changes: [], notices: [], journalPath: "journal.jsonl",
    usage: { modelTurns: 1, toolCalls: 0, inputTokens: null, outputTokens: null, durationMs: 1 },
    finalMessage: { text: text as MaskedText, truncated },
  };
  return {
    schemaVersion: 1, kind: "report", runId: "r", status: "complete", exitCode: 0, result,
    journal: {
      taskId: "task", workflow: "coding" as MaskedText, provider: "scripted", records: 1,
      limits: { maxModelTurns: 2, maxToolCalls: 3, maxTotalTokens: null, maxDurationMs: 10 },
      modelRequests: 1, deniedToolCalls: 0, repairs: 0, lastRound: [], changes: [], integrityChecks: [], finished: null,
    },
  } as unknown as RunReportOutput;
}

describe("M-1: the report's last message, cut by the engine", () => {
  test("scenario A: a cut end the few rows show does not keep the key's first characters", () => {
    const made = finalMessageOf(`start${" ".repeat(1985)}${K18} end` as MaskedText, identity);
    assert.ok(made !== null && made.truncated && piece(made.text, K18) !== "", JSON.stringify(made?.text.slice(-30)));
    const text = renderReport(reportWith(made.text, true), [K18]);
    assert.ok(text.includes("## The agent's last message") && text.includes("(cut: only the first"), text.slice(-400));
    assert.equal(piece(text, K18), "", text.slice(-400));
  });

  test("scenario B: a key whole inside a long word at the 20th row is hidden whole", () => {
    const rows = Array.from({ length: 19 }, (_, i) => `row ${i}`).join("\n");
    const made = finalMessageOf(`${rows}\n${"w".repeat(60)}${K18}${"v".repeat(60)}${" tail".repeat(400)}` as MaskedText, identity);
    assert.ok(made !== null && made.truncated);
    const text = renderReport(reportWith(made.text, true), [K18]);
    assert.equal(piece(text, K18), "", text.slice(-600));
  });

  test("the same end not marked cut stays: ordinary text may end as a key begins", () => {
    const text = renderReport(reportWith(`start ${K18.slice(0, 10)}`, false), [K18]);
    assert.ok(text.includes(K18.slice(0, 10)), text.slice(-300));
  });
});

describe("L-3: the cut end is looked at for the final message only", () => {
  test("another `{ text, truncated: true }` is not taken as cut at its end", () => {
    const value = { evidence: { text: `ends ${K18.slice(0, 10)}`, truncated: true } };
    assert.deepEqual(hideKeysInStrings(value, [K18]), value);
  });

  test("`finalMessage` marked cut still is", () => {
    const shown = hideKeysInStrings({ finalMessage: { text: `ends ${K18.slice(0, 10)}`, truncated: true } }, [K18]);
    assert.equal(shown.finalMessage.text, "ends [key]");
  });
});

describe("L-1: the capture note is a cut mark", () => {
  test("a key's first characters before the capture note are hidden", () => {
    const text = `out: ${K18.slice(0, 9)}\n[... output past the capture limit omitted ...]`;
    assert.equal(hideKeys(text, [K18]), "out: [key]\n[... output past the capture limit omitted ...]");
  });
});

describe("cli-lows L2: scrub unites overlapping registered values", () => {
  const right = ["made", "up", "value", "0042"].join("-");
  const left = ["Wx7", "Pq2", "made", "up"].join("-");
  const text = `a Wx7-Pq2-${right} b`;
  test("in either order, one `[secret]` and no piece of either", () => {
    assert.equal(scrub(text, [right, left]), "a [secret] b");
    assert.equal(scrub(text, [left, right]), "a [secret] b");
  });

  test("values apart, touching and too short keep scrub's marks; key shapes are not scrub's", () => {
    const shape = ["sk", "-ant-", "Qw8Er5Ty2Ui7Op4As"].join("");
    assert.equal(scrub(`x ${right} y ${left} z`, [right, left]), "x [secret] y [secret] z");
    assert.equal(scrub(`x ${right}${right} y`, [right]), "x [secret][secret] y");
    assert.equal(scrub(`x short1 ${shape} y`, ["short1"]), `x short1 ${shape} y`);
  });
});
