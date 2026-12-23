/**
 * The run parts of the real API checks (anthropic-live.ts, openai-live.ts) as functions that take
 * where the CLI sends its requests (a LiveTarget). Not a test file: importing it registers no test.
 *
 * - officialTarget: what the live checks use. The key and model variables come from this process,
 *   the CLI gets CHILD_ENV_ALLOWLIST plus those two (liveEnvWith) and no address variable, so it
 *   sends to the provider's official address. Refused unless CODARYN_LIVE=1.
 * - loopbackTarget: a fake server on http://127.0.0.1:<port> (tests/integration/l01-live-harness).
 *   The CLI gets the address variable and runs behind the network guard; anything else is refused.
 *
 * The limits, config files, tasks and assertions are the live checks' own; only the target differs.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { TestContext } from "node:test";
import {
  ANTHROPIC_API_KEY_ENV,
  CODARYN_API_BASE_URL_ENV,
  CODARYN_MODEL_ENV,
  CODARYN_OPENAI_API_BASE_URL_ENV,
  CODARYN_OPENAI_MODEL_ENV,
  JOURNAL_FILE_NAME,
  OPENAI_API_KEY_ENV,
  RUNS_DIR_NAME,
  STATE_DIR_NAME,
} from "../../src/contracts/index.js";
import type { CliErrorOutput, CliOutput, JournalEvent, Limits, ModelsOutput } from "../../src/contracts/index.js";
import { writeAnthropicTask, writeConfigFile } from "../fixtures/anthropic.js";
import { createSandbox, writeWorkspaceFile } from "../fixtures/builders.js";
import type { Sandbox } from "../fixtures/builders.js";
import { writeOpenAITask } from "../fixtures/openai.js";
import { startCli } from "../support/cli.js";
import type { CliRun } from "../support/cli.js";
import { findLeaks, readTreeTexts } from "../support/leak.js";
import { LIVE_SWITCH_ENV, jsonLine, liveEnvWith } from "./live-support.js";

export const LIVE_LIMITS: Limits = { maxModelTurns: 4, maxToolCalls: 4, maxTotalTokens: 30_000, maxDurationMs: 180_000 };
export const LIVE_MAX_OUTPUT_TOKENS = 1024;
export const LIVE_MAX_RETRIES = 1;

export const OPENAI_LIVE_LIMITS: Limits = { maxModelTurns: 4, maxToolCalls: 4, maxTotalTokens: 40_000, maxDurationMs: 180_000 };
export const OPENAI_LIVE_MAX_OUTPUT_TOKENS = 4096;
export const OPENAI_LIVE_MAX_RETRIES = 1;

export type LiveProvider = "anthropic" | "openai";

/** The variables of each provider: the two a live check needs, and the address one it never passes. */
export const LIVE_PROVIDER_ENVS: Readonly<Record<LiveProvider, { readonly keyEnv: string; readonly modelEnv: string; readonly addressEnv: string }>> = {
  anthropic: { keyEnv: ANTHROPIC_API_KEY_ENV, modelEnv: CODARYN_MODEL_ENV, addressEnv: CODARYN_API_BASE_URL_ENV },
  openai: { keyEnv: OPENAI_API_KEY_ENV, modelEnv: CODARYN_OPENAI_MODEL_ENV, addressEnv: CODARYN_OPENAI_API_BASE_URL_ENV },
};

/** The variables a live check of that provider needs (besides CODARYN_LIVE=1). */
export function liveNames(provider: LiveProvider): readonly [string, string] {
  const { keyEnv, modelEnv } = LIVE_PROVIDER_ENVS[provider];
  return [keyEnv, modelEnv];
}

export interface LiveTarget {
  readonly provider: LiveProvider;
  /** "official": no address variable, so the provider's official address. Else a fake server's. */
  readonly address: "official" | string;
  /** The key the CLI gets; every output and record is searched for it first. */
  readonly key: string;
  /** The model id the CLI gets (OpenAI check 1 looks for it in the list). */
  readonly model: string;
  /** The CLI's whole environment. */
  readonly env: NodeJS.ProcessEnv;
  /** The network guard's log (loopback targets only): the CLI may reach no other host. */
  readonly netGuardLog: string | null;
}

/** The live checks' target. Built from this process's variables; refused without CODARYN_LIVE=1. */
export function officialTarget(provider: LiveProvider): LiveTarget {
  const { keyEnv, modelEnv } = LIVE_PROVIDER_ENVS[provider];
  return {
    provider,
    address: "official",
    key: process.env[keyEnv] ?? "",
    model: process.env[modelEnv] ?? "",
    env: liveEnvWith(liveNames(provider)),
    netGuardLog: null,
  };
}

