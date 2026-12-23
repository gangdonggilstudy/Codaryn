/**
 * Human-readable output (N-4, N-5, N-7): the message languages, the fixed message catalog and the
 * renderer that turns command outputs into text for people.
 *
 * Machine output does not change: stdout keeps its one JSON line (or the text of `report`,
 * `doctor`, `models`, `runs`, `init`), and error codes, JSON fields and exit codes stay English.
 * Human text goes to stderr: an error explained (what happened, how to fix it, the code), the
 * summary at the end of a run or a revert, and progress lines. `--quiet` turns all of it off.
 *
 * Modules:
 * - `src/i18n/index.ts` (N-B) exports `selectMessageLanguage` (SelectMessageLanguage) and
 *   `createMessageCatalog` (CreateMessageCatalog).
 * - `src/cli/human/index.ts` (N-C) exports `createHumanOutput` (CreateHumanOutput).
 *
 * N-14 (review H1): a message parameter has the type its id declares, and the only types are
 * numbers, closed code unions, schema field positions (`SchemaFieldPath`), run ids (`RunId`),
 * the fixed display strings below, and text the catalog itself produced (`CatalogText`). No
 * message takes free text, so nothing read from a file or the environment can reach a message
 * through a parameter. DR-51 (U-38): the one typed value a message takes is the workspace path of
 * a next-command hint, as a ShownWorkspace (`toShownWorkspace`: masked, checked, quoted). A verifier is shown by its number, never by its id; a profile by whether
 * one was applied, never by its name.
 */

import { REVERT_SKIP_REASONS } from "./changes.js";
import { CLEANUP_BLOCK_CODES, CLEANUP_KEPT_REASONS, CLEANUP_TARGETS, CLEANUP_WARNING_CODES } from "./cleanup.js";
import type { CleanupBlockCode, CleanupKeptReason, CleanupTarget, CleanupWarningCode } from "./cleanup.js";
import type { RevertSkipReason } from "./changes.js";
import type { RunListEntry, RunsOutput } from "./commands.js";
import type { ApiBaseUrlEnv, ApiKeyEnv, ApiModelEnv, DefaultConfigDisplay } from "./config.js";
import { API_KEY_MASK_PATTERN_SOURCES } from "./config.js";
import { DOCTOR_CHECK_IDS, DOCTOR_CHECK_STATUSES } from "./commands.js";
import type { DoctorCheckId, DoctorCheckStatus } from "./commands.js";
import { CLI_ERROR_EXIT_CODES, CLI_ERROR_HINTS, RUN_REASONS, TERMINAL_RUN_STATUSES } from "./engine.js";
import { INTEGRITY_PHASES } from "./integrity.js";
import { MODEL_ERROR_KINDS } from "./model.js";
import { CONFIRMATION_BY, PERMISSION_KINDS, POLICY_DENIAL_CODES } from "./policy.js";
import type { CliErrorCode, CliErrorHint, CliErrorOutput, EngineResult, RevertOutput, RunReason, TerminalRunStatus } from "./engine.js";
import type { IntegrityPhase } from "./integrity.js";
import type { JournalEvent } from "./journal.js";
import type { ModelErrorKind } from "./model.js";
import type { ConfirmationBy, PermissionKind, PolicyDenialCode } from "./policy.js";
import { APPLY_NOTICE_KINDS, APPROVAL_CHANNELS, PLAN_ITEM_PROBLEMS, PLAN_RECORDS_UNCHECKED_CAUSES } from "./plan.js";
import type { ApplyJournalEvent, ApplyNoticeKind, ApplyResult, ApprovalChannel, PlanItemProblem, PlanRecordsUncheckedCause } from "./plan.js";
import type { ModelProviderName } from "./task.js";
import { ALL_TOOL_NAMES, TOOL_ERROR_CODES } from "./tool.js";
import type { AnyToolName, ToolErrorCode } from "./tool.js";
// U-36: the lists whose words `plan`, `review` and `changes` show.
import { CHANGED_FILE_STATES, CHANGED_FILE_UNAVAILABLE_REASONS } from "./changes.js";
import type { ChangedFileState, ChangedFileUnavailableReason } from "./changes.js";
import { PLAN_ACTION_KINDS, PLAN_STATUSES } from "./plan.js";
import type { PlanActionKind, PlanStatus } from "./plan.js";
import { REVIEW_VERDICTS } from "./workflow.js";
import type { PolicyNarrowing, ReviewVerdict } from "./workflow.js";
import { FIXED_MESSAGES } from "./human-messages.js";
import type { DoctorMessageId, FixedMessageId } from "./human-messages.js";

export const MESSAGE_LANGUAGES = ["ko", "en"] as const;
export type MessageLanguage = (typeof MESSAGE_LANGUAGES)[number];

/**
 * N-4: what decides the language. First match wins:
 * 1. `env`: CODARYN_LANG, trimmed and lowercased; only `ko` or `en` counts, anything else is ignored.
 * 2. `config`: the config file's `language`, when a config file was read and is valid.
 * 3. `osLocale`: the OS locale the adapter gives. The CLI gives the runtime's default locale
 *    (`Intl.DateTimeFormat().resolvedOptions().locale`, runtimeLocale); on Windows it can follow the
 *    regional format rather than the display language. The GUI gives Electron's locale
 *    (`app.getLocale()` in gui/src/main/app.ts, passed to the engine host's messages call). A tag
 *    whose primary subtag is `ko` gives `ko`.
 * 4. Otherwise `en`.
 */
export interface MessageLanguageInput {
  readonly env: string | null;
  readonly config: MessageLanguage | null;
  readonly osLocale: string | null;
}

/** Signature of `selectMessageLanguage`, exported by `src/i18n/index.ts`. Pure; reads nothing. */
export type SelectMessageLanguage = (input: MessageLanguageInput) => MessageLanguage;

/** N-20: which rule of MessageLanguageInput decided the language ("default": none did, so `en`). */
export const LANGUAGE_SOURCES = ["env", "config", "os", "default"] as const;
export type LanguageSource = (typeof LANGUAGE_SOURCES)[number];

/**
 * N-20: the language, where it came from, and whether CODARYN_LANG was set to something other
 * than `ko` or `en` and so ignored. Never carries the input values themselves.
 */
