/**
 * U-295 finding for the human renderer (integration n20, the cancel case): a cancelled run whose task
 * has a check ended its summary with "Checks: none configured" (summary.no_verifiers), because the
 * summary picks that line whenever EngineResult.verifiers is empty, and a run cancelled before its
 * checks has none. PM decision (option A, todo-markers-codex2-01): as a plan run says nothing about
 * checks (DR-5), a cancelled run's summary has no checks line at all, whatever results it holds; the
 * result JSON keeps them. Every other run keeps its line. A stand-in catalog that names each line by
 * its id, and both languages with the real catalog. Fake values only.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { MESSAGE_LANGUAGES, toRunId } from "../../../../src/contracts/index.js";
import type { CatalogText, EngineResult, MessageCatalog, RunId, RunSummaryContext } from "../../../../src/contracts/index.js";
import { createHumanOutput } from "../../../../src/cli/human/index.js";
import { createMessageCatalog } from "../../../../src/i18n/index.js";

const RUN = toRunId("20261222T050505Z-0a1b2c3d") as RunId;
const PASSED = { id: "readme", kind: "file_rules", outcome: "pass", evidence: "", checked: [], limits: [] };
const CONTEXT = {
  workspaceForm: "current",
  configDefault: null,
  profileApplied: false,
  deniedToolCalls: 0,
  deniedCommandCalls: 0,
  failedToolCalls: 0,
  policySource: "task",
} as unknown as RunSummaryContext;

function result(status: string, reason: string, exitCode: number, verifiers: readonly unknown[]): EngineResult {
  return {
    schemaVersion: 1,
    kind: "run",
    runId: RUN,
    taskId: "t",
    status,
    reason,
    exitCode,
    provider: "scripted",
    verifiers,
    changes: [],
    usage: { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 100 },
    journalPath: "x",
    notices: [],
    protectedChanged: [],
  } as unknown as EngineResult;
}

/** Names each line by its id, `[id]`, whatever its parameters. */
const ids = { language: "en", format: (id: string): CatalogText => `[${id}]` as CatalogText } as unknown as MessageCatalog;
const linesOf = (catalog: MessageCatalog, given: EngineResult): string[] => createHumanOutput(catalog).runSummary(given, CONTEXT).trimEnd().split("\n");
const checksLines = (lines: readonly string[]): string[] => lines.filter((line) => line === "[summary.no_verifiers]" || line === "[summary.verifiers]");

describe("U-295: a cancelled run's summary has no checks line (option A, as DR-5 for a plan run)", () => {
  test("cancelled before any check ran: no 'none configured' line; the files changed line stays", () => {
    const lines = linesOf(ids, result("cancelled", "cancelled", 5, []));
    assert.deepEqual(checksLines(lines), [], lines.join("\n"));
    assert.ok(lines.includes("[summary.changes]"), lines.join("\n"));
  });

  test("cancelled with the results of checks that ran before the cancel: no checks line either", () => {
    const lines = linesOf(ids, result("cancelled", "cancelled", 5, [PASSED]));
    assert.deepEqual(checksLines(lines), [], lines.join("\n"));
  });

  test("every other run keeps its checks line", () => {
    assert.deepEqual(checksLines(linesOf(ids, result("done", "verified", 0, [PASSED]))), ["[summary.verifiers]"]);
    assert.deepEqual(checksLines(linesOf(ids, result("needs-input", "no_verifier", 3, []))), ["[summary.no_verifiers]"]);
    assert.deepEqual(checksLines(linesOf(ids, result("failed", "verifier_failed", 1, [{ ...PASSED, outcome: "fail" }]))), ["[summary.verifiers]"]);
    // A run that ran out of model turns after a round of checks (RUN_REASONS_BY_STATUS, exit 4).
    assert.deepEqual(checksLines(linesOf(ids, result("budget-exhausted", "max_model_turns", 4, [PASSED]))), ["[summary.verifiers]"]);
  });

  for (const language of MESSAGE_LANGUAGES) {
    test(`${language}: the real catalog's 'none configured' text is not in a cancelled run's summary, and stays in another's`, () => {
      const catalog = createMessageCatalog(language);
      const none = catalog.format("summary.no_verifiers");
      const cancelled = createHumanOutput(catalog).runSummary(result("cancelled", "cancelled", 5, []), CONTEXT);
      assert.equal(cancelled.includes(none), false, cancelled);
      const unchecked = createHumanOutput(catalog).runSummary(result("needs-input", "no_verifier", 3, []), CONTEXT);
      assert.ok(unchecked.includes(none), unchecked);
    });
  }
});