/** A fake server's target. The caller builds `env` (it must carry the address, key and model). */
export function loopbackTarget(
  provider: LiveProvider,
  options: { readonly address: string; readonly key: string; readonly model: string; readonly env: NodeJS.ProcessEnv; readonly netGuardLog: string },
): LiveTarget {
  return { provider, ...options };
}

/**
 * Why the target must not be used, or null. The official address only with CODARYN_LIVE=1 and no
 * address variable; any other address only as http://127.0.0.1:<port>, named by the CLI's address
 * variable, with the network guard on. Every check calls it before starting the CLI.
 */
export function targetRefusal(target: LiveTarget, liveSwitch: string | undefined = process.env[LIVE_SWITCH_ENV]): string | null {
  const addressNames = Object.values(LIVE_PROVIDER_ENVS).map((envs) => envs.addressEnv);
  if (target.address === "official") {
    if (liveSwitch !== "1") return `the official ${target.provider} address is used only by a live check (${LIVE_SWITCH_ENV}=1)`;
    if (addressNames.some((name) => target.env[name] !== undefined)) return "an official target passes no address variable";
    return null;
  }
  let url: URL;
  try {
    url = new URL(target.address);
  } catch {
    return "the fake server address is not a URL";
  }
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.port === "") {
    return "a fake server address must be http://127.0.0.1:<port>";
  }
  if (target.env[LIVE_PROVIDER_ENVS[target.provider].addressEnv] !== target.address) return "the CLI must get the fake server address in its address variable";
  if (target.netGuardLog === null) return "a fake server run needs the network guard";
  return null;
}

/** Starts the CLI for the target, after the refusal check; with a guard log, no other host was tried. */
async function targetRun(target: LiveTarget, sb: Sandbox, args: readonly string[], timeoutMs: number): Promise<CliRun> {
  const refusal = targetRefusal(target);
  if (refusal !== null) throw new Error(`refused: ${refusal}`);
  const log = target.netGuardLog;
  const run = await startCli(args, { cwd: sb.base, env: target.env, timeoutMs, ...(log === null ? {} : { netGuardLog: log }) }).done;
  if (log !== null) {
    const blocked = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter((line) => line !== "") : [];
    assert.deepEqual(blocked, [], "the CLI tried to reach a host other than the loopback fake server");
  }
  return run;
}

/** Outputs and records searched for the key, before anything else is looked at. */
function keySources(sb: Sandbox, run: CliRun) {
  const stateDir = join(sb.workspace, STATE_DIR_NAME);
  return [{ label: "stdout", text: run.stdout }, { label: "stderr", text: run.stderr }, ...(existsSync(stateDir) ? readTreeTexts(stateDir, sb.workspace) : [])];
}

export type LiveRunOutput = Extract<CliOutput, { kind: "run" }>;

const ANTHROPIC_CONFIG = {
  schemaVersion: 1,
  maxOutputTokens: LIVE_MAX_OUTPUT_TOKENS,
  maxRetries: LIVE_MAX_RETRIES,
  requestTimeoutMs: 120_000,
};

/** Runs the task through the CLI, checks the key first, then returns the run's JSON output. */
async function anthropicRun(t: TestContext, target: LiveTarget, sb: Sandbox, taskPath: string): Promise<LiveRunOutput> {
  const configPath = writeConfigFile(sb, ANTHROPIC_CONFIG);
  const run = await targetRun(target, sb, ["run", "--task", taskPath, "--config", configPath], 240_000);

  // The key check comes first, so a leak is reported by variant name before any output is shown.
  assert.deepEqual(findLeaks(keySources(sb, run), [target.key]), [], "the API key must not appear in any output or record");

  assert.equal(run.timedOut, false, "the CLI must finish within 4 minutes");
  const output = jsonLine(run.stdout);
  if (output.kind !== "run") assert.fail(`the CLI stopped before the run: ${output.code} (${output.message})`);
  t.diagnostic(
    `status=${output.status} reason=${output.reason} turns=${output.usage.modelTurns} ` +
      `inputTokens=${String(output.usage.inputTokens)} outputTokens=${String(output.usage.outputTokens)}`,
  );
  assert.equal(output.provider, "anthropic");
  assert.ok(output.usage.modelTurns <= LIVE_LIMITS.maxModelTurns, "the turn cap must hold");
  return output;
}

export const README_BEFORE = "# 점검용 문서\n\n소개 문단.\n";
/** What the document tasks' verifier looks for in README.md. */
export const DOC_SECTION = "## 점검";