export interface MessageLanguageChoice {
  readonly language: MessageLanguage;
  readonly source: LanguageSource;
  readonly envIgnored: boolean;
}

/**
 * Signature of `explainMessageLanguage`, exported by `src/i18n/index.ts` (N-20). Same rules as
 * SelectMessageLanguage; `explainMessageLanguage(input).language === selectMessageLanguage(input)`.
 * `doctor` shows the result with `language.source.<source>` and `language.env_ignored`.
 */
export type ExplainMessageLanguage = (input: MessageLanguageInput) => MessageLanguageChoice;

declare const schemaFieldPathBrand: unique symbol;
declare const runIdBrand: unique symbol;
declare const catalogTextBrand: unique symbol;
declare const apiOriginBrand: unique symbol;
declare const shownWorkspaceBrand: unique symbol;

/** A field position made of schema field names and indices only. Obtain it from `toSchemaFieldPath`. */
export type SchemaFieldPath = string & { readonly [schemaFieldPathBrand]: "field" };
/** A run id that matches the run directory rule. Obtain it from `toRunId`. */
export type RunId = string & { readonly [runIdBrand]: "runId" };
/** Text a MessageCatalog produced. Only `MessageCatalog.format` makes it. */
export type CatalogText = string & { readonly [catalogTextBrand]: "catalog" };
/** DR-36 (b): where an API key is sent, as an origin only. Obtain it from `toApiOrigin`. */
export type ApiOrigin = string & { readonly [apiOriginBrand]: "apiOrigin" };

/**
 * DR-36 (b): the shape of an ApiOrigin: `https://` and a host of ASCII letters, digits, dots and
 * hyphens (an international name in its ASCII form) or a bracketed IPv6 address, or `http://` with a
 * loopback host (S-9); then an optional port. No user info, path, query or fragment.
 */
export const API_ORIGIN_PATTERN_SOURCE =
  "^(?:https://(?:[A-Za-z0-9.-]{1,253}|\\[[0-9A-Fa-f:.]{2,45}\\])|http://(?:localhost|127\\.0\\.0\\.1|\\[::1\\]))(?::[0-9]{1,5})?$";

/**
 * DR-36 (b): the origin of an API address for `doctor` (which provider's key goes where, DR-34 (a)):
 * the scheme, host and port the requests go to, nothing of the path. Null when the address does not
 * parse, carries user info, or its origin is not of API_ORIGIN_PATTERN_SOURCE. It is the person's own
 * setting (their environment or config file), shown back to them; never a key.
 */
/**
 * DR-51 (U-38): the workspace path a person typed with `--workspace`, in double quotes, fit to show
 * in a next-command hint of an end summary. Obtain it from `toShownWorkspace`.
 */
export type ShownWorkspace = string & { readonly [shownWorkspaceBrand]: "shownWorkspace" };

/** DR-51 (U-38): the longest typed workspace path a hint shows, in characters (code points). */
export const MAX_SHOWN_WORKSPACE_CHARS = 80;

/**
 * Review R-70 M-1 (PM): the characters a shown path may hold, an allow list, not characters refused
 * one by one (PowerShell also reads the curly quotes U+201C, U+201D and U+201E as double quotes,
 * which a deny list had missed). A letter, digit or combining mark of any script (\p{L}, \p{N},
 * \p{M}), the space U+0020, or one of `\ / : . _ - ( ) , + = @`. None of these ends, expands or
 * escapes a double-quoted string in PowerShell, cmd or a POSIX shell (a trailing backslash aside,
 * which toShownWorkspace refuses).
 */
const SHOWABLE_IN_QUOTES = /^[\p{L}\p{N}\p{M} \\/:._\-(),+=@]+$/u;
const PRIVACY_TOKEN_FRAGMENT = /codaryn_secret/i;

/**
 * DR-51 (U-38, PM): the hint form of a typed workspace path, or null, when the hint keeps saying
 * `<workspace>` as before. `masked` is the path after the command's own masking, the run's privacy
 * gateway (registered values and key shapes), for `run` and `apply`; null when masking failed.
 * `revert` knows no registered values, so its hint always says `<workspace>` (R-70 L-1, PM). Null
 * when:
 * - masking failed or changed the path (a registered value or a key shape was in it);
 * - it is empty or blank, or longer than MAX_SHOWN_WORKSPACE_CHARS;
 * - it holds a character outside SHOWABLE_IN_QUOTES (R-70 M-1), or ends with a backslash (which
 *   would escape the closing quote);
 * - it holds a key shape (API_KEY_MASK_PATTERN_SOURCES) or a privacy-token fragment, whoever masked.
 * Otherwise the path in double quotes, as typed: one form for every shell, nothing escaped.
 */
export function toShownWorkspace(typed: string, masked: string | null): ShownWorkspace | null {
  if (masked !== typed) return null;
  if (typed.trim().length === 0 || Array.from(typed).length > MAX_SHOWN_WORKSPACE_CHARS) return null;
  if (!SHOWABLE_IN_QUOTES.test(typed) || typed.endsWith("\\")) return null;
  if (PRIVACY_TOKEN_FRAGMENT.test(typed)) return null;
  if (API_KEY_MASK_PATTERN_SOURCES.some((source) => new RegExp(source).test(typed))) return null;
  return `"${typed}"` as ShownWorkspace;
}

/** DR-51 (U-38): whether a value is exactly what toShownWorkspace makes (the catalog's check, N-24). */
export function isShownWorkspace(value: unknown): value is ShownWorkspace {
  if (typeof value !== "string" || value.length < 2 || !value.startsWith('"') || !value.endsWith('"')) return false;
  const typed = value.slice(1, -1);
  return toShownWorkspace(typed, typed) === value;
}

export function toApiOrigin(address: string): ApiOrigin | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (url.username !== "" || url.password !== "") return null;
  return new RegExp(API_ORIGIN_PATTERN_SOURCE).test(url.origin) ? (url.origin as ApiOrigin) : null;
}

/**
 * Every field name of the task file, the config file and the scripted model file, plus the roots
 * `task`, `config` and `script`. A SchemaFieldPath uses only these names.
 */
