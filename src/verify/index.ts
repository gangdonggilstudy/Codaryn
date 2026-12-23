/**
 * Verifier runner: `command` (exit code), `file_rules` (literal file checks, and from U-116 the
 * Markdown rules of `./markdown.ts`) and, from G-D, `data_checks` (VF-04, `./data-checks.ts`,
 * tables read with `src/tabular`).
 * Nothing here uses Git. Every path goes through `Workspace.resolve`.
 *
 * Also exports `createIntegrityChecker` (U-1, K2, `./integrity.ts`): the SHA-256 list of protected
 * material that the engine compares around each verification round, and `createInventoryChecker`
 * (VF-05, DR-6, `./inventory.ts`): the file inventory an apply run checks its actions against.
 */

import { stat } from "node:fs/promises";

import {
  DEFAULT_COMMAND_TIMEOUT_MS,
  MARKDOWN_RULE_LIMITS,
  MARKDOWN_RULE_TYPES,
  MAX_COMMAND_OUTPUT_BYTES,
  markdownRuleLabel,
} from "../contracts/index.js";
import type {
  CommandVerifierConfig,
  FileRule,
  FileRulesVerifierConfig,
  MarkdownFileRule,
  PrivacyGateway,
  RawVerifierResult,
  RunCommandPayload,
  VerifierConfig,
  VerifierOutcome,
  VerifierRunner,
  Workspace,
} from "../contracts/index.js";
import { runDataChecksVerifier, safeTextHead } from "./data-checks.js";
import { checkMarkdownHeadings, checkMarkdownLinks } from "./markdown.js";
import { createRawVerifierResult } from "./result.js";
import { FILE_NOT_JUDGED_NOTE, fileRulesNotComparedLimit, unreadablePathSet } from "./unreadable.js";
import type { PathSet } from "../policy/path-set.js";

export { createIntegrityChecker } from "./integrity.js";
export { createInventoryChecker } from "./inventory.js";
export type { InventoryCheckerOptions } from "./inventory.js";
export { createRawVerifierResult } from "./result.js";
export type { RawVerifierResultInput } from "./result.js";

export interface CommandRunRequest {
  readonly executable: string;
  readonly args: readonly string[];
  readonly cwdAbsolute: string;
  readonly timeoutMs: number;
}

export interface CommandSpawnFailure {
  readonly spawnFailed: true;
  readonly message: string;
}

/** Same shape as the runner exported by `src/tools` (`createCommandRunner`). Injected, not imported. */
export interface CommandRunner {
  run(
    request: CommandRunRequest,
    signal: AbortSignal,
  ): Promise<RunCommandPayload | CommandSpawnFailure>;
}

export interface VerifierRunnerOptions {
  readonly workspace: Workspace;
  readonly commandRunner: CommandRunner;
  /**
   * U-223 (bundle A, A-7, R-6): the run's unreadable paths, every source united
   * (ResolvedTaskSpec.unreadablePaths). data_checks writes no number read from a source under them.
   * Absent: none. The CLI's and the app's assembly pass it once a parser takes the field (A-6).
   */
  readonly unreadablePaths?: readonly string[];
  /**
   * U-258 (PM, F-1): the run's group size k (ResolvedTaskSpec.minGroupSize). data_checks compares a
   * grouped aggregate over a source under unreadable paths for the groups of at least k rows only.
   * Absent: DEFAULT_MIN_GROUP_SIZE (5); never below 5.
   */
  readonly minGroupSize?: number;
  /**
   * verify-cut-mask (T-6: a verifier does not cut raw text): the run's mask, so a text the runner
   * shortens for its evidence or checks is masked first and cut after, never inside a privacy token.
   * Null when the text cannot be masked; the text is then not shown. The CLI's and the app's assembly
   * and the apply pass the run's gateway (`verifierMaskOf`), as they pass its unreadable paths.
   * Absent (tests and callers outside a run; a real run always passes one): texts are cut as they
   * are and table cells are not asked about.
   */
  readonly mask?: VerifierTextMask;
}

/** verify-cut-mask: a text as the run's gate masks it, or null when it cannot be masked. */
export type VerifierTextMask = (text: string) => string | null;

