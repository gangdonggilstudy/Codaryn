/**
 * 실제 API 점검 (REAL OpenAI API, 모의 아님). Not part of any default npm command. Never run in this
 * repository so far (written in U-101; only the skip without the variables was checked).
 *
 * - Runs only when CODARYN_LIVE=1, OPENAI_API_KEY and CODARYN_OPENAI_MODEL are all set in the
 *   environment. Otherwise every test is reported as skipped and nothing is sent.
 * - `npm test`, `test:unit` and `test:integration` never pick it up: the file name does not end in
 *   `.test.ts`, and it compiles to dist/tests/live/. The user runs it on purpose, see README.md.
 * - Three checks, at most 10 HTTP requests in all:
 *   1. the model list (`codaryn models --provider openai --json`): 1 request, 1 retry at most;
 *   2. one tool round through the CLI (read_file, write_file, then a final reply on a small
 *      document task): at most 4 model turns, 1 retry per request;
 *   3. second-provider-facts C-11: the requests go without storing (`store: false`, the adapter's
 *      own setting), so a reasoning model's reasoning items must be sent back with the next request.
 *      Read from check 2's journal: a response that returned reasoning items, then a later response
 *      of the same run. No request of its own. With a model that returns none it is skipped.
 * - Caps: 4 model turns, 4 tool calls, 1 retry per request, 4096 output tokens per request
 *   (reasoning tokens count as output, facts C-10), 40000 total tokens, 3 minutes per run.
 * - The key is passed to the CLI processes only. It is never printed: outputs and records are
 *   scanned for it before anything else and only variant names are reported.
 * - The run parts are in live-checks.ts. tests/integration/l01-live-harness runs the same checks
 *   against a loopback fake server; this file sends them to the official address.
 */

import { test } from "node:test";
import type { JournalEvent } from "../../src/contracts/index.js";
import {
  OPENAI_LIVE_LIMITS,
  OPENAI_LIVE_MAX_OUTPUT_TOKENS,
  OPENAI_LIVE_MAX_RETRIES,
  liveNames,
  officialTarget,
  openAIModelsCheck,
  openAIReasoningCheck,
  openAIRoundCheck,
} from "./live-checks.js";
import { liveSkipReason } from "./live-support.js";

/** The caps (live-checks.ts, re-exported for older references). */
export { OPENAI_LIVE_LIMITS, OPENAI_LIVE_MAX_OUTPUT_TOKENS, OPENAI_LIVE_MAX_RETRIES };

const skipReason = (): string | false => liveSkipReason("OpenAI", liveNames("openai"));

/** Check 2's journal, for check 3. Null when check 2 did not run or did not get as far. */
let roundJournal: JournalEvent[] | null = null;

test("실제 API 점검(OpenAI, 모의 아님) 1: 모델 목록", { skip: skipReason(), timeout: 180_000 }, async (t) => {
  await openAIModelsCheck(t, officialTarget("openai"));
});

test("실제 API 점검(OpenAI, 모의 아님) 2: 도구 호출 → 결과 → 완료 한 바퀴", { skip: skipReason(), timeout: 300_000 }, async (t) => {
  await openAIRoundCheck(t, officialTarget("openai"), (journal) => {
    roundJournal = journal;
  });
});

test("실제 API 점검(OpenAI, 모의 아님) 3: 저장 없는 연속 요청에 추론 항목을 다시 보냄(C-11)", { skip: skipReason(), timeout: 10_000 }, (t) => {
  const skipped = openAIReasoningCheck(t, roundJournal);
  if (skipped !== null) t.skip(skipped);
});