export const SCHEMA_FIELD_NAMES = [
  "task",
  "config",
  "script",
  "schemaVersion",
  "id",
  "goal",
  "workflow",
  "workspaceRoot",
  "model",
  "provider",
  "scriptPath",
  "maxOutputTokens",
  "policy",
  "commands",
  "executable",
  "argsPrefix",
  "allowExtraArgs",
  "network",
  "destructive",
  "restorePathTokens",
  "protectedPaths",
  // U-182 (DR-69 B-4, review R-99 L-3; in na-core's unit by PM decision): `policy.writablePaths`.
  "writablePaths",
  // U-210 (bundle A, A-6; in na-core's unit): `policy.unreadablePaths` and `policy.minGroupSize`.
  "unreadablePaths",
  "minGroupSize",
  "privacy",
  "secretEnv",
  "limits",
  "maxModelTurns",
  "maxToolCalls",
  "maxTotalTokens",
  "maxDurationMs",
  "maxRepairAttempts",
  "maxSameFailures",
  "verifiers",
  "kind",
  "args",
  "cwd",
  "timeoutMs",
  "expectExitCode",
  "rules",
  "type",
  "path",
  "text",
  "apiBaseUrl",
  "requestTimeoutMs",
  "maxRetries",
  "integrity",
  "paths",
  "language",
  "profiles",
  // SP-D3: the config's providers map (`provider` is listed above), and its keys (DR-36 (b):
  // `providers.openai.apiBaseUrl` is a field position). Every API_PROVIDER_NAMES entry.
  "providers",
  "anthropic",
  "openai",
  "steps",
  "toolCalls",
  "name",
  "stop",
  "usage",
  "delayMs",
  // N-24 (review R-3 R3-4): the scripted model's usage fields.
  "inputTokens",
  "outputTokens",
] as const;

const SCHEMA_FIELD_SEGMENT = /^(?:[A-Za-z]+|\[(?:0|[1-9][0-9]{0,5})\])/;

/**
 * N-14: the position as a SchemaFieldPath, or null. Accepted: a known field name, followed by
 * `.name` and `[index]` parts, where every name is in SCHEMA_FIELD_NAMES and every index is a
 * plain decimal integer. A profile is addressed by its index (`profiles[3]`), never its name, and
 * an unknown key is addressed by the object that holds it, never by its own name.
 */
export function toSchemaFieldPath(text: string): SchemaFieldPath | null {
  if (text.length === 0 || text.length > 200) return null;
  let rest = text;
  let first = true;
  while (rest.length > 0) {
    if (!first && rest.startsWith(".")) rest = rest.slice(1);
    else if (!first && !rest.startsWith("[")) return null;
    const match = SCHEMA_FIELD_SEGMENT.exec(rest);
    if (match === null) return null;
    const segment = match[0];
    if (!segment.startsWith("[") && !(SCHEMA_FIELD_NAMES as readonly string[]).includes(segment)) return null;
    if (first && segment.startsWith("[")) return null;
    rest = rest.slice(segment.length);
    first = false;
  }
  return text as SchemaFieldPath;
}

/**
 * U-280 (CLI migration C-3a, moved from src/cli/args.ts): a run id by the rule the store names its run
 * directories with; `--run` and the app layer's requests are checked against it. The same rule as
 * RUN_ID below and the store's and the plan executor's own copies; making them one is not part of
 * the migration.
 */
export const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/** N-14, N-16: the text as a RunId when it follows the run directory rule (no `..`), else null. */
export function toRunId(text: string): RunId | null {
  return RUN_ID.test(text) && !text.includes("..") ? (text as RunId) : null;
}

/** The commands `codaryn init` may offer from package.json scripts (N-2), as shown. */
export const INIT_SUGGESTED_COMMANDS = ["npm test", "npm run build", "npm run lint", "npm run typecheck"] as const;
export type InitSuggestedCommand = (typeof INIT_SUGGESTED_COMMANDS)[number];
/** The workspace entries `codaryn init` may offer as protected paths (N-2). */
export const INIT_SUGGESTED_PROTECTED_PATHS = ["tests", "test", "package.json", "package-lock.json", "tsconfig.json"] as const;
export type InitSuggestedProtectedPath = (typeof INIT_SUGGESTED_PROTECTED_PATHS)[number];

/** How a config location is shown: a fixed default location form, or the option that named it. */
export type ConfigLocationDisplay = DefaultConfigDisplay | "--config" | "CODARYN_CONFIG";

/**
 * N-20: the default answer of each `init` question (UX design section 7). A question that would
 * widen what a run may do defaults to "no" (nothing changes when Enter is pressed); creating the
 * file the user asked for and protecting a path default to "yes". The prompt shows the matching
 * `prompt.yes_no_default_yes` or `prompt.yes_no_default_no`. Input that is not a clear yes or
 * no gives the default; end of input gives "no".
 */
export const INIT_QUESTION_DEFAULTS = {
  confirm_create: "yes",
  commands_suggest: "no",
  protected_suggest: "yes",
} as const;

/**
 * N-21: commands with a help text. U-35 (UXM-7): plan, apply, review, changes and cleanup join, so
 * their help says what they do, their options and their exit codes in the chosen language, as the
 * others do (they were a usage line and one fixed English sentence before).
 */
export const HELP_COMMANDS = ["run", "revert", "report", "doctor", "models", "init", "runs", "plan", "apply", "review", "changes", "cleanup"] as const;
export type HelpCommand = (typeof HELP_COMMANDS)[number];

