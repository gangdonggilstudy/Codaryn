/**
 * The real API checks of tests/live run once against loopback fake servers (live-checks.ts with a
 * loopbackTarget), so a mistake in a check shows here before anyone spends a paid call:
 * - each check passes on a scripted run that does what the check asks, and fails, on the assertion
 *   meant for it, on a run that does not (no change, a wrong fix, the turn cap, a model not in the
 *   list, no tool round, the CLI stopping before the run);
 * - the requests carry the live caps (output tokens, model turns) and break no protocol rule;
 * - the official address is refused without CODARYN_LIVE=1, and a fake server address must be
 *   http://127.0.0.1:<port> named by the CLI's address variable, with the network guard on.
 * This file never imports anthropic-live.ts or openai-live.ts, so no live test is registered here, and
 * it removes the key, model, address and switch variables from its own process first.
 * Mock API verification only, not the real API.
 */

import assert, { AssertionError } from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import {
  ANTHROPIC_API_KEY_ENV,
  CODARYN_API_BASE_URL_ENV,
  CODARYN_MODEL_ENV,
  CODARYN_OPENAI_API_BASE_URL_ENV,
  CODARYN_OPENAI_MODEL_ENV,
  DEFAULT_ANTHROPIC_API_BASE_URL,
  DEFAULT_OPENAI_API_BASE_URL,
  OPENAI_API_KEY_ENV,
} from "../../src/contracts/index.js";
import type { JournalEvent } from "../../src/contracts/index.js";
import { FAKE_MODEL_ENV } from "../fixtures/anthropic.js";
import { createSandbox } from "../fixtures/builders.js";
import { replaceTextArgs } from "../fixtures/general-tasks.js";
import { FAKE_OPENAI_MODEL_CATALOG } from "../fixtures/openai.js";
import { FAKE_API_KEY, FAKE_OPENAI_KEY } from "../fixtures/secrets.js";
import { cliEnv } from "../support/cli.js";
import { MOCK_LABEL, assertProtocolClean, messagesRequests, replyText, replyTools, sentMaxTokens, sentModels, startFakeAnthropic, toolUse } from "../support/fake-anthropic.js";
import { assertOpenAIProtocolClean, fnCall, openAIBodyOf, openAIModelsRequests, replyCalls, replyFinal, responsesRequests, startFakeOpenAI } from "../support/fake-openai.js";
import {
  DOC_SECTION,
  LIVE_LIMITS,
  LIVE_MAX_OUTPUT_TOKENS,
  MATH_BEFORE,
  OPENAI_LIVE_MAX_OUTPUT_TOKENS,
  README_BEFORE,
  anthropicCodeCheck,
  anthropicDocumentCheck,
  loopbackTarget,
  officialTarget,
  openAIModelsCheck,
  openAIReasoningCheck,
  openAIRoundCheck,
  targetRefusal,
} from "../live/live-checks.js";
import type { LiveProvider, LiveTarget } from "../live/live-checks.js";
import { LIVE_SWITCH_ENV } from "../live/live-support.js";

// No real key, model, address or live switch of this shell reaches the checks run here.
for (const name of [LIVE_SWITCH_ENV, ANTHROPIC_API_KEY_ENV, OPENAI_API_KEY_ENV, CODARYN_MODEL_ENV, CODARYN_OPENAI_MODEL_ENV, CODARYN_API_BASE_URL_ENV, CODARYN_OPENAI_API_BASE_URL_ENV]) {
  delete process.env[name];
}

const [LISTED] = FAKE_OPENAI_MODEL_CATALOG.map((model) => model.id);
const OPENAI_MODEL = LISTED ?? "";
const NOT_LISTED = "cdy-oai-not-listed";

/** A loopback target with the fake key and model, its address in the CLI's address variable. */
function fakeTarget(t: TestContext, provider: LiveProvider, address: string, model: string): LiveTarget {
  const netGuardLog = join(createSandbox(t).base, "net-guard.log");
  if (provider === "anthropic") {
    const env = cliEnv({ fakeApiKey: FAKE_API_KEY, extra: { [CODARYN_API_BASE_URL_ENV]: address, [CODARYN_MODEL_ENV]: model } });
    return loopbackTarget(provider, { address, key: FAKE_API_KEY, model, env, netGuardLog });
  }
  const env = cliEnv({ fakeOpenAiKey: FAKE_OPENAI_KEY, extra: { [CODARYN_OPENAI_API_BASE_URL_ENV]: address, [CODARYN_OPENAI_MODEL_ENV]: model } });
  return loopbackTarget(provider, { address, key: FAKE_OPENAI_KEY, model, env, netGuardLog });
}