/** verify-cut-mask: the runner's mask made from a run's privacy gateway. */
export function verifierMaskOf(privacy: PrivacyGateway): VerifierTextMask {
  return (text) => {
    try {
      const masked = privacy.mask(text);
      return masked.ok ? masked.text : null;
    } catch {
      return null;
    }
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** command-evidence-mask (D2): stands for the first of two streams that both reached the capture limit. */
const STREAM_NOT_SHOWN = "[... this stream reached the capture limit too and is not shown ...]";

/**
 * The command output for the evidence, as the runner returned it (T-6: raw text is never cut here;
 * the engine masks first and cuts afterwards), except for the D2 case below.
 *
 * When the runner dropped output, a stream may end at an arbitrary byte, possibly inside a secret.
 * The contract has the engine drop the trailing slack of truncated evidence, so a stream that may
 * have been cut goes last. Only a stream longer than MAX_COMMAND_OUTPUT_BYTES can have reached the
 * runner's capture limit. When both did, the first one's raw end lies more than
 * MAX_COMMAND_OUTPUT_BYTES from either end of the evidence only while masking makes neither stream
 * shorter. command-evidence-mask (D2, privacy.md 6): when the run's mask does make one shorter (long
 * registered values become short tokens), that end can come within what the engine keeps, so the
 * first stream is left out for a fixed note; a stream the mask cannot mask counts as shorter. Without
 * registered values masking shortens nothing and the evidence is as before.
 */
function commandOutput(ran: RunCommandPayload, mask: VerifierTextMask | undefined): string {
  const streams = [
    { label: "stdout", text: ran.stdout },
    { label: "stderr", text: ran.stderr },
  ].filter((stream) => stream.text.length > 0);
  if (ran.truncated) {
    const mayBeCut = (text: string): boolean => Buffer.byteLength(text, "utf8") > MAX_COMMAND_OUTPUT_BYTES;
    streams.sort((a, b) => Number(mayBeCut(a.text)) - Number(mayBeCut(b.text)));
    const shorter = (text: string): boolean => {
      const masked = mask === undefined ? text : mask(text);
      return masked === null || Buffer.byteLength(masked, "utf8") < Buffer.byteLength(text, "utf8");
    };
    const [first, last] = streams;
    if (first !== undefined && last !== undefined && mayBeCut(first.text) && mayBeCut(last.text) && (shorter(first.text) || shorter(last.text))) {
      streams[0] = { label: first.label, text: STREAM_NOT_SHOWN };
    }
  }
  return streams.map((stream) => `\n${stream.label}:\n${stream.text}`).join("");
}

const COMMAND_LIMITS: readonly string[] = [
  "only the exit code is compared; the command's output and what the command itself covers are not judged",
];

async function runCommandVerifier(
  config: CommandVerifierConfig,
  workspace: Workspace,
  commandRunner: CommandRunner,
  signal: AbortSignal,
  mask: VerifierTextMask | undefined,
): Promise<RawVerifierResult> {
  const expected = config.expectExitCode ?? 0;
  const cwd = config.cwd ?? ".";
  // command-evidence-mask (L1): each part is masked as written, then the list is made a JSON literal,
  // where a value split by LF or TAB would read `\n` or `\t` and the gate's split-value rule no longer
  // finds it. Tokens read the same in the literal. A part that cannot be masked hides the whole list.
  const parts = [config.executable, ...config.args];
  const shownParts = mask === undefined ? parts : parts.map(mask);
  const command = shownParts.some((part) => part === null) ? TEXT_NOT_MASKED : JSON.stringify(shownParts);
  const checked = [`exit code of ${command} in "${cwd}" equals ${expected}`];
  const result = (outcome: VerifierOutcome, evidence: string, evidenceTruncated = false): RawVerifierResult =>
    createRawVerifierResult({
      id: config.id,
      kind: "command",
      outcome,
      evidence,
      evidenceTruncated,
      checked,
      limits: COMMAND_LIMITS,
    });

  if (signal.aborted) return result("inconclusive", "cancelled before the command started");

  const resolved = await workspace.resolve(cwd, "cwd");
  if (!resolved.ok) {
    return result("inconclusive", `working directory rejected (${resolved.code}); the command was not run`);
  }

  const ran = await commandRunner.run(
    {
      executable: config.executable,
      args: config.args,
      cwdAbsolute: resolved.path.absolute,
      timeoutMs: config.timeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS,
    },
    signal,
  );

  if ("spawnFailed" in ran) {
    return result("inconclusive", `the command could not be started: ${ran.message}`);
  }
  const output = commandOutput(ran, mask);
  const cut = ran.truncated;
  if (ran.timedOut) return result("inconclusive", `the command timed out${output}`, cut);
  if (signal.aborted) return result("inconclusive", `cancelled while the command was running${output}`, cut);
  if (ran.exitCode === null) {
    return result("inconclusive", `the command did not exit normally${output}`, cut);
  }
  return result(
    ran.exitCode === expected ? "pass" : "fail",
    `exit code ${ran.exitCode}, expected ${expected}${output}`,
    cut,
  );
}

type RuleState = "held" | "not_held" | "undecided";

interface RuleVerdict {
  readonly state: RuleState;
  readonly note: string;
  /** U-276: not compared, since a file it looks at is under unreadable paths. */
  readonly notCompared?: true;
}

const FILE_NOT_JUDGED: RuleVerdict = { state: "undecided", note: FILE_NOT_JUDGED_NOTE, notCompared: true };

/** A rule text's JSON literal is shown whole up to this many UTF-16 units, else its head and `..."`. */
const DESCRIBED_TEXT_MAX = 80;
const DESCRIBED_TEXT_HEAD = 77;
/** verify-cut-mask: what stands for a rule text the run's mask could not mask. */
const TEXT_NOT_MASKED = "(a text that could not be masked)";

/**
 * verify-cut-mask (T-6, privacy.md 5 "masked, then cut"): the text is masked first and cut after,
 * so a registered value the cut would split becomes a whole token or goes. Without secrets the mask
 * leaves the text as it is, and the cut is today's (77 units, except that it no longer splits a
 * surrogate pair). command-evidence-mask (L1): the text is masked as written and only then made a
 * JSON literal, so a value split by LF or TAB is still found (in the literal it reads `\n` or `\t`).
 * evidence-lows (Low-2): the literal is masked once more before the cut, for a value that holds written
 * escapes (a key file stored with `\n` as two characters): only the literal of the unescaped text holds
 * it. The tokens of the first masking read the same in the literal and stay as they are.
 */
function describeText(text: string, mask: VerifierTextMask | undefined): string {
  const masked = mask === undefined ? text : mask(text);
  if (masked === null) return TEXT_NOT_MASKED;
  const literal = JSON.stringify(masked);
  const shown = mask === undefined ? literal : mask(literal);
  if (shown === null) return TEXT_NOT_MASKED;
  return shown.length <= DESCRIBED_TEXT_MAX ? shown : `${safeTextHead(shown, DESCRIBED_TEXT_HEAD)}..."`;
}

/** verify-cut-mask: a Markdown rule whose listed headings are masked, before its label cuts them. */
function maskedMarkdownRule(rule: MarkdownFileRule, mask: VerifierTextMask | undefined): MarkdownFileRule {
  if (mask === undefined || rule.type !== "markdown_headings") return rule;
  return { ...rule, headings: rule.headings.map((heading) => ({ ...heading, text: mask(heading.text) ?? TEXT_NOT_MASKED })) };
}

function describeRule(rule: FileRule, mask: VerifierTextMask | undefined): string {
  switch (rule.type) {
    case "exists":
      return `"${rule.path}" exists`;
    case "absent":
      return `"${rule.path}" is absent`;
    case "contains":
      return `"${rule.path}" contains the literal text ${describeText(rule.text, mask)}`;
    case "not_contains":
      return `"${rule.path}" does not contain the literal text ${describeText(rule.text, mask)}`;
    case "markdown_headings":
    case "markdown_links":
      // U-116: the contract's label (the headings listed, as the evidence lists them).
      return markdownRuleLabel(maskedMarkdownRule(rule, mask));
  }
}

const isMarkdownRule = (rule: FileRule): rule is MarkdownFileRule => (MARKDOWN_RULE_TYPES as readonly string[]).includes(rule.type);

async function checkRule(
  rule: FileRule,
  workspace: Workspace,
  signal: AbortSignal,
  unreadable: PathSet | null,
  mask?: VerifierTextMask,
): Promise<RuleVerdict> {
  // U-276 (Codex V-28 H1): a rule on a file under the run's unreadable paths is not compared, whatever
  // it checks and whether the file is there: its verdict would tell the model about the file.
  if (unreadable !== null && typeof rule.path === "string") {
    const where = await workspace.resolve(rule.path, "read");
    if (where.ok && (await unreadable.coversEffective(where.path.relative, workspace))) return FILE_NOT_JUDGED;
  }
  // U-116: the Markdown rules read their file themselves (up to MAX_MARKDOWN_RULE_FILE_BYTES); they
  // look at the signal between their long steps (R-89 M-1, L-2). U-276: and a link target's place.
  const isUnreadable = unreadable === null ? undefined : (relative: string): Promise<boolean> => unreadable.coversEffective(relative, workspace);
  const markdown = { signal, ...(isUnreadable === undefined ? {} : { isUnreadable }), ...(mask === undefined ? {} : { mask }) };
  if (rule.type === "markdown_headings") return checkMarkdownHeadings(rule, workspace, markdown);
  if (rule.type === "markdown_links") return checkMarkdownLinks(rule, workspace, markdown);
  const resolved = await workspace.resolve(rule.path, "read");
  if (!resolved.ok) return { state: "undecided", note: `path rejected (${resolved.code})` };

  if (rule.type === "exists" || rule.type === "absent") {
    let present: boolean;
    try {
      await stat(resolved.path.absolute);
      present = true;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT" && code !== "ENOTDIR") {
        return { state: "undecided", note: `could not inspect the path (${code ?? "unknown error"})` };
      }
      present = false;
    }
    const held = rule.type === "exists" ? present : !present;
    return { state: held ? "held" : "not_held", note: present ? "present" : "not present" };
  }

  // U-238 (ne-verify R-107 O-1): the run's signal ends the read's waits between tries (U-213), as the
  // read tools' do; a read the signal cut short says so instead of a read failure.
  const read = await workspace.readText(resolved.path, { signal });
  if (!read.ok && read.code === "io_error" && signal.aborted) {
    return { state: "undecided", note: "cancelled while this rule was checked" };
  }
  if (!read.ok) {
    // A missing file cannot contain required text. For not_contains it stays undecided:
    // reporting "held" for a file that was never read would be a false pass.
    if (read.code === "not_found" && rule.type === "contains") {
      return { state: "not_held", note: "file not found" };
    }
    return { state: "undecided", note: `file could not be read (${read.code})` };
  }
  const found = read.snapshot.text.includes(rule.text);
  const held = rule.type === "contains" ? found : !found;
  return { state: held ? "held" : "not_held", note: found ? "text found" : "text not found" };
}

async function runFileRulesVerifier(
  config: FileRulesVerifierConfig,
  workspace: Workspace,
  signal: AbortSignal,
  unreadable: PathSet | null = null,
  mask?: VerifierTextMask,
): Promise<RawVerifierResult> {
  const rules = Array.isArray(config.rules) ? config.rules : [];
  if (rules.length === 0) {
    return createRawVerifierResult({
      id: config.id,
      kind: "file_rules",
      outcome: "inconclusive",
      evidence: "the verifier has no rules, so nothing was checked",
      checked: ["that the verifier has at least one rule"],
      limits: [],
    });
  }

  const checked: string[] = [];
  const lines: string[] = [];
  let failed = false;
  let undecided = false;
  let notCompared = 0;
  for (const rule of rules) {
    const label = describeRule(rule, mask);
    checked.push(label);
    let verdict: RuleVerdict;
    if (signal.aborted) {
      verdict = { state: "undecided", note: "cancelled before this rule was checked" };
    } else {
      try {
        verdict = await checkRule(rule, workspace, signal, unreadable, mask);
      } catch (error) {
        verdict = { state: "undecided", note: `check failed: ${errorMessage(error)}` };
      }
    }
    if (verdict.state === "not_held") failed = true;
    if (verdict.state === "undecided") undecided = true;
    if (verdict.notCompared === true) notCompared += 1;
    lines.push(`${verdict.state.replace("_", " ")}: ${label} (${verdict.note})`);
  }

  const limits: string[] = [];
  if (rules.some((rule) => rule.type === "contains" || rule.type === "not_contains")) {
    limits.push("text rules are literal substring matches; structure, meaning and link targets are not checked");
  }
  if (rules.some(isMarkdownRule)) limits.push(...MARKDOWN_RULE_LIMITS);
  if (notCompared > 0) limits.push(fileRulesNotComparedLimit(notCompared, rules.length));
  return createRawVerifierResult({
    id: config.id,
    kind: "file_rules",
    outcome: failed ? "fail" : undecided ? "inconclusive" : "pass",
    evidence: lines.join("\n"),
    checked,
    limits,
  });
}

export function createVerifierRunner(options: VerifierRunnerOptions): VerifierRunner {
  const { workspace, commandRunner, unreadablePaths, minGroupSize, mask } = options;
  // U-276: file_rules judges the run's unreadable paths as data_checks does.
  const unreadable = unreadablePathSet(unreadablePaths);
  return {
    async run(config: VerifierConfig, signal: AbortSignal): Promise<RawVerifierResult> {
      try {
        if (config.kind === "command") {
          return await runCommandVerifier(config, workspace, commandRunner, signal, mask);
        }
        if (config.kind === "file_rules") {
          return await runFileRulesVerifier(config, workspace, signal, unreadable, mask);
        }
        if (config.kind === "data_checks") {
          return await runDataChecksVerifier(config, workspace, signal, {
            ...(unreadablePaths === undefined ? {} : { unreadablePaths }),
            ...(minGroupSize === undefined ? {} : { minGroupSize }),
            ...(mask === undefined ? {} : { mask }),
          });
        }
      } catch (error) {
        return createRawVerifierResult({
          id: config.id,
          kind: config.kind,
          outcome: "inconclusive",
          evidence: `the verifier could not complete: ${errorMessage(error)}`,
          checked: [`verifier "${config.id}" (${config.kind}) was attempted`],
          limits: [],
        });
      }
      throw new TypeError("unknown verifier kind");
    },
  };
}