/** N-21: options described in the help texts (`--dry-run` is `dry_run`). */
export const HELP_OPTIONS = [
  "task",
  "workspace",
  "goal",
  "config",
  "vars_file",
  "cancel_file",
  "quiet",
  "profile",
  "run",
  "dry_run",
  "json",
  "use",
  "limit",
  // SP-6 (DR-31): `--provider <name>` of `codaryn models`.
  "provider",
  // DR-21, DR-25: `--allow-unsafe-move` of `apply` and `revert` (UNSAFE_MOVE_CONSENT_ARGUMENT).
  "allow_unsafe_move",
  // U-35 (UXM-7): the options of plan, apply, review, changes and cleanup that no help described.
  // The others they take (`--task`, `--workspace`, `--profile`, `--config`, `--vars-file`,
  // `--run`, `--json`, `--cancel-file`, `--quiet`, `--allow-unsafe-move`) keep their ids.
  // `apply --digest <first 12+ hex>`: the digest the person approved (MIN_PLAN_DIGEST_PREFIX).
  "digest",
  // `apply --run <runId>`: the plan run whose plan is applied. Not `run`, whose text offers
  // `latest`: apply never takes it.
  "plan_run",
  // `review --accept`, `review --reject` (one of the two), `review --note <text>`.
  "accept",
  "reject",
  "note",
  // cleanup's selection (DR-39, DR-44): `--older-than <days>`, `--run <id>[,<id>...]` (run ids
  // only, never `latest`: not `run`), `--reverted`, `--discarded-older-than <days>`,
  // `--discarded-run <id>[,<id>...]`.
  "older_than",
  "run_ids",
  "reverted",
  "discarded_older_than",
  "discarded_run",
  // cleanup's confirmations: `--confirm <first 12+ hex of the digest>`, and besides it
  // `--include-not-reverted` and `--delete-discarded`, which each ask for their own consent.
  "confirm",
  "include_not_reverted",
  "delete_discarded",
  // U-53 (review R-64 L1, I1 to I3; R-58 L2):
  // `--workflow <id>` of run, plan, apply and review (the task type of the quick form; a task file
  // names its own with workflowRef; changes takes none).
  "workflow",
  // `--json` of run, revert and apply: the result's JSON line on stdout at a terminal too (stdout and
  // stderr both); through a pipe or into a file, or with stderr redirected, it is printed without it.
  // `json` stays for the commands whose `--json` prints JSON in place of text.
  "json_line",
  // `--task <file>` of plan, apply, review and changes: the task file the run was made with, whose
  // settings, checks and secrets are read; nothing is run. `task` stays for run and doctor.
  "run_task",
  // `--workspace <dir>` of the reading commands report, runs, plan and changes: left out (with no
  // `--task`), the current directory (U-17). `workspace` stays for the commands that need it.
  "workspace_or_current",
] as const;
export type HelpOption = (typeof HELP_OPTIONS)[number];

/**
 * N-22: the error codes after which the human-readable error adds `error.doctor_hint`
 * ("check: codaryn doctor"): the ones `doctor` can explain further.
 */
export const DOCTOR_HINT_ERROR_CODES = [
  "invalid_config",
  "invalid_task",
  "key_in_file",
  "secret_env_missing",
  "workspace_is_install_dir",
  "provider_not_configured",
  "model_list_failed",
] as const satisfies readonly CliErrorCode[];

/**
 * The kinds of parameters and the type each one has:
 * - count: number (non-negative integer: counts, turns, attempts, line, column, durations, and a
 *   command's exit code, U-18)
 * - status, reason, permission, denial, modelError, phase, provider: closed code unions
 * - field: SchemaFieldPath. runId: RunId. text: CatalogText (another message of the same catalog)
 * - location: ConfigLocationDisplay
 * - suggestedCommand, suggestedPath: the fixed init suggestion lists
 * - seconds (N-20): a non-negative number of seconds with at most one decimal place (the
 *   renderer rounds milliseconds to tenths); the catalog writes it in decimal digits
 * - language (N-20): a MessageLanguage code
 * - keyEnv (SP-D12, DR-31): the name of an API key variable, one of API_KEY_ENVS (a fixed constant,
 *   never key material); the catalog writes it as it is
 * - settingEnv (DR-36 (b)): the name of a provider's model or address variable, one of
 *   API_MODEL_ENVS or API_BASE_URL_ENVS (a fixed constant, never its value); written as it is
 * - apiOrigin (DR-36 (b)): ApiOrigin, where a provider's requests (and its key) go; written as it is
 * - workspace (DR-51, U-38): ShownWorkspace, the typed workspace path in double quotes; written as
 *   it is
 */
export interface MessageParamTypeByKind {
  readonly count: number;
  readonly status: TerminalRunStatus;
  readonly reason: RunReason;
  readonly permission: PermissionKind;
  readonly denial: PolicyDenialCode | ToolErrorCode;
  readonly modelError: ModelErrorKind;
  readonly phase: IntegrityPhase;
  readonly provider: ModelProviderName;
  readonly field: SchemaFieldPath;
  readonly runId: RunId;
  readonly text: CatalogText;
  readonly location: ConfigLocationDisplay;
  readonly suggestedCommand: InitSuggestedCommand;
  readonly suggestedPath: InitSuggestedProtectedPath;
  readonly seconds: number;
  readonly language: MessageLanguage;
  readonly keyEnv: ApiKeyEnv;
  readonly settingEnv: ApiModelEnv | ApiBaseUrlEnv;
  readonly apiOrigin: ApiOrigin;
  readonly workspace: ShownWorkspace;
}
export type MessageParamKind = keyof MessageParamTypeByKind;

// IR-26: the fixed message table and its id types live in human-messages.ts; this path exports them as before.
export { FIXED_MESSAGES };
export type { FixedMessageId, DoctorMessageId };

/** Files an input diagnostic can point into (N-15). */
export const INPUT_DIAGNOSTIC_FILES = ["config", "task", "script"] as const;
export type InputDiagnosticFile = (typeof INPUT_DIAGNOSTIC_FILES)[number];

