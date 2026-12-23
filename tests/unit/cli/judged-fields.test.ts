/**
 * judged-fields (review human-judged-review L1): the run's end summary is drawn from the result with its free
 * text through the run's gate first (progress.ts maskedStrings, as run.ts calls it). The checklist's built-in
 * item (PRIVATE_REVIEW_ITEM, one fixed English sentence) was masked too, so a registered value that is a word of
 * it (`person`) turned it into a token, the renderer no longer knew the item, and the English sentence with a
 * token was shown instead of the person's language. That sentence is fixed text, no secret: it stays as
 * recorded. A checklist item of the task's own words is still masked. Made values only.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { EngineResult, RunSummaryContext } from "../../../src/contracts/index.js";
import { PRIVATE_REVIEW_ITEM } from "../../../src/contracts/index.js";
import { createHumanOutput } from "../../../src/cli/human/output.js";
import { maskedStrings } from "../../../src/cli/progress.js";
import { createRunDisplay } from "../../../src/cli/run.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";

const OWN_ITEM = "ask the person who owns the data";

function checklistLines(language: "ko" | "en", registered: readonly string[]): string[] {
  const result = {
    schemaVersion: 1, kind: "run", runId: "20261224T000000Z-abcdef", taskId: "t", status: "needs-input", reason: "awaiting_review", exitCode: 4,
    provider: "scripted", verifiers: [], changes: [], notices: [], journalPath: "j",
    usage: { modelTurns: 1, toolCalls: 0, inputTokens: null, outputTokens: null, durationMs: 1 },
    review: { checklist: [PRIVATE_REVIEW_ITEM, OWN_ITEM] },
  } as unknown as EngineResult;
  const context = { workspaceForm: "task", configDefault: null, profileApplied: false, deniedToolCalls: 0, failedToolCalls: 0, policySource: "task" } as unknown as RunSummaryContext;
  const privacy = createPrivacyGateway({ secrets: [...registered] });
  const gate = (text: string) => {
    const masked = privacy.mask(text);
    return masked.ok ? masked.text : null;
  };
  const shownResult = maskedStrings(result, gate);
  const shownContext = maskedStrings(context, gate);
  assert.ok(shownResult !== null && shownContext !== null);
  const summary = createHumanOutput(createMessageCatalog(language)).runSummary(shownResult, shownContext);
  return summary.split("\n").filter((line) => line.startsWith("  - "));
}

describe("judged-fields (review L1): the checklist's built-in item stays as recorded before the gate", () => {
  test("ko, a registered value that is a word of the built-in item: the item in Korean, the own item masked", () => {
    const plain = checklistLines("ko", []);
    const registered = checklistLines("ko", ["person"]);
    assert.equal(registered[0], plain[0], registered.join("\n"));
    assert.equal((registered[0] ?? "").includes("person"), false, registered[0] ?? "");
    assert.match(registered[1] ?? "", /^ {2}- ask the \[\[CODARYN_SECRET:[0-9a-f]{16}\]\] who owns the data$/);
  });

  test("without a registered value the lines are as before", () => {
    const lines = checklistLines("ko", []);
    assert.equal(lines.length, 2);
    assert.equal(lines[1], `  - ${OWN_ITEM}`);
  });
});

// judged-lows (review judged-review L1): the same through run's whole display (createRunDisplay: run.ts's gate,
// the key hiding, the renderer, the last gate), with fixed token ids.
/** A registered value with a key-shaped part (built from parts): a path holding it needs the gate before shownPath. */
const SHAPED = ["AbCdEfGhIjKl", ".sk-", "ant-", "MnOpQrStUvWx"].join("");
const TOKEN = "[[CODARYN_SECRET:0404040404040404]]";

/** Run's end summary as the CLI's display writes it, for a run awaiting review. */
function displayed(language: "ko" | "en", registered: readonly string[], sentenceElsewhere: boolean): string {
  const lines: string[] = [];
  const catalog = createMessageCatalog(language);
  const io = { env: {}, writeProgress: (line: string) => lines.push(line), human: () => ({ output: createHumanOutput(catalog), messages: catalog }) };
  const notes = { configLanguage: null, configDefault: null, deniedToolCalls: 0, deniedCommandCalls: 0 };
  const shown = createRunDisplay(
    io as unknown as Parameters<typeof createRunDisplay>[0],
    { quiet: false, input: { kind: "task" }, profile: null } as unknown as Parameters<typeof createRunDisplay>[1],
    notes as unknown as Parameters<typeof createRunDisplay>[2],
    null,
  );
  // Token ids from a counter (the first is 0404…): two registered values must not draw the same id.
  let next = 4;
  shown.ready(createPrivacyGateway({ secrets: [...registered], randomBytes: (size) => new Uint8Array(size).fill(next++ % 250) }));
  const verifiers = sentenceElsewhere ? [{ id: "v1", kind: "file_rules", outcome: "fail", evidence: PRIVATE_REVIEW_ITEM, checked: [PRIVATE_REVIEW_ITEM], limits: [] }] : [];
  const changes = sentenceElsewhere ? [{ path: PRIVATE_REVIEW_ITEM, created: true }, { path: `notes/${SHAPED}.md`, created: true }] : [];
  const result = {
    schemaVersion: 1, kind: "run", runId: "20261224T000000Z-abcdef01", taskId: "t", status: "needs-input", reason: "awaiting_review", exitCode: 4,
    provider: "scripted", verifiers, changes, notices: [], journalPath: "j",
    usage: { modelTurns: 1, toolCalls: 0, inputTokens: null, outputTokens: null, durationMs: 1 },
    review: { checklist: [PRIVATE_REVIEW_ITEM, OWN_ITEM] },
  } as unknown as EngineResult;
  shown.finish({ kind: "ended", result, modelNotFound: false } as unknown as Parameters<typeof shown.finish>[0]);
  return lines.join("");
}
const items = (text: string): string[] => text.split("\n").filter((line) => line.startsWith("  - "));

describe("judged-lows (review L1): the built-in item through run's whole display", () => {
  test("(a) en gives the line it gave before the shared list (the last gate hides the word); ko gives the item in Korean", () => {
    assert.deepEqual(items(displayed("en", [], false)), [`  - ${PRIVATE_REVIEW_ITEM}`, `  - ${OWN_ITEM}`]);
    assert.deepEqual(items(displayed("en", ["person"], false)), [`  - ${PRIVATE_REVIEW_ITEM.replace("person", TOKEN)}`, `  - ${OWN_ITEM.replace("person", TOKEN)}`]);
    const ko = items(displayed("ko", ["person"], false));
    assert.equal(ko[0], items(displayed("ko", [], false))[0], ko.join("\n"));
    assert.equal(ko[1], `  - ${OWN_ITEM.replace("person", TOKEN)}`);
  });

  test("(b) a path and a verifier's evidence that are the built-in sentence leave no registered value as it is", () => {
    for (const language of ["en", "ko"] as const) {
      const text = displayed(language, ["person", SHAPED], true);
      assert.equal(text.includes("person"), false, text);
      assert.equal(text.includes("AbCdEfGhIjKl"), false, text);
      assert.ok(text.includes("notes/"), text);
    }
  });
});