/** The check must fail on its own assertion (not on an error of the harness). */
async function failsWith(check: Promise<unknown>, message: string): Promise<void> {
  const error = await check.then(
    () => null,
    (caught: unknown) => caught,
  );
  assert.ok(error instanceof AssertionError, `the check must fail on an assertion, got ${String(error)}`);
  assert.ok(error.message.includes(message), `expected "${message}", got: ${error.message}`);
}

const WITH_SECTION = `소개 문단.\n\n${DOC_SECTION}\n\n점검 한 줄.\n`;
const readReadme = (id: string) => toolUse(id, "read_file", { path: "README.md" });
const writeReadme = (id: string) => toolUse(id, "write_file", replaceTextArgs("README.md", README_BEFORE, "소개 문단.\n", WITH_SECTION));

test(`${MOCK_LABEL} LH-1 Anthropic 문서 점검: 읽기·쓰기·답이면 통과, 요청은 실제 점검의 상한(출력 토큰 1024, 모델 id)으로 셋`, { timeout: 60_000 }, async (t) => {
  const api = await startFakeAnthropic(t, [replyTools([readReadme("toolu_r1")]), replyTools([writeReadme("toolu_w1")]), replyText("절을 더했다.")]);
  const output = await anthropicDocumentCheck(t, fakeTarget(t, "anthropic", api.url, FAKE_MODEL_ENV));
  assert.deepEqual([output.status, output.usage.modelTurns], ["done", 3]);
  assert.equal(messagesRequests(api).length, 3);
  assertProtocolClean(api);
  assert.deepEqual(sentMaxTokens(api), [LIVE_MAX_OUTPUT_TOKENS, LIVE_MAX_OUTPUT_TOKENS, LIVE_MAX_OUTPUT_TOKENS]);
  assert.deepEqual(sentModels(api), [FAKE_MODEL_ENV, FAKE_MODEL_ENV, FAKE_MODEL_ENV]);
});

test(`${MOCK_LABEL} LH-2 Anthropic 문서 점검: 쓰지 않고 답만 하면 "검증되어야 한다"에서 실패`, { timeout: 60_000 }, async (t) => {
  const api = await startFakeAnthropic(t, [replyText("다 했다.")]);
  await failsWith(anthropicDocumentCheck(t, fakeTarget(t, "anthropic", api.url, FAKE_MODEL_ENV)), "the live document task should be verified");
  assert.equal(messagesRequests(api).length, 1);
});

test(`${MOCK_LABEL} LH-3 Anthropic 문서 점검: 읽기만 거듭하면 턴 상한 4에서 멈추고 실패(요청 넷, 다섯째 단계는 안 쓰임)`, { timeout: 60_000 }, async (t) => {
  const reads = [1, 2, 3, 4, 5].map((n) => replyTools([readReadme(`toolu_r${n}`)]));
  const api = await startFakeAnthropic(t, reads);
  await failsWith(anthropicDocumentCheck(t, fakeTarget(t, "anthropic", api.url, FAKE_MODEL_ENV)), "the live document task should be verified");
  assert.equal(messagesRequests(api).length, LIVE_LIMITS.maxModelTurns);
});

const readMath = toolUse("toolu_r1", "read_file", { path: "math.mjs" });
const fixMath = (newText: string) => toolUse("toolu_w1", "write_file", replaceTextArgs("math.mjs", MATH_BEFORE, "return a - b;", newText));

test(`${MOCK_LABEL} LH-4 Anthropic 코드 점검(U-101): 고치면 검증기 통과, check.mjs 그대로`, { timeout: 60_000 }, async (t) => {
  const api = await startFakeAnthropic(t, [replyTools([readMath]), replyTools([fixMath("return a + b;")]), replyText("고쳤다.")]);
  const output = await anthropicCodeCheck(t, fakeTarget(t, "anthropic", api.url, FAKE_MODEL_ENV));
  assert.deepEqual([output.status, output.verifiers[0]?.outcome], ["done", "pass"]);
  assert.equal(messagesRequests(api).length, 3);
  assertProtocolClean(api);
});