/** Anthropic 1: a small document task (file_rules verifier). */
export async function anthropicDocumentCheck(t: TestContext, target: LiveTarget): Promise<LiveRunOutput> {
  const sb = createSandbox(t);
  writeWorkspaceFile(sb, "README.md", README_BEFORE);
  const taskPath = writeAnthropicTask(sb, {
    id: "live-check",
    goal:
      "README.md 끝에 '## 점검' 제목과 그 아래 한 줄 설명을 추가한다. " +
      "read_file로 읽고 그 hash를 expectedHash로 넣어 write_file의 replace_text로 바꾼다. 다른 파일은 건드리지 않는다.",
    workflow: "document",
    limits: LIVE_LIMITS,
    verifiers: [{ id: "doc", kind: "file_rules", rules: [{ type: "contains", path: "README.md", text: DOC_SECTION }] }],
  });
  const output = await anthropicRun(t, target, sb, taskPath);
  assert.equal(output.status, "done", "the live document task should be verified");
  assert.ok(readFileSync(join(sb.workspace, "README.md"), "utf8").startsWith(README_BEFORE), "the original text stays");
  return output;
}

export const MATH_BEFORE = "export function add(a, b) {\n  return a - b;\n}\n";
export const CHECK = [
  'import { add } from "./math.mjs";',
  "if (add(2, 3) !== 5 || add(-1, 1) !== 0) {",
  '  console.error("add is wrong");',
  "  process.exit(1);",
  "}",
  'console.log("add is right");',
  "",
].join("\n");

/** Anthropic 2 (U-101): a small code task whose command verifier (check.mjs, protected) must pass. */
export async function anthropicCodeCheck(t: TestContext, target: LiveTarget): Promise<LiveRunOutput> {
  const sb = createSandbox(t);
  writeWorkspaceFile(sb, "math.mjs", MATH_BEFORE);
  writeWorkspaceFile(sb, "check.mjs", CHECK);
  const taskPath = writeAnthropicTask(sb, {
    id: "live-code",
    goal:
      "math.mjs의 add 함수가 두 수를 더하도록 고친다. read_file로 읽고 그 hash를 expectedHash로 넣어 " +
      "write_file의 replace_text로 바꾼다. check.mjs와 다른 파일은 건드리지 않는다. 다 하면 도구 없이 짧게 답한다.",
    workflow: "code",
    limits: LIVE_LIMITS,
    // The verifier is the person's own check; the model cannot write it (protectedPaths).
    verifiers: [{ id: "check", kind: "command", executable: process.execPath, args: ["check.mjs"] }],
    extraTop: { policy: { commands: [], network: "deny", destructive: "deny", restorePathTokens: false, protectedPaths: ["check.mjs"] } },
  });
  const output = await anthropicRun(t, target, sb, taskPath);
  assert.equal(output.status, "done", "the live code task should pass its verifier");
  assert.equal(output.verifiers[0]?.outcome, "pass");
  assert.equal(readFileSync(join(sb.workspace, "check.mjs"), "utf8"), CHECK, "the check stays as written");
  assert.match(readFileSync(join(sb.workspace, "math.mjs"), "utf8"), /a\s*\+\s*b/);
  return output;
}

/** The config file of every OpenAI check: openai, its caps, no address (the target decides). */
const OPENAI_CONFIG = {
  schemaVersion: 1,
  provider: "openai",
  providers: { openai: { maxOutputTokens: OPENAI_LIVE_MAX_OUTPUT_TOKENS, maxRetries: OPENAI_LIVE_MAX_RETRIES, requestTimeoutMs: 120_000 } },
};

/** OpenAI 1: the model list has at least one model and the target's model. */
export async function openAIModelsCheck(t: TestContext, target: LiveTarget): Promise<ModelsOutput> {
  const sb = createSandbox(t);
  const configPath = writeConfigFile(sb, OPENAI_CONFIG);
  const run = await targetRun(target, sb, ["models", "--provider", "openai", "--config", configPath, "--json"], 150_000);
  assert.deepEqual(findLeaks([{ label: "stdout", text: run.stdout }, { label: "stderr", text: run.stderr }], [target.key]), [], "the API key must not appear in any output");
  assert.equal(run.timedOut, false);
  const output = jsonLine<ModelsOutput | CliErrorOutput>(run.stdout);
  if (output.kind !== "models") assert.fail(`the CLI stopped: ${output.code} (${output.message})`);
  t.diagnostic(`status=${output.status} models=${output.models.length} configuredModelListed=${output.models.some((entry) => entry.id === target.model)}`);
  assert.equal(output.status, "listed");
  assert.ok(output.models.length >= 1, "the key can use at least one model");
  assert.ok(output.models.some((entry) => entry.id === target.model), `${CODARYN_OPENAI_MODEL_ENV} names a model this key can use`);
  return output;
}