/**
 * Message ids that follow a contract list, with no parameters:
 * - `error.<code>.what`, `error.<code>.fix`: one sentence each for every CliErrorCode.
 * - `status.<status>`: the status word (완료, 실패, 확인 필요, 한도 도달, 취소됨 in Korean).
 * - `reason.<reason>`: the reason as words, e.g. "지정한 검증 모두 통과".
 * - `advice.<reason>`: what the user can do next (UX design section 6).
 * - `tool.<name>`: a tool as words, e.g. "파일 읽기". G-A: for every name in ALL_TOOL_NAMES, the
 *   built-in tools and the task type tools (`inspect_files`, `propose_plan`), so a task type tool's
 *   progress line names it. Only a recorded UNKNOWN_TOOL_RECORD_NAME (AC-D15), a name in no tool
 *   list, is shown as `progress.unknown_tool`.
 * - `revert.skip.<reason>`: why a file was or would be skipped.
 * - `diagnostic.file.<file>`: the file a diagnostic points into.
 * - `denial.<code>` (N-20): a policy denial or tool error code as words ("허용 목록에 없음").
 * - `permission.<kind>`, `phase.<phase>`, `modelError.<kind>` (N-20): those codes as words.
 * - `language.source.<source>` (N-20): where the language came from.
 * - `help.command.<command>`, `help.option.<option>`, `help.exit.<command>` (N-21): one line each.
 * - `doctor.check.<id>`, `doctor.status.<status>` (N-21): a check's label and its status word.
 *   The check ids and statuses stay English in the JSON.
 * - `approval.<channel>` (G-A): how a plan was approved, e.g. "터미널에서 승인".
 * - `plan.problem.<problem>` (G-A): why an apply action cannot be or was not applied.
 * - `plan.status.<status>`, `plan.action.<kind>`, `review.verdict.<verdict>` (U-36): a plan's
 *   status, an action's kind and a review's verdict as words.
 * - `changes.state.<state>`, `changes.unavailable.<reason>` (U-36): a changed file's state now and
 *   why its text is not shown (CHANGED_FILE_STATES, CHANGED_FILE_UNAVAILABLE_REASONS).
 * - `error.hint.<hint>` (R-12 L-2): an error's extra advice line (CliErrorOutput.hint).
 * - `cleanup.blocked.<code>`, `cleanup.warning.<code>`, `cleanup.kept.<reason>` (DR-39): why an item
 *   is not removed, what a person is told before confirming, why a confirmed item was kept.
 * - `cleanup.target.<target>` (U-34): the kind of an item named in a cleanup's lines (a run's
 *   records, a discarded-files folder, a leftover folder), before its run id or folder name.
 * - `apply.notice.<kind>` (U-8): one line of the apply summary per ApplyResult.noticeKinds entry.
 *   U-33: `apply.notice.plan_records_unchecked.<cause>` takes the place of
 *   `apply.notice.plan_records_unchecked` when ApplyResult.planRecordsUncheckedCause is that cause.
 */
export type ListedMessageId =
  | `error.${CliErrorCode}.what`
  | `error.${CliErrorCode}.fix`
  | `status.${TerminalRunStatus}`
  | `reason.${RunReason}`
  | `advice.${RunReason}`
  | `tool.${AnyToolName}`
  | `revert.skip.${RevertSkipReason}`
  | `diagnostic.file.${InputDiagnosticFile}`
  | `denial.${PolicyDenialCode | ToolErrorCode}`
  | `permission.${PermissionKind}`
  | `phase.${IntegrityPhase}`
  | `modelError.${ModelErrorKind}`
  | `progress.confirmation_denied.${ConfirmationBy}`
  | `language.source.${LanguageSource}`
  | `help.command.${HelpCommand}`
  | `help.option.${HelpOption}`
  | `help.exit.${HelpCommand}`
  | `doctor.check.${DoctorCheckId}`
  | `doctor.status.${DoctorCheckStatus}`
  | `approval.${ApprovalChannel}`
  | `plan.problem.${PlanItemProblem}`
  | `plan.status.${PlanStatus}`
  | `plan.action.${PlanActionKind}`
  | `review.verdict.${ReviewVerdict}`
  | `changes.state.${ChangedFileState}`
  | `changes.unavailable.${ChangedFileUnavailableReason}`
  | `error.hint.${CliErrorHint}`
  | `cleanup.blocked.${CleanupBlockCode}`
  | `cleanup.warning.${CleanupWarningCode}`
  | `cleanup.target.${CleanupTarget}`
  | `cleanup.kept.${CleanupKeptReason}`
  | `apply.notice.${ApplyNoticeKind}`
  | `apply.notice.plan_records_unchecked.${PlanRecordsUncheckedCause}`;

export type MessageId = FixedMessageId | ListedMessageId;

/** No parameters. */
export type NoMessageParams = { readonly [name: string]: never };

/** The parameter object of one message id, typed from FIXED_MESSAGES. */
export type MessageParamsOf<I extends MessageId> = I extends FixedMessageId
  ? { readonly [P in keyof (typeof FIXED_MESSAGES)[I]]: MessageParamTypeByKind[(typeof FIXED_MESSAGES)[I][P] & MessageParamKind] }
  : NoMessageParams;

/** `format`'s parameter list: none for a message without parameters, else exactly its object. */
export type MessageFormatArgs<I extends MessageId> = I extends FixedMessageId
  ? keyof (typeof FIXED_MESSAGES)[I] extends never
    ? [params?: NoMessageParams]
    : [params: MessageParamsOf<I>]
  : [params?: NoMessageParams];

/**
 * U-207 (P-3; draft for p4g's A-6): the review checklist item analyze-private adds to analyze's two,
 * as its definition records it (EngineResult.review.checklist holds the definition's own text). The CLI's
 * end summary and `codaryn review` show `review.item.no_identifying_values` in the chosen language for an
 * entry equal to it (builtinReviewItemText). The report Markdown and the GUI show it as recorded, in English;
 * the item's language waits on the user's decision (DR-57, pending-user-decisions item 26).
 */
export const PRIVATE_REVIEW_ITEM = "No value in the result table or the report can identify a person.";

