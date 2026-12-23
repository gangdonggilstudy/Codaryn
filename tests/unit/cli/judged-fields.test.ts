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
