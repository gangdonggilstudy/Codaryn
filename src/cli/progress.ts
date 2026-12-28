/**
 * U-8: one progress line on stderr per notable journal record, while the run goes on.
 * Lines are built from the masked records only, masked again with the run's privacy gateway, then
 * key shapes are hidden and control characters replaced (finalLine, N-23(h)), so neither a secret,
 * a key shape nor a model-written name reaches the
 * terminal as is. Tool names outside every tool list are not shown (U-267: the task type tools are
 * named, ALL_TOOL_NAMES, as the renderer names them). A failing write is ignored:
 * progress never changes the run. stdout keeps its single JSON line.
 * DR-43 (b), review R-31 L-1: a record may give several lines; the run's start names, one line
 * each, what the task type's rules left out of the given policy (run_started.policyNarrowings).
 * U-58 (R-65 I-2): without a renderer the English lines give a line for the same records as the
 * renderer does: a failed call, and a command that exited with a code other than 0 or timed out.
 */

import { ALL_TOOL_NAMES, PRIVATE_REVIEW_ITEM } from "../contracts/index.js";
import type { Journal, JournalEvent, MaskedText, PrivacyGateway } from "../contracts/index.js";
import { createFailedCalls } from "./failed-calls.js";
import { gatewayPlaces, hideKeys, maskAndHide, safeToken } from "../app/input/text-safety.js";
import type { KeyCutMarks } from "../app/input/text-safety.js";
import type { KnownKeys } from "../app/input/security/index.js";
// N-23(h): a path is shown as the renderer shows it (format.ts shownPath): key shapes hidden across
// control characters, control characters replaced, and only then cut at MAX_SHOWN_PATH characters, so
// a cut cannot leave the start of a key shape too short to be found.
import { finalLine, shownPath } from "../app/input/format.js";

export const PROGRESS_PREFIX = "codaryn: ";