/** Every MessageId, fixed and listed, in a stable order. Both catalogs must have each one. */
export const MESSAGE_IDS: readonly MessageId[] = [
  ...(Object.keys(FIXED_MESSAGES) as FixedMessageId[]),
  ...(Object.keys(CLI_ERROR_EXIT_CODES) as CliErrorCode[]).flatMap(
    (code) => [`error.${code}.what`, `error.${code}.fix`] as const,
  ),
  ...TERMINAL_RUN_STATUSES.map((status) => `status.${status}` as const),
  ...RUN_REASONS.map((reason) => `reason.${reason}` as const),
  ...RUN_REASONS.map((reason) => `advice.${reason}` as const),
  ...ALL_TOOL_NAMES.map((name) => `tool.${name}` as const),
  ...REVERT_SKIP_REASONS.map((reason) => `revert.skip.${reason}` as const),
  ...INPUT_DIAGNOSTIC_FILES.map((file) => `diagnostic.file.${file}` as const),
  ...[...POLICY_DENIAL_CODES, ...TOOL_ERROR_CODES]
    .filter((code, index, all) => all.indexOf(code) === index)
    .map((code) => `denial.${code}` as const),
  ...PERMISSION_KINDS.map((kind) => `permission.${kind}` as const),
  ...INTEGRITY_PHASES.map((phase) => `phase.${phase}` as const),
  ...MODEL_ERROR_KINDS.map((kind) => `modelError.${kind}` as const),
  ...CONFIRMATION_BY.map((by) => `progress.confirmation_denied.${by}` as const),
  ...LANGUAGE_SOURCES.map((source) => `language.source.${source}` as const),
  ...HELP_COMMANDS.map((command) => `help.command.${command}` as const),
  ...HELP_OPTIONS.map((option) => `help.option.${option}` as const),
  ...HELP_COMMANDS.map((command) => `help.exit.${command}` as const),
  ...DOCTOR_CHECK_IDS.map((id) => `doctor.check.${id}` as const),
  ...DOCTOR_CHECK_STATUSES.map((status) => `doctor.status.${status}` as const),
  ...APPROVAL_CHANNELS.map((channel) => `approval.${channel}` as const),
  ...PLAN_ITEM_PROBLEMS.map((problem) => `plan.problem.${problem}` as const),
  ...PLAN_STATUSES.map((status) => `plan.status.${status}` as const),
  ...PLAN_ACTION_KINDS.map((kind) => `plan.action.${kind}` as const),
  ...REVIEW_VERDICTS.map((verdict) => `review.verdict.${verdict}` as const),
  ...CHANGED_FILE_STATES.map((state) => `changes.state.${state}` as const),
  ...CHANGED_FILE_UNAVAILABLE_REASONS.map((reason) => `changes.unavailable.${reason}` as const),
  ...CLI_ERROR_HINTS.map((hint) => `error.hint.${hint}` as const),
  ...CLEANUP_BLOCK_CODES.map((code) => `cleanup.blocked.${code}` as const),
  ...CLEANUP_WARNING_CODES.map((code) => `cleanup.warning.${code}` as const),
  ...CLEANUP_KEPT_REASONS.map((reason) => `cleanup.kept.${reason}` as const),
  ...CLEANUP_TARGETS.map((target) => `cleanup.target.${target}` as const),
  ...APPLY_NOTICE_KINDS.map((kind) => `apply.notice.${kind}` as const),
  ...PLAN_RECORDS_UNCHECKED_CAUSES.map((cause) => `apply.notice.plan_records_unchecked.${cause}` as const),
];

/** The parameters a message takes, name → kind (none for listed ids). For catalog tests. */
export function messageParams(id: MessageId): { readonly [param: string]: MessageParamKind } {
  return Object.hasOwn(FIXED_MESSAGES, id) ? FIXED_MESSAGES[id as FixedMessageId] : {};
}

/**
 * One language's fixed texts. `format` substitutes `{name}` with the parameter's value (a number
 * in decimal digits, anything else as given); the types above limit what can be given. It never
 * reads a file or the environment. A missing or extra parameter at run time is a programming
 * error and throws.
 *
 * N-24 (review R-3 GAP-1 to GAP-6): the types can be bypassed (casts, `any`, JSON), so `format`
 * checks every value's kind again at run time: a count is a non-negative safe integer, seconds a
 * non-negative number with at most one decimal place, a code one of its contract list, a field a
 * `toSchemaFieldPath` result, a run id a `toRunId` result, a location or suggestion one of the
 * fixed strings, text one this catalog produced. A value that fails is not shown (a fixed
 * replacement such as "?" stands in its place). Run ids and task ids are shown with key shapes
 * hidden, as every printed text is.
 */
export interface MessageCatalog {
  readonly language: MessageLanguage;
  format<I extends MessageId>(id: I, ...params: MessageFormatArgs<I>): CatalogText;
}

/** Signature of `createMessageCatalog`, exported by `src/i18n/index.ts`. */
export type CreateMessageCatalog = (language: MessageLanguage) => MessageCatalog;

/**
 * N-21: a doctor check's text as a message id and its parameters, for the human output in the
 * chosen language. `DoctorCheck.message` stays the English line in the JSON.
 */
export type DoctorText = {
  readonly [I in DoctorMessageId]: keyof MessageParamsOf<I> extends never
    ? { readonly id: I }
    : { readonly id: I; readonly params: MessageParamsOf<I> };
}[DoctorMessageId];

/**
 * What a run summary needs besides the result (N-5, N-17). Nothing in it is a typed or file value.
 * - workspaceForm: how the workspace was given, for the "next command" hints: "current" (one-line
 *   run: `--workspace .`), "given" (`--workspace <dir>`: the hint says `<workspace>`, or the typed
 *   path when workspaceShown is there), "task" (a task file: the hint says `<workspace>`, as before).
 * - workspaceShown (DR-51, U-38): with "given" only, the typed `--workspace` path as
 *   `toShownWorkspace` gives it after the run's masking; absent when it gives null. The hints then
 *   use the `*_typed` ids and `summary.form.typed`. Never in the JSON or the records (UXM-8).
 * - configDefault (N-1): the fixed display form when the config came from the default location.
 * - profileApplied (N-8): whether `--profile` was used. The name is not shown.
 * - deniedToolCalls (N-17): `tool_decision` records with `allowed: false` in this run, the same
 *   count as ReportJournalSummary.deniedToolCalls.
 * - deniedCommandCalls (N-23): the denied calls whose permission is `command`. The hint to allow a
 *   command is shown only when it is above 0.
 * - policySource (N-23): where the run's policy came from, so the denied-call hint points there:
 *   "task" (a task file states its own policy: `summary.denied_hint_task`) or "config" (the quick
 *   form and the one-line run: the config file or its profile, `summary.denied_hint`).
 * - confirmationDenied (U-110, review R-85 M1): the calls denied after a permission question
 *   (`confirmation_answered` with `deny`), by ConfirmationBy, and `couldAsk`: whether this run had a
 *   way to ask (the CLI gave the engine its terminal question). Absent when there was none. They are
 *   among deniedCommandCalls; the add-a-rule hint is for the other denied command calls only, and
 *   each count above 0 has its line: `summary.confirm_denied.user`, `.cancelled`, and for `default`
 *   `.unanswered` when couldAsk, else `.unasked`. U-137 (R88b-L1): "among deniedCommandCalls" holds also
 *   for a call whose run ended at its question (cancelled, or the time limit): the engine records its
 *   denied `tool_decision` after the answer (journal.ts), so the hint still counts the other calls.
 * - policyNarrowings (U-140, UXM-18): what the task type's own rules left out of the given policy
 *   and checks (ResolvedTaskSpec.policyNarrowings, as `run_started.policyNarrowings` records them),
 *   so the end summary tells it once more: the start line's notice is easy to pass over. One line
 *   per narrowing, in the record's order, with the start line's text (`progress.workflow_policy.<kind>`,
 *   with `{count}` where the kind has one). Kinds and counts only, never a rule. Optional: absent or
 *   empty says nothing was left out (or a caller that does not pass it), and no line is written.
 *   `--quiet` writes no summary, as before.
 * - failedToolCalls (U-18, AXM-4): the failed calls of this run, `summary.failed` when above 0.
 *   Optional (PM, after e94decc): absent counts as 0, so no line; `run` gives it.
 *   The failed-call rule, shared by the progress line (`progress.tool_failed`), this count and the
 *   report's text: a `tool_result` record with `ok: false` whose `callId` has no `tool_decision`
 *   with `allowed: false` in the run. A call the policy denied or a check rejected is a denied call
 *   only (its decision is its line), never counted twice. A command that ran and exited with a code
 *   other than 0, or timed out, is not a failed call: its result is `ok` (PM Q-2 (a)); it has its
 *   progress line. `report --json` does not carry the count (PM Q-3).
 */