test(`${MOCK_LABEL} LH-5 Anthropic 코드 점검: 틀리게 고치면 "검증기를 통과해야 한다"에서 실패`, { timeout: 60_000 }, async (t) => {
  const api = await startFakeAnthropic(t, [replyTools([readMath]), replyTools([fixMath("return a * b;")]), replyText("고쳤다.")]);
  await failsWith(anthropicCodeCheck(t, fakeTarget(t, "anthropic", api.url, FAKE_MODEL_ENV)), "the live code task should pass its verifier");
  assert.equal(messagesRequests(api).length, 3);
});

test(`${MOCK_LABEL} LH-6 결과 모양: CLI가 실행 전에 멈추면(모델 없음) "실행 전에 멈췄다"에서 실패, 요청 없음`, { timeout: 60_000 }, async (t) => {
  const api = await startFakeAnthropic(t, []);
  await failsWith(anthropicDocumentCheck(t, fakeTarget(t, "anthropic", api.url, "")), "the CLI stopped before the run");
  assert.equal(api.requests.length, 0);
});

test(`${MOCK_LABEL} LH-7 OpenAI 점검 1 모델 목록: 목록에 있으면 통과, 없으면 "쓸 수 있는 모델"에서 실패(요청 하나씩)`, { timeout: 60_000 }, async (t) => {
  const listed = await startFakeOpenAI(t, [], { models: { models: FAKE_OPENAI_MODEL_CATALOG } });
  const output = await openAIModelsCheck(t, fakeTarget(t, "openai", listed.baseUrl, OPENAI_MODEL));
  assert.equal(output.status, "listed");
  assert.equal(openAIModelsRequests(listed).length, 1);
  const other = await startFakeOpenAI(t, [], { models: { models: FAKE_OPENAI_MODEL_CATALOG } });
  await failsWith(openAIModelsCheck(t, fakeTarget(t, "openai", other.baseUrl, NOT_LISTED)), "names a model this key can use");
  assert.equal(openAIModelsRequests(other).length, 1);
});

const readCall = fnCall("call_r1", "read_file", { path: "README.md" });
const writeCall = fnCall("call_w1", "write_file", replaceTextArgs("README.md", README_BEFORE, "소개 문단.\n", WITH_SECTION));

test(`${MOCK_LABEL} LH-8 OpenAI 점검 2·3: 추론 항목을 준 뒤 한 바퀴 돌면 둘 다 통과, 요청은 출력 토큰 4096·저장 없음`, { timeout: 60_000 }, async (t) => {
  const api = await startFakeOpenAI(t, [replyCalls([readCall], { reasoning: 1 }), replyCalls([writeCall]), replyFinal("절을 더했다.")]);
  const journal = await openAIRoundCheck(t, fakeTarget(t, "openai", api.baseUrl, OPENAI_MODEL));
  assert.equal(openAIReasoningCheck(t, journal), null, "C-11 is exercised and passes");
  const requests = responsesRequests(api);
  assert.equal(requests.length, 3);
  assertOpenAIProtocolClean(api);
  assert.deepEqual(
    requests.map((request) => [openAIBodyOf(request)["max_output_tokens"], openAIBodyOf(request)["model"]]),
    [1, 2, 3].map(() => [OPENAI_LIVE_MAX_OUTPUT_TOKENS, OPENAI_MODEL]),
  );
});

test(`${MOCK_LABEL} LH-9 OpenAI 점검 2: 도구 없이 답만 하면 "도구 결과"에서, 절 없이 한 바퀴 돌면 "검증되어야 한다"에서 실패, 기록은 단언 전에 넘어가 점검 3은 건너뜀 까닭을 냄`, { timeout: 60_000 }, async (t) => {
  const api = await startFakeOpenAI(t, [replyFinal("다 했다.")]);
  let kept: JournalEvent[] | null = null;
  await failsWith(
    openAIRoundCheck(t, fakeTarget(t, "openai", api.baseUrl, OPENAI_MODEL), (journal) => {
      kept = journal;
    }),
    "a tool call ran and its result went back",
  );
  assert.notEqual(kept, null, "check 3 still gets the journal");
  assert.match(openAIReasoningCheck(t, kept) ?? "", /no reasoning items/);

  // A full round (read, write, final reply) that leaves the section out fails on the verification.
  const noSection = fnCall("call_w1", "write_file", replaceTextArgs("README.md", README_BEFORE, "소개 문단.\n", "소개 문단.\n\n덧붙인 한 줄.\n"));
  const round = await startFakeOpenAI(t, [replyCalls([readCall]), replyCalls([noSection]), replyFinal("덧붙였다.")]);
  await failsWith(openAIRoundCheck(t, fakeTarget(t, "openai", round.baseUrl, OPENAI_MODEL)), "the live document task should be verified");
  assert.equal(responsesRequests(round).length, 3);
});

