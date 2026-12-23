/**
 * Unit U-339 (output-key-pieces review M-1, the CLI part; PM summary-key-ends): a final message the engine
 * cut at 2,000 code points (`truncated: true`) can end in the first characters of a current key that is
 * not registered (here another provider's key of 18 characters). Run's end summary and the `run --json`
 * line now give the final message to the key hiding with its cut mark (hideKeysInStrings on the
 * `{ text, truncated }` object: the end is where the cut stopped), so that piece is hidden too:
 * - A: a cut answer whose rows fit the summary's 20 (blank lines and long white space fold away);
 * - B: the summary's last row inside a long word that ends with the key's first characters;
 * - C: the `run --json` line's finalMessage.text.
 * Made-up values only; no file is written.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { EngineResult } from "../../../src/contracts/index.js";
import { createHumanOutput } from "../../../src/cli/human/output.js";
import { createRunDisplay } from "../../../src/cli/run.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";

/** Another provider's key of 18 characters: a current key, not registered (under 20). */
const OTHER = ["Zq7mK2", "pX9wLr", "4Tb8Hc"].join("");
const ENV = { OPENAI_API_KEY: OTHER };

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

function resultWith(text: string, truncated: boolean): EngineResult {
  const usage = { modelTurns: 1, toolCalls: 0, inputTokens: null, outputTokens: null, durationMs: 1 };
  return {
    schemaVersion: 1, kind: "run", runId: "20261224T120000Z-0a1b2c3d", taskId: "t", status: "done", reason: "verified", exitCode: 0, provider: "scripted",
    verifiers: [], changes: [], usage, journalPath: "journal.jsonl", notices: [], finalMessage: { text, truncated },
  } as unknown as EngineResult;
}

/** Run's end summary on stderr for `result`, as the CLI's display writes it. */
function summaryOf(result: EngineResult): string {
  const lines: string[] = [];
  const catalog = createMessageCatalog("en");
  const io = { env: ENV, writeProgress: (line: string) => lines.push(line), human: () => ({ output: createHumanOutput(catalog), messages: catalog }) };
  const notes = { configLanguage: null, configDefault: null, deniedToolCalls: 0, deniedCommandCalls: 0 };
  const shown = createRunDisplay(
    io as unknown as Parameters<typeof createRunDisplay>[0],
    { quiet: false, input: { kind: "task" }, profile: null } as unknown as Parameters<typeof createRunDisplay>[1],
    notes as unknown as Parameters<typeof createRunDisplay>[2],
    null,
  );
  shown.ready(createPrivacyGateway({ secrets: [] }));
  shown.finish({ kind: "ended", result, modelNotFound: false } as unknown as Parameters<typeof shown.finish>[0]);
  return lines.join("");
}

/** The `run --json` line's object for `result`. */
function jsonLineOf(result: EngineResult): { finalMessage?: { text: string; truncated: boolean } } {
  const shown = createRunDisplay(
    { env: ENV } as unknown as Parameters<typeof createRunDisplay>[0],
    { quiet: true, input: { kind: "task" }, profile: null } as unknown as Parameters<typeof createRunDisplay>[1],
    {} as Parameters<typeof createRunDisplay>[2],
    null,
  );
  const outcome = shown.finish({ kind: "ended", result, modelNotFound: false } as unknown as Parameters<typeof shown.finish>[0]);
  assert.ok("output" in outcome, JSON.stringify(outcome));
  return outcome.output as { finalMessage?: { text: string; truncated: boolean } };
}

const HEAD = OTHER.slice(0, 10);
const FOLDING = `Done with the task.${"\n".repeat(30)}${" ".repeat(400)}The last word is ${HEAD}`;
const LONG_WORD = `Here it ends: ${"w".repeat(150)}${HEAD}`;

describe("U-339 A·B: run's end summary hides the key's first characters where the cut answer ends", () => {
  test("A: a cut answer whose rows fit (blank lines and long white space fold away)", () => {
    const text = summaryOf(resultWith(FOLDING, true));
    assert.ok(text.includes("The last word is"), text);
    assert.equal(rawPiece(text, OTHER), "", text);
  });

  test("B: the last row inside a long word that ends with the key's first characters", () => {
    const text = summaryOf(resultWith(LONG_WORD, true));
    assert.ok(text.includes("wwww"), text);
    assert.equal(rawPiece(text, OTHER), "", text);
  });
});

describe("U-339 C: the run --json line hides the key's first characters at the cut answer's end", () => {
  test("finalMessage.text with truncated: true", () => {
    const line = jsonLineOf(resultWith(FOLDING, true));
    assert.equal(line.finalMessage?.truncated, true);
    assert.equal(rawPiece(line.finalMessage?.text ?? "", OTHER), "", line.finalMessage?.text ?? "no final message");
  });

  test("a whole current key anywhere is hidden as before, truncated or not", () => {
    for (const truncated of [false, true]) {
      const line = jsonLineOf(resultWith(`it is ${OTHER} here`, truncated));
      assert.equal(line.finalMessage?.text, "it is [key] here");
    }
  });
});