export interface RunSummaryContext {
  /**
   * human-lines-judged (review L1): how many different paths the result's changes have as recorded,
   * counted before the key values set now are hidden in them (two paths that differ only in a key then
   * look the same). The summary's file count and its "more" line use it; absent, the paths shown are counted.
   */
  readonly changedFiles?: number;
  readonly workspaceForm: "current" | "given" | "task";
  readonly configDefault: DefaultConfigDisplay | null;
  readonly profileApplied: boolean;
  readonly deniedToolCalls: number;
  readonly deniedCommandCalls: number;
  readonly failedToolCalls?: number;
  /**
   * U-198 (DR-69 B-4, Codex V-14 L-1), confirmed by the contract (U-219) as na-core's U-195 fills
   * them: the denials of this run whose code is `path_not_writable` (`tool_decision` with
   * `allowed: false`), each such decision once, by the kind of run:
   * - deniedNotPlanned: every one in a run that carries out a `run` plan. Before its first model
   *   request the engine judged each planned file at the same gate (judgePlannedFile) and ended the
   *   run as plan_stale on a denial, so a write refused later is one outside the plan's files (or,
   *   rarely, a planned file whose path now leads elsewhere); `summary.denied_not_planned`, then
   *   `summary.denied_not_planned_hint` (make a new plan that names the file);
   * - deniedNotWritable: every one in any other run: a list of the settings (config file, profile,
   *   task type, task file) does not cover the write; `summary.denied_not_writable`. U-221: without
   *   `summary.denied_not_writable_hint` (kept in the catalogs), since the CLI's progress line
   *   (progress.not_writable_hint) gives that advice right before the summary.
   * `tool_decision` names only the code, so the kind of run tells them apart, never which list
   * refused; in one run at most one of the two is above 0. Among deniedToolCalls; right after
   * `summary.denied`, the plan's first. Optional: absent counts as 0, no line.
   */
  readonly deniedNotPlanned?: number;
  readonly deniedNotWritable?: number;
  /**
   * U-207 (bundle A, R-3, R-8; draft for na-core, which counts it in U-210): the denied calls of this
   * run whose code is `unreadable_path` (`tool_decision` with `allowed: false`). Among
   * deniedToolCalls. `summary.denied_unreadable`, then `summary.denied_unreadable_hint`, when above 0,
   * after `summary.denied` and the not-writable lines (deniedNotPlanned, deniedNotWritable).
   * Optional: absent counts as 0, no line.
   */
  readonly deniedUnreadable?: number;
  /**
   * U-207 (DR-70, Q-4; draft for na-core, which counts it in U-210): the query_table results of this
   * run that left out groups
   * of fewer than k rows (`tool_result` of query_table, ok, whose payload has suppressedGroups above
   * 0; queryTableFacts reads it), and the k they applied (the largest when they differ). U-210
   * (R-108 L-2): also a result that left out only values from fewer than k cells (a shown group's
   * fewCells, Codex V-19).
   * `summary.groups_hidden` when `results` is above 0. Counts only. Optional: absent, no line.
   */
  readonly hiddenGroups?: { readonly results: number; readonly minGroupSize: number };
  readonly confirmationDenied?: { readonly user: number; readonly default: number; readonly cancelled: number; readonly couldAsk: boolean };
  readonly policyNarrowings?: readonly PolicyNarrowing[];
  readonly policySource: "task" | "config";
  readonly workspaceShown?: ShownWorkspace;
  /**
   * U-201 (U-176, U-193; confirmed by the contract, U-219): the command finished but the workspace
   * lock could not be released (the release threw after its retries, or answered false). The summary
   * then says `lock.release_failed` right before its next commands; the result and its exit code are
   * the command's own. Absent or false: released, no line. The renderer draws it (nc-human); the CLI
   * does not fill it yet (na-core, U-201's hand-off), so it is absent until then. As in
   * ApplySummaryContext and RevertSummaryContext.
   */
  readonly lockLeft?: boolean;
}

/**
 * Renders outputs as text for people, in the catalog's language. Every method returns complete
 * lines ending with LF (or null where noted) and never reads anything.
 *
 * Paths: messages never take a path, except a ShownWorkspace in the `*_typed` next-command hints
 * (DR-51). A renderer may print the masked paths that the outputs and
 * records already carry (`changes[].path`, `reverted[].path`, `skipped[].path`, `file_changed.path`,
 * and G-A's `file_moved.from`/`to`, `file_discarded.path`, `ApplyResult.applied[].action` paths) as
 * items after a message, with control characters replaced, key shapes hidden and the length cut, as
 * `report` prints them. G-A: the same holds for `EngineResult.review.checklist` entries (masked text
 * from the user's own config) and for `EngineResult.plan.digest` / `ApplyResult.digest` (64
 * lowercase hex characters), which follows `summary.next_apply` or `summary.next_apply_unsafe` as an
 * item so the user can copy it into `--digest`. No other
 * value from an output or a record is printed as text.
 * The CLI masks the rendered text again with the run's privacy gateway where it has one, and
 * writes it best effort.
 */