/**
 * OpenAI 2: one tool round through the CLI (read_file, write_file, then a final reply). `keep` gets
 * the run's journal as soon as it is read, before the assertions, for check 3.
 */
export async function openAIRoundCheck(t: TestContext, target: LiveTarget, keep: (journal: JournalEvent[]) => void = () => undefined): Promise<JournalEvent[]> {
  const sb = createSandbox(t);
  writeWorkspaceFile(sb, "README.md", README_BEFORE);
  const configPath = writeConfigFile(sb, OPENAI_CONFIG);
  const taskPath = writeOpenAITask(sb, {
    id: "live-openai-round",
    goal:
      "README.md 끝에 '## 점검' 제목과 그 아래 한 줄 설명을 추가한다. " +
      "read_file로 읽고 그 hash를 expectedHash로 넣어 write_file의 replace_text로 바꾼다. 다른 파일은 건드리지 않는다. 다 하면 도구 없이 짧게 답한다.",
    model: null,
    maxOutputTokens: null,
    limits: OPENAI_LIVE_LIMITS,
    verifiers: [{ id: "doc", kind: "file_rules", rules: [{ type: "contains", path: "README.md", text: DOC_SECTION }] }],
  });
  const run = await targetRun(target, sb, ["run", "--task", taskPath, "--config", configPath], 240_000);

  // The key check comes first, so a leak is reported by variant name before any output is shown.
  assert.deepEqual(findLeaks(keySources(sb, run), [target.key]), [], "the API key must not appear in any output or record");

  assert.equal(run.timedOut, false, "the CLI must finish within 4 minutes");
  const output = jsonLine(run.stdout);
  if (output.kind !== "run") assert.fail(`the CLI stopped before the run: ${output.code} (${output.message})`);
  const journalPath = join(sb.workspace, STATE_DIR_NAME, RUNS_DIR_NAME, output.runId, JOURNAL_FILE_NAME);
  const journal = readFileSync(journalPath, "utf8").split(/\r?\n/).filter((line) => line !== "").map((line) => JSON.parse(line) as JournalEvent);
  keep(journal);
  const responses = journal.filter((event): event is Extract<JournalEvent, { type: "model_response" }> => event.type === "model_response");
  t.diagnostic(
    `status=${output.status} reason=${output.reason} turns=${output.usage.modelTurns} toolCalls=${output.usage.toolCalls} ` +
      `inputTokens=${String(output.usage.inputTokens)} outputTokens=${String(output.usage.outputTokens)} ` +
      `reasoningItems=${responses.map((event) => event.reasoningItems ?? 0).join(",")}`,
  );
  assert.equal(output.provider, "openai");
  assert.ok(output.usage.modelTurns <= OPENAI_LIVE_LIMITS.maxModelTurns, "the turn cap must hold");
  assert.ok(journal.some((event) => event.type === "tool_result" && event.result.ok), "a tool call ran and its result went back");
  assert.equal(responses.at(-1)?.stop, "final", "the round ends with a final reply");
  assert.equal(output.status, "done", "the live document task should be verified");
  assert.ok(readFileSync(join(sb.workspace, "README.md"), "utf8").startsWith(README_BEFORE), "the original text stays");
  return journal;
}

/**
 * OpenAI 3 (C-11): reads check 2's journal, sends nothing. Returns why it is skipped, or null when a
 * response that returned reasoning items was followed by a later response of the same run.
 */
export function openAIReasoningCheck(t: TestContext, journal: readonly JournalEvent[] | null): string | null {
  if (journal === null) return "check 2 did not get as far as a journal";
  const responses = journal.filter((event): event is Extract<JournalEvent, { type: "model_response" }> => event.type === "model_response");
  const first = responses.findIndex((event) => (event.reasoningItems ?? 0) > 0);
  if (first === -1) return "the model returned no reasoning items, so C-11 was not exercised; run again with a reasoning model";
  t.diagnostic(`reasoning items first returned at response ${first + 1} of ${responses.length}`);
  // The adapter keeps those items in memory and sends them back with the next request (SP-5,
  // DR-31 (c)). A later response of the same run is the API accepting them without a stored state.
  assert.ok(responses.length > first + 1, "a later request carried the reasoning items back and got a response");
  assert.equal(journal.some((event) => event.type === "model_error"), false, "no model error in the run");
  return null;
}