test("LH-10 OpenAI 점검 3: 기록이 없으면 건너뜀, 추론 항목이 마지막 응답에만 있으면 실패(요청 없음)", (t) => {
  assert.match(openAIReasoningCheck(t, null) ?? "", /did not get as far/);
  const response = (reasoningItems: number | undefined) => ({ type: "model_response", stop: "final", ...(reasoningItems === undefined ? {} : { reasoningItems }) }) as unknown as JournalEvent;
  assert.throws(() => openAIReasoningCheck(t, [response(undefined), response(1)]), /a later request carried the reasoning items back/);
});

test("LH-11 실제 API 차단: 공식 주소는 CODARYN_LIVE=1일 때만, 가짜 주소는 http://127.0.0.1:<포트>·주소 변수·망 가드가 모두 있을 때만", async (t) => {
  // The official target: refused while the switch is off (it is removed above), allowed only with it.
  for (const provider of ["anthropic", "openai"] as const) {
    assert.match(targetRefusal(officialTarget(provider)) ?? "", /used only by a live check \(CODARYN_LIVE=1\)/);
    assert.equal(targetRefusal(officialTarget(provider), "1"), null);
  }
  await assert.rejects(anthropicDocumentCheck(t, officialTarget("anthropic")), /^Error: refused: the official anthropic address/);
  await assert.rejects(openAIModelsCheck(t, officialTarget("openai")), /^Error: refused: the official openai address/);

  // A fake target whose address is the official one, another host or scheme, or no port.
  // small-followups (live-harness review L2): the IPv6 loopback, the all-hosts address and a userinfo that names
  // 127.0.0.1 before another host are refused too, so a host check widened like the guard's list shows here.
  const refused = [
    DEFAULT_ANTHROPIC_API_BASE_URL, "https://127.0.0.1:9", "http://localhost:9", "http://127.0.0.2:9", "http://127.0.0.1", "127.0.0.1:9",
    "http://[::1]:9", "http://0.0.0.0:9", "http://127.0.0.1:9@other.example:9",
  ];
  for (const address of refused) {
    assert.notEqual(targetRefusal(fakeTarget(t, "anthropic", address, FAKE_MODEL_ENV), "1"), null, address);
  }
  assert.notEqual(targetRefusal(fakeTarget(t, "openai", DEFAULT_OPENAI_API_BASE_URL, OPENAI_MODEL), "1"), null);
  await assert.rejects(anthropicCodeCheck(t, fakeTarget(t, "anthropic", DEFAULT_ANTHROPIC_API_BASE_URL, FAKE_MODEL_ENV)), /^Error: refused: a fake server address must be/);

  // A loopback address the CLI would not get, or no network guard.
  const good = fakeTarget(t, "anthropic", "http://127.0.0.1:9", FAKE_MODEL_ENV);
  assert.equal(targetRefusal(good), null);
  assert.match(targetRefusal({ ...good, address: "http://127.0.0.1:10" }) ?? "", /address variable/);
  assert.match(targetRefusal({ ...good, netGuardLog: null }) ?? "", /network guard/);
  // An official target given an address variable would not go to the official address.
  assert.match(targetRefusal({ ...officialTarget("anthropic"), env: good.env }, "1") ?? "", /passes no address variable/);
});

test(`${MOCK_LABEL} LH-12 망 가드 로그: CLI가 루프백 밖 호스트로 가려 한 줄이 로그에 있으면 LH-1 꼴 실행도 실패`, { timeout: 60_000 }, async (t) => {
  // small-followups (live-harness review L1): the run itself passes as LH-1's; a line the guard would have
  // written for another host (put there first, the guard only appends) makes the check fail on that assertion.
  const api = await startFakeAnthropic(t, [replyTools([readReadme("toolu_r1")]), replyTools([writeReadme("toolu_w1")]), replyText("절을 더했다.")]);
  const target = fakeTarget(t, "anthropic", api.url, FAKE_MODEL_ENV);
  assert.ok(target.netGuardLog !== null);
  writeFileSync(target.netGuardLog, "http://127.0.0.2:9\n");
  await failsWith(anthropicDocumentCheck(t, target), "the CLI tried to reach a host other than the loopback fake server");
});