export interface HumanOutput {
  /**
   * N-5, N-15: stderr after any command that printed a CliErrorOutput: what (`error.<code>.what`),
   * the diagnostic when there is one, how to fix it (`error.<code>.fix`), the code. The English
   * `message` is not shown: it stays in the JSON line.
   */
  error(output: CliErrorOutput): string;
  /**
   * N-5: stderr at the end of `run`: status and reason as words, verifier result, number of
   * changed files, denied calls (with the hint once, N-17), failed calls (U-18), usage (seconds,
   * N-20), run id, next commands. The result's `notices` are not shown (N-22): the model-not-found hint is a progress
   * line (`progress.model_not_found`), and every notice stays in the JSON and the report.
   */
  runSummary(result: EngineResult, context: RunSummaryContext): string;
  /**
   * N-5: one progress line body for a journal record, without PROGRESS_PREFIX, or null for records
   * that are not shown. Codes go in parentheses after the words. A verifier is shown by its number
   * (1-based), the order in which its id first appeared in this run's `verifier_result` records,
   * which the renderer counts itself; the id is never shown. DR-38, U-8: a `state_checked` record is
   * shown when something changed (`progress.state_changed` with the count) or when it is `limited`
   * (`progress.state_unchecked`), and not otherwise. U-18: a `tool_result` record is shown only as
   * `progress.tool_failed` (a failed call, by the rule at RunSummaryContext: the renderer remembers
   * the calls whose decision was not allowed) or `progress.command_exited` /
   * `progress.command_timed_out`; a result that succeeded is not shown. U-207 (bundle A): except a
   * query_table result that succeeded: `progress.query_table`, `progress.query_table_whole` or
   * `progress.query_table_describe`, with the operation kinds and the number of group columns only.
   */
  progressLine(event: JournalEvent): string | null;
  /**
   * N-7: stderr after `revert` and `revert --dry-run`. DR-25: `revert.unsafe_moved` when files were
   * moved back unsafely, `summary.next_revert_unsafe` when files were skipped as `unsafe_move`, and
   * `revert.dry_run_move_unchecked` when `moveSafetyUnchecked` is present. R-16 L-1:
   * `revert.parked` when skipped files carry `parkedAt`. DR-51 (U-38): with
   * `context.workspaceShown`, `summary.next_revert_unsafe_typed` in place of
   * `summary.next_revert_unsafe`; R-70 L-1 (PM): `revert` passes none, so it never does.
   */
  revertSummary(output: RevertOutput, context?: RevertSummaryContext): string;
  /**
   * N-7, N-16: stdout text of `codaryn runs` without `--json`. Damaged runs show only their id and the
   * damaged mark. U-158 (AXM-8): a run without a result says `runs.running` or `runs.no_result` by
   * its `phase`, and `runs.incomplete` when it has none.
   */
  runsText(output: RunsOutput): string;
  /**
   * N-23: stderr before `revert --run latest` and `report --run latest` act: the chosen run id
   * (`latest.chosen`) and its start time in local time.
   */
  latestChosen(entry: Extract<RunListEntry, { readonly state: "checked" }>): string;
  /**
   * G-A: one progress line body for an apply run's record, or null for records not shown. The
   * shared records (`verifier_result`, `integrity_checked`, `run_finished`) render as in
   * `progressLine`. Optional only until the renderer (N-C) has it; then it becomes required.
   */
  applyProgressLine?(event: ApplyJournalEvent): string | null;
  /**
   * G-A: stderr at the end of `apply`: status and reason as words, actions applied of the plan's
   * total (`summary.apply_actions`), the plan run (`summary.apply_plan_run`), verifier result, run id,
   * and the next commands (report, revert). For `consent_required` (DR-21): `summary.unsafe_moves`
   * and `summary.next_apply_unsafe` with the digest as an item. U-8: `apply.notice.<kind>` for each
   * of `noticeKinds`, whatever the status; U-33: for `plan_records_unchecked` with a
   * `planRecordsUncheckedCause`, `apply.notice.plan_records_unchecked.<cause>` instead. U-158
   * (GT-D14): `summary.folders_left_empty` when `foldersLeftEmpty` is present. Optional only until the renderer (N-C) has it.
   * `runSummary` covers the plan run (`plan_pending`: `summary.plan_ready`, `summary.next_plan`,
   * `summary.next_apply` with the digest as an item) and human review (`awaiting_review`:
   * `summary.review_checklist` with the checklist entries as items, `summary.next_review`).
   */
  applySummary?(result: ApplyResult, context: ApplySummaryContext): string;
}

/**
 * G-A: what an apply summary needs besides the result. As RunSummaryContext's workspaceForm and,
 * DR-51 (U-38), its workspaceShown (after the apply's masking).
 */
export interface ApplySummaryContext {
  readonly workspaceForm: "current" | "given" | "task";
  readonly workspaceShown?: ShownWorkspace;
  /**
   * U-201 (U-176, U-193; confirmed by the contract, U-219): as RunSummaryContext.lockLeft. The
   * renderer draws it; the CLI does not fill it yet (na-core).
   */
  readonly lockLeft?: boolean;
}

/**
 * DR-51 (U-38): what a revert summary needs besides the output. R-70 L-1 (PM): `revert` knows no
 * registered values, so it cannot tell whether the typed path holds one; it passes no
 * workspaceShown and its hint always says `<workspace>`. The field stays for the renderer's type.
 */
export interface RevertSummaryContext {
  readonly workspaceShown?: ShownWorkspace;
  /**
   * U-201 (U-176, U-193; confirmed by the contract, U-219): as RunSummaryContext.lockLeft. The
   * renderer draws it; the CLI does not fill it yet (na-core).
   */
  readonly lockLeft?: boolean;
}

/** Signature of `createHumanOutput`, exported by `src/cli/human/index.ts`. One renderer per command. */
export type CreateHumanOutput = (messages: MessageCatalog) => HumanOutput;
