/**
 * 실제 API 점검 (REAL Anthropic API, 모의 아님). Not part of any default npm command. Never run in
 * this repository so far (only the skip without the variables was checked).
 *
 * - Runs only when CODARYN_LIVE=1, ANTHROPIC_API_KEY and CODARYN_MODEL are all set in the
 *   environment. Otherwise every test is reported as skipped and nothing is sent.
 * - `npm test`, `test:unit` and `test:integration` never pick it up: the file name does not end in
 *   `.test.ts`, and it compiles to dist/tests/live/. The user runs it on purpose, see README.md.
 * - Two small tasks, each with the same fixed caps: 4 model turns, 4 tool calls, 1 retry per
 *   request, 1024 output tokens per request, 30000 total tokens, 3 minutes. At most 8 HTTP requests
 *   each, 16 in all.
 *   1. a document task: add a section to README.md (file_rules verifier);
 *   2. U-101: a code task: fix a small function so a command verifier passes (this Node.js runs
 *      check.mjs, which the policy protects from writes).
 * - The key is passed to the CLI process only. It is never printed: outputs are scanned for it
 *   before anything else and only variant names are reported.
 * - The run parts are in live-checks.ts. tests/integration/l01-live-harness runs the same checks
 *   against a loopback fake server; this file sends them to the official address.
 */

import { test } from "node:test";
import { LIVE_LIMITS, LIVE_MAX_OUTPUT_TOKENS, LIVE_MAX_RETRIES, anthropicCodeCheck, anthropicDocumentCheck, liveNames, officialTarget } from "./live-checks.js";
import { LIVE_SWITCH_ENV, liveSkipReason } from "./live-support.js";

/** Must equal "1" for the live check to run (live-support.ts, re-exported for older references). */
export { LIVE_SWITCH_ENV };
/** The caps (live-checks.ts, re-exported for older references). */
export { LIVE_LIMITS, LIVE_MAX_OUTPUT_TOKENS, LIVE_MAX_RETRIES };

const skipReason = (): string | false => liveSkipReason("Anthropic", liveNames("anthropic"));

test("실제 API 점검(모의 아님): 작은 문서 작업 하나", { skip: skipReason(), timeout: 300_000 }, async (t) => {
  await anthropicDocumentCheck(t, officialTarget("anthropic"));
});

test("실제 API 점검(모의 아님): 작은 코드 작업 하나(검증기 통과)", { skip: skipReason(), timeout: 300_000 }, async (t) => {
  await anthropicCodeCheck(t, officialTarget("anthropic"));
});