/** A tool a task may list (built-in or task type), else "(unknown tool)": a model-written name is never shown. */
function toolName(name: string): string {
  return (ALL_TOOL_NAMES as readonly string[]).includes(name) ? name : "(unknown tool)";
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * DR-43 (b): what the task type's own rules left out of the given policy, in the words of the
 * catalog's English (progress.workflow_policy.*, DR-50: task type); kinds and counts only, no rule or path.
 */
export function narrowingLines(event: JournalEvent): string[] {
  if (event.type !== "run_started") return [];
  return (event.policyNarrowings ?? []).flatMap((narrowing): string[] => {
    const shown = Number.isSafeInteger(narrowing.count) && narrowing.count > 0 ? narrowing.count : null;
    switch (narrowing.kind) {
      case "commands_dropped":
        return shown === null ? [] : [`the task type's own rules leave out command rules of the configured policy: ${shown}`];
      case "commands_narrowed":
        return shown === null ? [] : [`the task type's own rules narrow command rules of the configured policy: ${shown}`];
      case "plan_actions_dropped":
        return shown === null ? [] : [`the task type's own rules leave out plan actions of the configured policy: ${shown}`];
      case "restore_path_tokens_off":
        return ["the task type's own rules turn off restoring path tokens, which the configured policy allows"];
      case "verifiers_dropped":
        return shown === null ? [] : [`the task type's own checks leave out checks given in the config or task with the same id: ${shown}`];
      default:
        return [];
    }
  });
}

/**
 * U-18 (AXM-4): the English lines of one run, records in journal order: progressLines', and for a
 * call that was allowed and then failed (failed-calls.ts) a line with its tool error code. Each
 * call gives its own state (the calls denied so far), so give each run its own.
 */
export function englishProgressLines(): (event: JournalEvent) => string[] {
  const failed = createFailedCalls();
  return (event) => {
    const lines = progressLines(event);
    if (failed.observe(event) && event.type === "tool_result") {
      lines.unshift(`tool ${toolName(event.result.tool)}: failed (${safeToken(event.result.errorCode ?? "none")})`);
    }
    // U-58 (R-65 I-2): a command that ran, as the renderer tells it.
    const command = commandLine(event);
    if (command !== null) lines.unshift(command);
    return lines;
  };
}

/**
 * U-58 (R-65 I-2): a `run_command` result that is ok but timed out, or else exited with a code other
 * than 0, by its content (the masked JSON of RunCommandPayload), in the catalog's English
 * (progress.command_timed_out, progress.command_exited). Not a failed call (PM Q-2 (a)). Content
 * that does not parse, an exit code that is not a positive integer, or a null exit code without a
 * timeout (a stopped command): no line, as with the renderer.
 */
function commandLine(event: JournalEvent): string | null {
  if (event.type !== "tool_result") return null;
  const told = event.result;
  if (told.ok !== true || told.tool !== "run_command" || typeof told.content !== "string") return null;
  let payload: unknown;
  try {
    payload = JSON.parse(told.content);
  } catch {
    return null;
  }
  if (typeof payload !== "object" || payload === null) return null;
  const { exitCode, timedOut } = payload as { readonly exitCode?: unknown; readonly timedOut?: unknown };
  if (timedOut === true) return "command ran — stopped at its time limit";
  return typeof exitCode === "number" && Number.isSafeInteger(exitCode) && exitCode >= 1 ? `command ran — exit code ${exitCode}` : null;
}

/** The lines for one record, without the prefix: progressLine's, then the narrowings at the start. */
export function progressLines(event: JournalEvent): string[] {
  const line = progressLine(event);
  return [...(line === null ? [] : [line]), ...narrowingLines(event)];
}

/** The line for one record, without the prefix, or null for records that are not shown. */
export function progressLine(event: JournalEvent): string | null {
  switch (event.type) {
    case "run_started":
      return `run started: task ${safeToken(event.taskId)}, provider ${safeToken(event.provider)}`;
    case "model_request":
      return `turn ${event.turn}`;
    case "model_error":
      return `turn ${event.turn}: model error ${safeToken(event.kind)}`;
    case "tool_decision":
      if (event.allowed) return `tool ${toolName(event.tool)}: allowed`;
      return `tool ${toolName(event.tool)}: denied (${safeToken(event.permission ?? "check")}/${safeToken(event.code ?? "none")})`;
    case "file_changed":
      return `${event.created ? "created" : "changed"} ${shownPath(event.path)}`;
    case "verifier_result":
      return `verifier ${safeToken(event.result.id)}: ${safeToken(event.result.outcome)}`;
    case "repair_started":
      return `repair ${event.attempt}: ${count(event.failedVerifiers.length, "verifier", "verifiers")} failed`;
    case "integrity_checked":
      return event.changed.length === 0
        ? `protected material ${event.phase}: unchanged`
        : `protected material ${event.phase}: ${count(event.changed.length, "path", "paths")} changed or not checkable`;
    case "state_checked":
      // DR-38: a check of the run records around commands and verification. Only a change or a
      // part that could not be checked is worth a line; an unchanged check says nothing.
      if (event.changed.length > 0) return `run records ${safeToken(event.phase)}: ${count(event.changed.length, "path", "paths")} changed outside the run`;
      return event.limited ? `run records ${safeToken(event.phase)}: part of the state could not be checked` : null;
    case "run_finished":
      return `finished: ${safeToken(event.status)} (${safeToken(event.reason)})`;
    // U-74 (DR-3, DR-10): the in-run permission question. The masked executable and the number of
    // arguments only (the arguments are the model's text and are never in the record).
    case "confirmation_requested": {
      const argumentCount = Number.isSafeInteger(event.argumentCount) && event.argumentCount >= 0 ? event.argumentCount : 0;
      return `tool ${toolName(event.tool)}: permission question ${safeToken(event.id)} for ${shownPath(event.subject)} (${count(argumentCount, "argument", "arguments")})`;
    }
    case "confirmation_answered":
      return event.decision === "allow_once"
        ? `permission question ${safeToken(event.id)}: allowed for this call once`
        : `permission question ${safeToken(event.id)}: denied (${safeToken(event.by)})`;
    case "model_response":
    // U-18: a failed call's result needs the run's earlier decisions (englishProgressLines).
    case "tool_result":
      return null;
  }
}

/** What withProgress draws one record with: the renderer's progressLine, or the English lines above. */
type ProgressRender = (event: JournalEvent) => string | readonly string[] | null;

/**
 * U-296 (C-6a): one record's progress lines (if any), each masked (`mask`: null leaves the line out)
 * and ended with the last step of every human line (format.ts finalLine: key shapes hidden, across
 * control characters first, and control characters replaced; the run's gateway hides registered
 * values only), then written with its line feed; best effort. withProgress's step for each stored
 * record, and since C-6a also the CLI run's, which draws each record as stored
 * (RunObserver.onStoredRecord) and masks with the run's gateway as RunHandle.mask does.
 */
/**
 * human-lines-judged (review M1), cli-lows-fix (review L1), judged-fields: the fields a renderer judges by a
 * closed list or a pattern, which stay as recorded, for a run's lines and summary (this file, run.ts) and an
 * apply's (plan-commands.ts) alike. The gate or the key hiding would turn a registered value equal to such a
 * word (`pass`, `verified`, `not_writable`) into a token, and the renderer would then leave the line out,
 * count it wrong or show "?". Each is judged so, and shows nothing else of itself (src/cli/human/output.ts
 * progressLine, applyProgressLine and applySummary, output-summary.ts, output-history.ts, and the English
 * lines below):
 * - the record's `type` (switch);
 * - `provider`, `permission`, `code`, `errorCode`, `kind`, `phase`, `by`, `planRecordsUncheckedCause`
 *   (isOneOf, or token/safeToken when not in the list); `tool` (ALL_TOOL_NAMES);
 * - `outcome`, `status`, `reason` (=== and validStatusReason); `decision` (=== "allow_once");
 * - `approval`, `unsafeMoveConsent` (APPROVAL_CHANNELS), `problem` (PLAN_ITEM_PROBLEMS), `noticeKinds`
 *   (APPLY_NOTICE_KINDS) — an apply's, read by applyProgressLine and applySummary only;
 * - `runId`, `planRunId` (toRunId); `digest` (DIGEST); `policySource`, `workspaceForm` (===).
 * A line drawn from them is masked again (the last gate, finalLine), as before.
 * NOTE (judged-lows, review L2): one name skips a field in both the run's and the apply's records, at any depth.
 * When a new record or result field gets a name that is in this list, check that both renderers draw it only
 * through a closed list or a pattern; otherwise it loses the masking before the line and keeps only the last gate.
 */
export const JUDGED_FIELDS: ReadonlySet<string> = new Set([
  "type", "provider", "tool", "permission", "code", "errorCode", "kind", "phase", "outcome", "status", "reason",
  "decision", "by", "approval", "unsafeMoveConsent", "problem", "noticeKinds", "runId", "planRunId", "digest",
  "policySource", "workspaceForm", "planRecordsUncheckedCause",
]);

/**
 * `value` with `change` on every string but a JUDGED_FIELDS one (kept as it is, nested values too); null when
 * `change` gives null. judged-fields (review L1): a string that is the checklist's built-in item
 * (PRIVATE_REVIEW_ITEM, a fixed sentence and no secret) is kept as well, so the renderer still knows it
 * (builtinReviewItemText) when a registered value is one of its words. plan-commands.ts's apply lines use it too.
 */
export function changedStrings<T>(value: T, change: (text: string) => string | null): T | null {
  let failed = false;
  const walk = (item: unknown): unknown => {
    if (typeof item === "string") {
      if (item === PRIVATE_REVIEW_ITEM) return item;
      const changed = change(item);
      if (changed === null) failed = true;
      return changed ?? item;
    }
    if (Array.isArray(item)) return item.map(walk);
    if (typeof item === "object" && item !== null) return Object.fromEntries(Object.entries(item).map(([name, child]) => [name, JUDGED_FIELDS.has(name) ? child : walk(child)]));
    return item;
  };
  const out = walk(value) as T;
  return failed ? null : out;
}

/**
 * human-lines-key (changes-mask-review L2): every free-text string of `value` (every one but a
 * JUDGED_FIELDS one) through the run's gate, before a line cuts a path (shownPath), replaces a control
 * character or hides a key shape in it; null when one cannot be masked. A recorded string is masked
 * already, so this matters for a raw record only.
 */
export function maskedStrings<T>(value: T, mask: (text: string) => MaskedText | null): T | null {
  return changedStrings(value, mask);
}

/**
 * fix-cli-held-key: a gateway for gatewayPlaces made of a gate given as a function (an apply's
 * ApplyFacts.mask, or a run's gateway wrapped as RunHandle.mask wraps it). gatewayPlaces reads `mask`
 * only; the other two refuse, so this object can restore nothing.
 */
function maskOnlyGateway(mask: (text: string) => string | null): PrivacyGateway {
  return {
    mask: (text) => {
      const masked = mask(text);
      return masked === null ? { ok: false, code: "masking_failed" } : { ok: true, text: masked as MaskedText };
    },
    resolveToolArgs: () => ({ ok: false, code: "invalid_token", field: "" }),
    rebuildDocument: () => ({ ok: false, code: "invalid_token" }),
  };
}

/**
 * fix-cli-held-key (cross-model review XO-1): a live run's or apply's text before people or the JSON line
 * see it: the places the gate (`mask`) masks and the key values set now judged in one pass (maskAndHide on
 * gatewayPlaces), as models and the GUI judge them. A current key that holds a registered value (one not
 * registered itself, as another provider's key under 20 characters) is one `[key]`. Masked first, the value
 * inside became a token, the key no longer matched and its other characters showed beside the token. A
 * text where no key meets a registered value is as the gate and hideKeys made it. `cut` is hideKeys's
 * (atEnd for a cut final message). Null when the gate cannot mask the text or the two cannot be lined up.
 */
export function heldKeyPass(mask: (text: string) => string | null, keys: KnownKeys): (text: string, cut?: KeyCutMarks) => string | null {
  const places = gatewayPlaces(maskOnlyGateway(mask));
  return (text, cut = {}) => maskAndHide(text, places, keys, cut);
}

/**
 * fix-cli-held-key: heldKeyPass, and where it gives null the steps as before: the gate, then the key values
 * set now hidden (hideKeys with `cut`); null when the gate cannot mask the text. A run's progress lines and
 * end summary (run.ts) and an apply's (plan-commands.ts shownFirst) take each string so, before a line cuts
 * a path, replaces a control character or hides a key shape.
 */
export function gatedKeysHidden(mask: (text: string) => string | null, keys: KnownKeys): (text: string, cut?: KeyCutMarks) => string | null {
  const pass = heldKeyPass(mask, keys);
  return (text, cut = {}) => {
    const shown = pass(text, cut);
    if (shown !== null) return shown;
    const masked = mask(text);
    return masked === null ? null : hideKeys(masked, keys, cut);
  };
}

/**
 * human-lines-fix (review L-5): the part of a record a progress line can be drawn from, so the gate and
 * the key hiding do not walk text no line shows: a model request's system text and messages, a model
 * response's text and calls (neither renderer draws a line for it), and a tool result's content unless
 * it is a successful run_command or query_table result, whose line reads its payload. Every other field
 * is kept, so the lines are as before.
 */
export function drawnPart(event: JournalEvent): JournalEvent {
  switch (event.type) {
    case "model_request":
      return { ...event, system: null, newMessages: [] };
    case "model_response":
      return { ...event, text: "" as MaskedText, toolCalls: [] };
    case "tool_result": {
      const result = event.result as { readonly ok?: unknown; readonly tool?: unknown; readonly content?: unknown };
      const readsContent = result.ok === true && (result.tool === "run_command" || result.tool === "query_table");
      return readsContent || typeof result.content !== "string" ? event : ({ ...event, result: { ...event.result, content: "" } } as JournalEvent);
    }
    default:
      return event;
  }
}

/**
 * human-lines-fix (review L-5): `change` (the gate, the key hiding) on the drawn part of `event` only,
 * and the fields drawnPart left out put back as they were, so a renderer still gets the record whole
 * (as stored when nothing changed). Those fields are never drawn. Null when `change` gives null.
 * NOTE (human-lines-judged, review of human-lines-fix): the fields put back are NOT masked or key-hidden
 * first. If a renderer starts to read one (a model request's messages, a model response's text, a tool
 * result's content beyond run_command and query_table), take it out of drawnPart's list, or that field's
 * line loses this step and only the last gate on the finished line is left.
 */
export function onDrawnPart(event: JournalEvent, change: (part: JournalEvent) => JournalEvent | null): JournalEvent | null {
  const part = change(drawnPart(event));
  if (part === null) return null;
  switch (event.type) {
    case "model_request":
      return { ...part, system: event.system, newMessages: event.newMessages } as JournalEvent;
    case "model_response":
      return { ...part, text: event.text, toolCalls: event.toolCalls } as JournalEvent;
    case "tool_result": {
      const original = event.result as { readonly content?: unknown };
      const changed = part as { readonly result: object };
      return drawnPart(event) === event ? part : ({ ...part, result: { ...changed.result, content: original.content } } as JournalEvent);
    }
    default:
      return part;
  }
}

export function writeProgressLines(
  event: JournalEvent,
  mask: (text: string) => MaskedText | null,
  write: (line: string) => void,
  render: ProgressRender,
  /**
   * fix-cli-held-key: the step each string of the drawn part takes before the line is drawn (the CLI run's
   * gatedKeysHidden: the gate and the key values set now in one pass); the gate alone when absent (withProgress).
   */
  strings?: (text: string) => string | null,
): void {
  // The drawn part of the record (onDrawnPart) through the gate first (maskedStrings, or `strings`); the
  // line is masked again below.
  const shown = onDrawnPart(event, (part) => (strings === undefined ? maskedStrings(part, mask) : changedStrings(part, strings)));
  if (shown === null) return;
  let lines: readonly string[];
  try {
    const drawn = render(shown);
    lines = drawn === null ? [] : typeof drawn === "string" ? [drawn] : drawn;
  } catch {
    lines = [];
  }
  for (const line of lines) {
    const masked = mask(`${PROGRESS_PREFIX}${line}`);
    if (masked === null) continue;
    try {
      write(`${finalLine(masked)}\n`);
    } catch {
      // Progress is best effort.
    }
  }
}

/**
 * Wraps the run's journal: after a record is stored, its progress line (if any) is written.
 * `write` receives one complete line including the line feed.
 */
export function withProgress(
  journal: Journal,
  privacy: PrivacyGateway,
  write: (line: string) => void,
  /**
   * N-5: the human renderer's `progressLine` in the chosen language; the English lines above
   * otherwise (one state per journal, U-18). DR-43 (b): it may give several lines for one record,
   * each written on its own.
   */
  render: ProgressRender = englishProgressLines(),
): Journal {
  // As before: the run's gateway; a text it cannot mask leaves its line out (a throw is not caught here).
  const mask = (text: string): MaskedText | null => {
    const masked = privacy.mask(text);
    return masked.ok ? masked.text : null;
  };
  return {
    async append(event) {
      const stored = await journal.append(event);
      writeProgressLines(event, mask, write, render);
      return stored;
    },
    close: () => journal.close(),
  };
}
