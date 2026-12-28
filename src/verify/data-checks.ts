/**
 * The `data_checks` verifier (VF-04, G-D). See DataChecksVerifierConfig in src/contracts/verify.ts.
 *
 * Roles decide what a problem means. A source (an aggregate's `source`, a `rows.sameAs` table) is
 * input the model cannot fix: any problem with it makes the rule undecided (`inconclusive`). A
 * target (an aggregate's `target`, a `table_shape` table) is what the model wrote: a missing file,
 * a file that is too large or not UTF-8, a table that does not parse, a missing column or row, or a
 * value that disagrees makes the rule not hold (`fail`). A path the workspace rejects, a read error
 * and an invalid rule are undecided in both roles.
 *
 * Evidence names columns, data rows (1-based, the header not counted) and the two numbers compared.
 * It holds no other cell value: group keys and bad cells are named by their data row.
 *
 * Tables are read with `node:fs` from the path `Workspace.resolve` proved to be inside the root
 * (links resolved, the state directory refused), because `Workspace.readText` stops at
 * MAX_READ_BYTES and a data table may be larger (up to MAX_DATA_TABLE_BYTES).
 *
 * U-202 (bundle A, A-2, Q-7): a table is read in chunks (src/tabular/stream.ts) and each rule keeps
 * only what it needs while the rows go by: a shape keeps the columns and the row count, an aggregate
 * keeps a running value per group (RunningAggregate) and the target's keys and compared cells. The
 * outcome and the evidence are the ones of the whole-table reading before, letter for letter (the
 * frozen copy in tests/unit/verify/reference is compared with this one). The limit stays 16 MiB until
 * the PM sets it from the timings.
 *
 * U-223 (bundle A, A-7, proposal R-6): a source under the run's unreadable paths (an aggregate's
 * `source`, a `rows.sameAs` table) gives no number read from it in the evidence: not the recomputed
 * value, not how many cells or rows it has, not how many rows had no group value. The evidence says
 * which target row and column did not match, and that the source is under unreadable paths. The
 * verdict is the same. Otherwise a repair could learn a hidden group's value from the evidence (the
 * model writes a group of fewer than k rows; the verifier would compute its true value and hand it
 * back), which is the way around k. The paths are judged as the policy gate judges them: the same
 * matcher (compilePathSet, prefix, an unusable list covers everything), on the real path. Without
 * unreadable paths the evidence is as before, letter for letter.
 *
 * U-258 (PM decision on F-1 and F-2, DR-70): for such a source a grouped aggregate compares only the
 * groups of at least k rows (the run's k, never below 5), the ones query_table shows the model. A
 * target row whose key is not one of them fails, counted, in the same words whether the key is a
 * hidden group's or no source row's (so a repair cannot learn that a guessed key exists); a missing
 * group of at least k rows is counted too. No source data row is named for such a source: not as a
 * group's label, not for a cell that is not a number, not for where it does not parse. A problem in
 * a hidden group (a cell that is not a number) decides nothing.
 *
 * U-258 (PM, after the scan of the repair messages): a verdict for or against goes to the model in a
 * repair, so a rule over a value query_table does not give the model is not compared for such a
 * source: min and max, the whole of a table under k rows or of fewer than k cells, the row count of a
 * table under k rows (rows.sameAs); within a grouped rule a group whose value comes from fewer than k
 * cells (its count too, and a group whose cells are all empty) is left out like a hidden group. Such a
 * rule is undecided (NOT_GIVEN_NOTE), and the verifier's limits count the rules not compared, so a
 * check of such rules alone is inconclusive and says how many.
 *
 * U-258 (PM, after the report): a rule whose checked table (an aggregate's target, a table_shape
 * table) is under unreadable paths is not compared either, whatever it checks and whether the file is
 * there (NOT_JUDGED_NOTE): the model cannot write such a table, and a verdict would tell it about it.
 */

import fs from "node:fs/promises";

import {
  AGGREGATE_OPS,
  DEFAULT_DATA_TOLERANCE,
  MAX_DATA_CHECK_GROUPS,
  MAX_DATA_TABLE_BYTES,
  PRIVACY_TOKEN_PATTERN_SOURCE,
  TABLE_FORMATS,
  effectiveMinGroupSize,
} from "../contracts/index.js";
import type {
  AggregateOp,
  DataChecksVerifierConfig,
  DataRule,
  RawVerifierResult,
  RowCountRule,
  TableRef,
  Workspace,
} from "../contracts/index.js";
import type { PathSet } from "../policy/path-set.js";
import { RunningAggregate, findColumn, parseNumber, scanTable, withinTolerance } from "../tabular/index.js";
import { rememberedSecretCell } from "../tabular/aggregate.js";
import type { AggregateOutcome, TableCells, TableProblem, TableScanOutcome, TableSink, Tolerance } from "../tabular/index.js";
import type { VerifierTextMask } from "./index.js";
import { createRawVerifierResult } from "./result.js";
import { unreadablePathSet } from "./unreadable.js";

/** Most problems listed per rule; the rest are counted. */
export const MAX_LISTED_PROBLEMS = 20;
/** U-202: bytes read at a time. */
export const DATA_TABLE_CHUNK_BYTES = 64 * 1024;
/** Longest column name shown in evidence, in UTF-16 units of its JSON literal (76 and `..."` past it). */
const MAX_SHOWN_NAME = 80;
/** verify-cut-mask: what stands for a name the run's mask could not mask. */
const NAME_NOT_MASKED = "(a name that could not be masked)";
const PRIVACY_TOKEN = new RegExp(PRIVACY_TOKEN_PATTERN_SOURCE, "g");

/**
 * verify-cut-mask (T-6): the first `limit` UTF-16 units of a masked `text`, moved back so that no
 * privacy token and no surrogate pair is cut. Also the rule text's cut in ./index.ts.
 */
export function safeTextHead(text: string, limit: number): string {
  let end = Math.min(limit, text.length);
  for (const match of text.matchAll(PRIVACY_TOKEN)) {
    const start = match.index;
    if (start >= end) break;
    if (start + match[0].length > end) {
      end = start;
      break;
    }
  }
  const last = end > 0 ? text.charCodeAt(end - 1) : 0;
  if (end < text.length && last >= 0xd800 && last <= 0xdbff) end -= 1;
  return text.slice(0, end);
}

export const DATA_CHECKS_LIMITS: readonly string[] = [
  "only the listed table shapes and aggregates are checked; the method, the interpretation and any number written in prose are not",
  "tables are read as CSV (an RFC 4180 subset), TSV or JSON Lines of at most 16 MiB; numbers are plain decimals (-?digits[.digits][e±digits]) computed as doubles",
  "group values are compared as exact text, and rows whose group cell is empty are left out of the groups",
  "sum, min, max and mean cannot be checked (inconclusive) when the column, or any one group of a grouped rule, has only empty cells; sum and mean cannot be checked when a running sum goes beyond a double's range, which depends on the row order (the same values in another order may be checked)",
];
const GROUP_CAP_NOTE = `group comparison exceeded the safety limit of 10,000; split the table or change its group column`;

type Role = "source" | "target";
type State = "held" | "not_held" | "undecided";

interface Verdict {
  readonly state: State;
  readonly note: string;
  /** U-258: undecided because the source is under unreadable paths and query_table does not give the value. */
  readonly notCompared?: true;
  /** DR-76: this rule exceeded the per-table group cap. */
  readonly groupLimitExceeded?: true;
}

const held = (note: string): Verdict => ({ state: "held", note });
const notHeld = (note: string): Verdict => ({ state: "not_held", note });
const undecided = (note: string): Verdict => ({ state: "undecided", note });
const groupLimitUndecided = (): Verdict => ({ state: "undecided", note: GROUP_CAP_NOTE, groupLimitExceeded: true });

/** U-258: why a rule over an unreadable source is not compared (the source's own note follows it). */
export const NOT_GIVEN_NOTE = "not compared: query_table does not give this value to the model";
/** U-258: the verifier's limit when rules were not compared. */
export function notComparedLimit(count: number, rules: number): string {
  return `${count} of ${rules} rules were not compared: a table they check is under unreadable paths, and a verdict would tell the model what query_table does not give it`;
}
const notCompared = (rest = ""): Verdict => ({ state: "undecided", note: `${NOT_GIVEN_NOTE}${rest}`, notCompared: true });
/** U-258 (PM): why a rule whose checked table is under unreadable paths is not compared (the target's note follows it). */
export const NOT_JUDGED_NOTE = "not compared: a verdict on a table under unreadable paths would tell the model about it";
const notJudged = (): Verdict => ({ state: "undecided", note: NOT_JUDGED_NOTE, notCompared: true });
/**
 * verify-cross XV-4: why a rule over a source value made from a cell holding a registered value is not
 * compared, under unreadable paths or not: query_table gives no such value (null), and a verdict for or
 * against would go to the model in a repair and tell it whether a guess was right. No number, key or row.
 * Not counted in notComparedLimit, which speaks of unreadable paths.
 */
export const NOT_GIVEN_SECRET_NOTE = "not compared: query_table does not give a value made from a cell that holds a registered value";
const notGivenSecret = (rest = ""): Verdict => ({ state: "undecided", note: `${NOT_GIVEN_SECRET_NOTE}${rest}` });
/** verify-cross XV-4: that groups were left out for that reason, not how many or which. */
const SECRET_GROUPS_NOTE = "; the source's groups whose value is made from a cell that holds a registered value are not compared";

/**
 * A column name as its JSON literal, cut past MAX_SHOWN_NAME. verify-cut-mask (T-6): with the run's
 * mask the name is masked first and cut after (safeTextHead), so a registered value at the cut
 * becomes a whole token or goes. note-numbers-mask (sweep L1): the name itself is masked, before it
 * becomes a literal; in the literal a LF or a TAB is `\n` or `\t`, and a registered value split by
 * one is no longer found. A token reads the same in the literal. note-remask: the literal is masked
 * again before the cut, as its escapes (`\\`, `\"`, `\n`) can write a registered value the name did
 * not hold; the run's gate keeps the tokens it issued. Without secrets the mask leaves it as it is.
 */
function shownName(name: string, mask?: VerifierTextMask): string {
  const literal = maskedLiteral(name, mask);
  return literal === null ? NAME_NOT_MASKED : cutLiteral(literal);
}

/** A column name as its JSON literal, masked as shownName masks it, not cut; null when it cannot be masked. */
function maskedLiteral(name: string, mask?: VerifierTextMask): string | null {
  const masked = mask === undefined ? name : mask(name);
  if (masked === null) return null;
  return mask === undefined ? JSON.stringify(masked) : mask(JSON.stringify(masked));
}

/** A masked literal cut past MAX_SHOWN_NAME, never inside a privacy token or a surrogate pair. */
function cutLiteral(shown: string): string {
  return shown.length <= MAX_SHOWN_NAME ? shown : `${safeTextHead(shown, MAX_SHOWN_NAME - 4)}..."`;
}

/**
 * query-table-mask (mask-order sweep D3): the indexes of the literals a registered value crosses. A
 * key-like value is also found with its letters and digits only, so two neighbouring names can hold
 * it between them, and the run's mask finds it only in the names joined by ", " (as they are shown).
 * When the first is cut, the engine's later mask of the evidence no longer finds the rest. Masking the
 * joined literals again tells (the gate keeps its tokens, so only a crossing value changes the text).
 * query-table-fix (review L1): a name is marked with the names up to one whose joined text changes its
 * own part, the value that starts in it ending there; a change that leaves its part as it was is a value
 * of the names after it, found from them. So only the names a value crosses are marked, a value over
 * three names and one inside two of them included.
 * verify-cross XV-1: every value that starts in a name counts, not only the first found: each step's
 * masked text is compared with the step before's and the next literal, and the names up to `to` are
 * marked whenever the first difference is in the name's own part (a value from it, or one joined with
 * it, now reaches `to`). A long value whose first part is registered too marked only the names of the
 * first part, and its tail stayed shown. One masking of the whole list, then at most p(p-1)/2 maskings of
 * the pairs (p parts; none when the whole list masks as its parts alone).
 * verify-cross-02 (review VC-2): the name's own part is measured in the masked text so far (ownEnd), not
 * by its length as written: once a token stood for a long crossing, a later change past that token lay
 * within the old length and marked the plain names between. VC-1: a masking that fails anywhere marks
 * every part (closed): a failed pair stopped the look from that name, and the names a value from it
 * reached past the pair stayed shown.
 * `texts` are what is joined and masked, `alone` each one as the mask gives it alone (the masked literals
 * are both); see crossedNames for the second look on the names as written.
 */
function crossedLiterals(texts: readonly string[], alone: readonly string[], mask: VerifierTextMask): ReadonlySet<number> {
  const crossed = new Set<number>();
  const every = new Set(texts.keys());
  const joined = (from: number, to: number): string => texts.slice(from, to + 1).join(", ");
  if (texts.length < 2) return crossed;
  const whole = mask(joined(0, texts.length - 1));
  if (whole === null) return every;
  if (whole === alone.join(", ")) return crossed;
  for (let from = 0; from < texts.length - 1; from += 1) {
    // The name's own part with the ", " after it, as before.
    const own = `${alone[from] as string}, `;
    let before = alone[from] as string;
    for (let to = from + 1; to < texts.length; to += 1) {
      const masked = mask(joined(from, to));
      if (masked === null) return every;
      const expected = `${before}, ${alone[to] as string}`;
      if (masked !== expected && firstChange(masked, expected) < ownEnd(before, own)) {
        for (let index = from; index <= to; index += 1) crossed.add(index);
      }
      before = masked;
    }
  }
  return crossed;
}

/**
 * verify-cross-02 (review VC-2): where a name's own part (`own`: its masked literal and ", ") ends in `text`,
 * the masked text of it and the names after it so far: at the end of `own` while `text` begins with it as
 * written, else at the end of the token that took the name's end (a value from the name running on),
 * whatever the length of what that token stands for.
 */
function ownEnd(text: string, own: string): number {
  const at = firstChange(text, own);
  if (at >= own.length) return own.length;
  for (const match of text.matchAll(PRIVACY_TOKEN)) {
    if (match.index === at) return at + match[0].length;
    if (match.index > at) break;
  }
  return own.length;
}

/**
 * verify-cross XV-1: the names a registered value crosses, looked for twice and united: on the masked
 * literals (as shown), and on the names' literals as written, each compared with its own masking. A name
 * that holds a registered value whole is a token in its masked literal, and a token stops every later
 * match: a longer value that begins with that one and runs into the next names (its first part registered
 * too) was found neither here nor by the engine's mask, and its tail stayed shown. `literals` are the
 * masked ones (null: not maskable), `written` the names' literals as written, part for part.
 * verify-cross-02 (review VC-1): a written part the mask cannot mask alone marks every part (closed), as a
 * failed masking in crossedLiterals does. Maskings: p of the written parts alone and, for each look, one of
 * the whole list and at most p(p-1)/2 of pairs: at most p(p-1) + p + 2 in all (p parts).
 */
function crossedNames(literals: readonly (string | null)[], written: readonly string[], mask: VerifierTextMask): Set<number> {
  const shown = literals.map((literal) => literal ?? NAME_NOT_MASKED);
  const crossed = new Set(crossedLiterals(shown, shown, mask));
  const alone = written.map((text) => mask(text));
  if (alone.some((text) => text === null)) return new Set(written.keys());
  for (const index of crossedLiterals(written, alone as string[], mask)) crossed.add(index);
  return crossed;
}

/**
 * verify-cross XV-1: where two masked texts first differ, moved back to the start of a privacy token that
 * difference falls in (two tokens share their first characters), in either text.
 */
function firstChange(a: string, b: string): number {
  let at = 0;
  while (at < a.length && at < b.length && a.charCodeAt(at) === b.charCodeAt(at)) at += 1;
  for (const text of [a, b]) {
    for (const match of text.matchAll(PRIVACY_TOKEN)) {
      if (match.index > at) break;
      if (match.index + match[0].length > at) at = Math.min(at, match.index);
    }
  }
  return at;
}

/**
 * note-numbers-mask (D3): the run's mask as a question for a table cell: true when it changes the
 * cell (a registered value in it) or cannot mask it. query-table-mask (review L4): each text's answer
 * is remembered for the rule (rememberedSecretCell); a real run always gives a mask. Absent without
 * a mask (tests and callers outside a run).
 */
function secretCellOf(mask?: VerifierTextMask): ((cell: string) => boolean) | undefined {
  return mask === undefined ? undefined : rememberedSecretCell((cell) => mask(cell) !== cell);
}

/**
 * verify-cross XV-2: how far past the listed names the crossing check looks, in UTF-16 units of their
 * joined literals (the slack privacy.md 13 names for a split value). Past it, see crossedListed.
 */
const CROSSING_LOOKAHEAD = 4096;

/**
 * verify-cross XV-2: the listed names (the first MAX_LISTED_PROBLEMS) a registered value crosses, judged
 * with the names after them as well: a value across the 20th and the 21st name left the 20th shown with
 * its piece. The names after the listed ones are one more part, their literals joined, as far as
 * CROSSING_LOOKAHEAD; that part's own mark is not shown. When names lie past it, the listed names joined
 * with all the rest are masked once and compared with each side masked alone: if they differ (a value
 * crosses from the listed names into the rest), the listed names from the first one not written as it is
 * in that masking are the fixed text (closed: such a value may end past the look-ahead). That masking is
 * of the names as written (crossedNames' second look). Without registered values in the names the
 * maskings agree and nothing changes. verify-cross-02 (VC-1): a failed masking there marks every listed name.
 * Maskings for n listed names (n <= MAX_LISTED_PROBLEMS) with w more inside the look-ahead and a rest past
 * it, besides the 2n of shownNames' literals: 2w for the look-ahead's literals; crossedNames over p = n + 1
 * parts (n without names past the listed), at most p(p-1) + p + 2; past the look-ahead 3 of the joined lists
 * and at most n of the listed written parts alone. For n = 20 with names past them: 40 + 2w + 443 + 23.
 */
function crossedListed(names: readonly string[], literals: readonly (string | null)[], mask: VerifierTextMask): ReadonlySet<number> {
  const writtenListed = names.slice(0, literals.length).map((name) => JSON.stringify(name));
  if (names.length <= literals.length) return crossedNames(literals, writtenListed, mask);
  const rest: string[] = [];
  const restWritten: string[] = [];
  let length = 0;
  let next = literals.length;
  for (; next < names.length && length < CROSSING_LOOKAHEAD; next += 1) {
    const literal = maskedLiteral(names[next] as string, mask) ?? NAME_NOT_MASKED;
    rest.push(literal);
    restWritten.push(JSON.stringify(names[next]));
    length += literal.length + 2;
  }
  const crossed = crossedNames([...literals, rest.join(", ")], [...writtenListed, restWritten.join(", ")], mask);
  crossed.delete(literals.length);
  if (next < names.length) {
    for (; next < names.length; next += 1) restWritten.push(JSON.stringify(names[next]));
    const listed = writtenListed.join(", ");
    const tail = restWritten.join(", ");
    const both = mask(`${listed}, ${tail}`);
    const left = mask(listed);
    const right = mask(tail);
    if (both === null || left === null || right === null) return new Set(literals.keys());
    if (both !== `${left}, ${right}`) {
      let first = 0;
      for (let at = 0; first < literals.length; first += 1) {
        const alone = mask(writtenListed[first] as string);
        if (alone === null) return new Set(literals.keys());
        if (!both.startsWith(`${alone}, `, at)) break;
        at += alone.length + 2;
      }
      for (let index = first; index < literals.length; index += 1) crossed.add(index);
    }
  }
  return crossed;
}

/**
 * Names as JSON literals in brackets, at most MAX_LISTED_PROBLEMS. query-table-mask (sweep D3): a name
 * a registered value crosses with its neighbour (crossedLiterals) is the fixed text for a name that
 * could not be masked, as is one the mask fails on; the others are cut one by one as before. verify-cross
 * XV-2: the crossing is judged with the names past the listed ones too (crossedListed).
 */
function shownNames(names: readonly string[], mask?: VerifierTextMask): string {
  const literals = names.slice(0, MAX_LISTED_PROBLEMS).map((name) => maskedLiteral(name, mask));
  const crossed = mask === undefined ? new Set<number>() : crossedListed(names, literals, mask);
  const listed = literals.map((literal, index) => (literal === null || crossed.has(index) ? NAME_NOT_MASKED : cutLiteral(literal))).join(", ");
  return names.length > MAX_LISTED_PROBLEMS ? `[${listed}, … ${names.length - MAX_LISTED_PROBLEMS} more]` : `[${listed}]`;
}

function describeTable(ref: TableRef): string {
  return `"${String(ref.path)}" (${String(ref.format)})`;
}

function describeProblem(problem: TableProblem): string {
  const where = [
    problem.dataRow === null ? null : `data row ${problem.dataRow}`,
    problem.line === null ? null : `line ${problem.line}`,
  ].filter((item) => item !== null);
  return `${problem.code.replace(/_/g, " ")}${where.length > 0 ? ` at ${where.join(", ")}` : ""}`;
}

/** U-258: a parse problem without its place, for a source under unreadable paths. */
function describeProblemCode(problem: TableProblem): string {
  return problem.code.replace(/_/g, " ");
}

/** U-202: what a rule's tables are read with. */
interface Reading {
  readonly maxBytes: number;
  readonly chunkBytes: number;
  /** U-223 (R-6): the run's unreadable paths as the gate matches them; null when there are none. */
  readonly unreadable: PathSet | null;
  /** U-258: the run's group size k, never below 5 (a grouped aggregate over such a source compares groups of at least k rows). */
  readonly minGroupSize: number;
  /** IR-C2: the run's signal, looked at before each chunk and each table and before comparing. */
  readonly signal: AbortSignal;
  /** verify-cut-mask: the run's mask for the names the evidence shows (shownName). */
  readonly mask?: VerifierTextMask;
}

/** IR-C2: the run's signal stopped a rule while it read its tables; the rule ends undecided. */
class RuleCancelled extends Error {}

/** U-223 (R-6): what the evidence says, once per rule, in place of the numbers read from such a source. */
export const UNREADABLE_SOURCE_NOTE = "the source is under unreadable paths, so no number read from it is written";
/**
 * U-223 (PM, after R-6): the same for a target under unreadable paths (an aggregate's `target`, a
 * `table_shape` table): no cell value read from it (the found number, nor a recomputed number that
 * agreed with it) and no row or group count of it. U-258 (PM): a rule over such a table is not
 * compared at all; this note follows its NOT_JUDGED_NOTE.
 */
export const UNREADABLE_TARGET_NOTE = "the target is under unreadable paths, so no cell value or row count read from it is written";

/** U-223: which tables of a rule are under unreadable paths. */
interface Hidden {
  readonly source: boolean;
  readonly target: boolean;
}

/** U-223 (R-6): the matcher of the run's unreadable paths, as the policy gate builds it (./unreadable.ts, U-276). */
const unreadableSet = unreadablePathSet;

/**
 * A table read through: its columns and data rows, and (U-223) its real path relative to the root
 * as `Workspace.resolve` gave it; what else a rule needs its sink kept.
 */
type Loaded =
  | { readonly ok: true; readonly columns: readonly string[]; readonly rows: number; readonly relative: string }
  | {
      readonly ok: false;
      readonly fixable: boolean;
      readonly note: string;
      /** U-258: the real path relative to the root, once `Workspace.resolve` gave it. */
      readonly relative?: string;
      /** U-258: the note without a data row or line, where the note names one (a parse problem). */
      readonly unplacedNote?: string;
    };

/** U-223 (R-6): whether a table read through is under the run's unreadable paths (links resolved). */
async function isUnreadable(loaded: { readonly relative?: string }, workspace: Workspace, reading: Reading): Promise<boolean> {
  return reading.unreadable !== null && loaded.relative !== undefined && (await reading.unreadable.coversEffective(loaded.relative, workspace));
}

/** U-223: a verdict whose source or target is under unreadable paths says so once each, after its own note. */
function withUnreadableNotes(verdict: Verdict, hidden: Hidden): Verdict {
  const notes = [hidden.source ? UNREADABLE_SOURCE_NOTE : null, hidden.target ? UNREADABLE_TARGET_NOTE : null].filter((note): note is string => note !== null);
  return notes.length === 0 ? verdict : { ...verdict, note: [verdict.note, ...notes].join("; ") };
}

function isTableRef(value: unknown): value is TableRef {
  if (typeof value !== "object" || value === null) return false;
  const ref = value as { path?: unknown; format?: unknown };
  return typeof ref.path === "string" && ref.path.length > 0 && (TABLE_FORMATS as readonly unknown[]).includes(ref.format);
}

function errorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}

/**
 * Reads one table through, in chunks, into `sink`. `fixable` marks problems the model could fix in
 * a file it wrote (missing, too large, not UTF-8, does not parse); the role decides what that means.
 * The problems rank as the whole-table reading ranked them: a read error, then the size, then UTF-8,
 * then parsing (scanTable reads to the end after a problem for that). A sink's error is not a read
 * error: it passes through to the verifier's "check failed".
 */
async function loadTable(ref: TableRef, workspace: Workspace, reading: Reading, sink: TableSink = {}): Promise<Loaded> {
  const { maxBytes, signal } = reading;
  // IR-C2: a rule's second table is not opened after the run's signal (RuleCancelled).
  if (signal.aborted) throw new RuleCancelled();
  const resolved = await workspace.resolve(ref.path, "read");
  if (!resolved.ok) return { ok: false, fixable: false, note: `path rejected (${resolved.code})` };
  const relative = resolved.path.relative;
  const failed = (fixable: boolean, note: string, unplacedNote?: string): Loaded => ({ ok: false, fixable, note, relative, ...(unplacedNote === undefined ? {} : { unplacedNote }) });
  let handle: fs.FileHandle;
  try {
    handle = await fs.open(resolved.path.absolute, "r");
  } catch (error) {
    const code = errorCode(error);
    if (code === "ENOENT" || code === "ENOTDIR") return failed(true, "file not found");
    return failed(false, `file could not be opened (${code ?? "unknown error"})`);
  }
  const read = { bytes: 0, failed: false, error: undefined as unknown, cancelled: false };
  let scanned: TableScanOutcome;
  try {
    let info: Awaited<ReturnType<fs.FileHandle["stat"]>>;
    try {
      info = await handle.stat();
    } catch (error) {
      return failed(false, `file could not be read (${errorCode(error) ?? "unknown error"})`);
    }
    if (!info.isFile()) return failed(true, "not a regular file");
    if (info.size > maxBytes) return failed(true, `larger than ${maxBytes} bytes`);
    // One byte more than allowed tells a file that grew after stat.
    const limit = Math.min(info.size, maxBytes) + 1;
    const buffer = Buffer.alloc(Math.max(1, Math.min(reading.chunkBytes, limit)));
    const file = handle;
    const chunks = async function* (): AsyncGenerator<Uint8Array> {
      while (read.bytes < limit) {
        // IR-C2: no chunk is read after the run's signal; the scan ends here and the rule is cancelled.
        if (signal.aborted) {
          read.cancelled = true;
          return;
        }
        let bytesRead: number;
        try {
          ({ bytesRead } = await file.read(buffer, 0, Math.min(buffer.length, limit - read.bytes), read.bytes));
        } catch (error) {
          read.failed = true;
          read.error = error;
          return;
        }
        if (bytesRead === 0) return;
        read.bytes += bytesRead;
        // The decoder takes the chunk before the next read reuses the buffer.
        yield buffer.subarray(0, bytesRead);
      }
    };
    scanned = await scanTable(chunks(), ref.format, sink);
  } finally {
    await handle.close().catch(() => undefined);
  }
  // IR-C2: a table cut short by the signal, or a signal after the last chunk, decides nothing (no comparison follows).
  if (read.cancelled || signal.aborted) throw new RuleCancelled();
  if (read.failed) return failed(false, `file could not be read (${errorCode(read.error) ?? "unknown error"})`);
  if (read.bytes > maxBytes) return failed(true, `larger than ${maxBytes} bytes`);
  if (!scanned.ok) {
    // The default decoder drops a leading byte order mark (scanTable decodes as before).
    if (scanned.reason === "not_text") return failed(true, "not UTF-8 text");
    return failed(true, `does not parse as ${ref.format}: ${describeProblem(scanned.problem)}`, `does not parse as ${ref.format}: ${describeProblemCode(scanned.problem)}`);
  }
  return { ok: true, columns: scanned.columns, rows: scanned.rows, relative };
}

/** U-202: finds a column as `findColumn` does on the whole table, while the columns arrive (stream.ts). */
class ColumnAt {
  private index: number | null = null;

  constructor(private readonly name: string) {}

  see(columns: readonly string[]): void {
    if (this.index !== null) return;
    const found = findColumn({ columns }, this.name);
    if (found.ok) this.index = found.index;
  }

  /** The row's cell; empty while the column is not known (a jsonl row without the key, or a column the verdict refuses). */
  cell(cells: TableCells): string {
    if ("get" in cells) return cells.get(this.name) ?? "";
    return this.index === null ? "" : (cells[this.index] ?? "");
  }
}

/**
 * U-202: an aggregate's source as it is read: the running value of the column (without groupBy), or
 * per group in order of first appearance with its first data row, and the rows without a group
 * value, as `columnCells` and `groupCells` gave them over the whole table.
 */
class SourceTally implements TableSink {
  readonly total: RunningAggregate;
  readonly groups = new Map<string, { readonly firstDataRow: number; readonly aggregate: RunningAggregate; rows: number }>();
  withoutKey = 0;
  exceededGroupLimit = false;
  private readonly column: ColumnAt;
  private readonly key: ColumnAt | null;

  /** note-numbers-mask (D3): `secretCell` (secretCellOf) goes to every aggregate (RunningAggregate.fromSecret). */
  constructor(
    column: string,
    groupBy: string | null,
    private readonly op: AggregateOp,
    private readonly secretCell?: (cell: string) => boolean,
  ) {
    this.total = new RunningAggregate(op, "refuse", secretCell);
    this.column = new ColumnAt(column);
    this.key = groupBy === null ? null : new ColumnAt(groupBy);
  }

  columns(columns: readonly string[]): void {
    this.column.see(columns);
    this.key?.see(columns);
  }

  sparseRow(cells: ReadonlyMap<string, string>, dataRow: number): void {
    this.row(cells, dataRow);
  }

  row(cells: TableCells, dataRow: number): void {
    const cell = this.column.cell(cells);
    if (this.key === null) {
      this.total.add(cell, dataRow);
      return;
    }
    const key = this.key.cell(cells);
    if (key.length === 0) {
      this.withoutKey += 1;
      return;
    }
    let group = this.groups.get(key);
    if (group === undefined) {
      if (this.groups.size >= MAX_DATA_CHECK_GROUPS) {
        this.exceededGroupLimit = true;
        return;
      }
      group = { firstDataRow: dataRow, aggregate: new RunningAggregate(this.op, "refuse", this.secretCell), rows: 0 };
      this.groups.set(key, group);
    }
    group.rows += 1;
    group.aggregate.add(cell, dataRow);
  }
}

/**
 * U-202: an aggregate's target as it is read: without groupBy, the compared cell of data row 1; with
 * it, the data rows whose key is empty (in order), and per key in order of first appearance its data
 * rows and the compared cell of the first of them (the only one compared).
 */
class TargetTally implements TableSink {
  firstCell = "";
  readonly emptyKeyRows: number[] = [];
  readonly byKey = new Map<string, { readonly rows: number[]; readonly cell: string }>();
  exceededGroupLimit = false;
  private readonly column: ColumnAt;
  private readonly key: ColumnAt | null;

  constructor(column: string, keyColumn: string | null) {
    this.column = new ColumnAt(column);
    this.key = keyColumn === null ? null : new ColumnAt(keyColumn);
  }

  columns(columns: readonly string[]): void {
    this.column.see(columns);
    this.key?.see(columns);
  }

  sparseRow(cells: ReadonlyMap<string, string>, dataRow: number): void {
    this.row(cells, dataRow);
  }

  row(cells: TableCells, dataRow: number): void {
    if (this.key === null) {
      if (dataRow === 1) this.firstCell = this.column.cell(cells);
      return;
    }
    const key = this.key.cell(cells);
    if (key.length === 0) {
      this.emptyKeyRows.push(dataRow);
      return;
    }
    const entry = this.byKey.get(key);
    if (entry === undefined && this.byKey.size >= MAX_DATA_CHECK_GROUPS) {
      this.exceededGroupLimit = true;
      return;
    }
    if (entry === undefined) this.byKey.set(key, { rows: [dataRow], cell: this.column.cell(cells) });
    else entry.rows.push(dataRow);
  }
}

/** What a load problem means for a table in this role. */
function loadVerdict(role: Role, ref: TableRef, loaded: Extract<Loaded, { ok: false }>): Verdict {
  const note = `${role} ${describeTable(ref)}: ${loaded.note}`;
  return role === "target" && loaded.fixable ? notHeld(note) : undecided(note);
}

/**
 * U-258: a source's load problem. For a source under unreadable paths the note names no data row or
 * line (where it does not parse) and says once that the source is under unreadable paths.
 */
async function sourceLoadVerdict(ref: TableRef, loaded: Extract<Loaded, { ok: false }>, workspace: Workspace, reading: Reading): Promise<Verdict> {
  if (!(await isUnreadable(loaded, workspace, reading))) return loadVerdict("source", ref, loaded);
  const unplaced = { ...loaded, note: loaded.unplacedNote ?? loaded.note };
  return withUnreadableNotes(loadVerdict("source", ref, unplaced), { source: true, target: false });
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function describeRows(rows: RowCountRule): string {
  if ("equals" in rows) return `exactly ${rows.equals} data rows`;
  if ("sameAs" in rows) return `as many data rows as ${isTableRef(rows.sameAs) ? describeTable(rows.sameAs) : "another table"}`;
  const parts = [rows.min === undefined ? null : `at least ${rows.min}`, rows.max === undefined ? null : `at most ${rows.max}`];
  return `${parts.filter((item) => item !== null).join(" and ")} data rows`;
}

/** A label for `checked`, built from the rule (configuration text, not table content). */
export function describeDataRule(rule: DataRule, mask?: VerifierTextMask): string {
  if (rule.type === "table_shape") {
    const parts: string[] = [];
    if (rule.columns !== undefined) {
      parts.push(`${rule.columnsMatch === "includes" ? "includes the columns" : "has exactly the columns"} ${shownNames(rule.columns, mask)}`);
    }
    if (rule.rows !== undefined) parts.push(`has ${describeRows(rule.rows)}`);
    return `table ${describeTable(rule.table)} ${parts.length > 0 ? parts.join(" and ") : "parses"}`;
  }
  const grouped = rule.groupBy === undefined ? "" : ` grouped by ${shownName(rule.groupBy, mask)}`;
  const key = rule.targetKeyColumn === undefined ? "" : ` (key column ${shownName(rule.targetKeyColumn, mask)})`;
  const tolerance = toleranceOf(rule.tolerance);
  return (
    `${rule.op} of ${shownName(rule.column, mask)} in ${describeTable(rule.source)}${grouped} matches ` +
    `${shownName(rule.targetColumn, mask)} in ${describeTable(rule.target)}${key} within ` +
    `absolute ${tolerance?.absolute ?? "?"}, relative ${tolerance?.relative ?? "?"}`
  );
}

function toleranceOf(given: unknown): Tolerance | null {
  if (given === undefined) return DEFAULT_DATA_TOLERANCE;
  if (typeof given !== "object" || given === null) return null;
  const { absolute, relative } = given as { absolute?: unknown; relative?: unknown };
  const valid = (value: unknown): boolean => value === undefined || (typeof value === "number" && Number.isFinite(value) && value >= 0);
  if (!valid(absolute) || !valid(relative)) return null;
  return {
    absolute: (absolute as number | undefined) ?? DEFAULT_DATA_TOLERANCE.absolute,
    relative: (relative as number | undefined) ?? DEFAULT_DATA_TOLERANCE.relative,
  };
}

/** Collects problems and reports the first MAX_LISTED_PROBLEMS of them. */
class Problems {
  private readonly listed: string[] = [];
  private count = 0;
  add(note: string): void {
    this.count += 1;
    if (this.listed.length < MAX_LISTED_PROBLEMS) this.listed.push(note);
  }
  get size(): number {
    return this.count;
  }
  text(): string {
    const more = this.count - this.listed.length;
    return `${this.listed.join("; ")}${more > 0 ? `; … ${more} more` : ""}`;
  }
}

async function checkShape(
  rule: Extract<DataRule, { type: "table_shape" }>,
  workspace: Workspace,
  reading: Reading,
): Promise<Verdict> {
  if (!isTableRef(rule.table)) return undecided("the rule is not valid: table needs a path and a format (csv, tsv or jsonl)");
  if (rule.columns !== undefined && !(Array.isArray(rule.columns) && rule.columns.every((name) => typeof name === "string"))) {
    return undecided("the rule is not valid: columns must be a list of names");
  }
  const match = rule.columnsMatch ?? "exact";
  if (match !== "exact" && match !== "includes") return undecided('the rule is not valid: columnsMatch must be "exact" or "includes"');

  const loaded = await loadTable(rule.table, workspace, reading);
  // U-258 (PM): a table under unreadable paths is not judged, not even whether it is there.
  if (await isUnreadable(loaded, workspace, reading)) return withUnreadableNotes(notJudged(), { source: false, target: true });
  if (!loaded.ok) return loadVerdict("target", rule.table, loaded);
  const table = loaded;
  const problems = new Problems();
  const notes: string[] = [];
  /** U-223 (R-6): the `rows.sameAs` table is under unreadable paths: its row count is not written. */
  let hiddenSource = false;

  if (rule.columns !== undefined) {
    const expected = rule.columns;
    const ok =
      match === "exact"
        ? expected.length === table.columns.length && expected.every((name, index) => table.columns[index] === name)
        : expected.every((name) => table.columns.includes(name));
    if (ok) notes.push(`columns as required`);
    else if (match === "exact") problems.add(`columns ${shownNames(table.columns, reading.mask)}, expected exactly ${shownNames(expected, reading.mask)}`);
    else problems.add(`missing columns ${shownNames(expected.filter((name) => !table.columns.includes(name)), reading.mask)}`);
  }

  if (rule.rows !== undefined) {
    const rows = rule.rows as Partial<{ equals: unknown; min: unknown; max: unknown; sameAs: unknown }>;
    const forms = ["equals", "sameAs"].filter((name) => (rows as Record<string, unknown>)[name] !== undefined).length;
    const ranged = rows.min !== undefined || rows.max !== undefined;
    if (forms + (ranged ? 1 : 0) !== 1) return undecided("the rule is not valid: rows needs exactly one of equals, min/max or sameAs");
    const count = table.rows;
    if (rows.equals !== undefined) {
      if (!isCount(rows.equals)) return undecided("the rule is not valid: rows.equals must be a whole number");
      if (count === rows.equals) notes.push(`${count} data rows`);
      else problems.add(`${count} data rows, expected ${rows.equals}`);
    } else if (rows.sameAs !== undefined) {
      if (!isTableRef(rows.sameAs)) return undecided("the rule is not valid: rows.sameAs needs a path and a format");
      const other = await loadTable(rows.sameAs, workspace, reading);
      if (!other.ok) return sourceLoadVerdict(rows.sameAs, other, workspace, reading);
      const expected = other.rows;
      hiddenSource = await isUnreadable(other, workspace, reading);
      // U-258: describe gives no row count of a table under k rows, so neither does this rule.
      if (hiddenSource && expected < reading.minGroupSize) {
        const rest = problems.size > 0 ? null : notes.length > 0 ? `; ${notes.join("; ")}` : "";
        if (rest === null) {
          problems.add("the row count is not compared: query_table does not give it to the model");
          return withUnreadableNotes(notHeld(problems.text()), { source: true, target: false });
        }
        return withUnreadableNotes(notCompared(rest), { source: true, target: false });
      }
      const as = describeTable(rows.sameAs);
      if (count === expected) notes.push(`${count} data rows, as ${as}`);
      else if (hiddenSource) problems.add(`${count} data rows, not as many as ${as}`);
      else problems.add(`${count} data rows, expected ${expected} as ${as}`);
    } else {
      if ((rows.min !== undefined && !isCount(rows.min)) || (rows.max !== undefined && !isCount(rows.max))) {
        return undecided("the rule is not valid: rows.min and rows.max must be whole numbers");
      }
      const min = rows.min as number | undefined;
      const max = rows.max as number | undefined;
      const range = { ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
      if ((min === undefined || count >= min) && (max === undefined || count <= max)) notes.push(`${count} data rows`);
      else problems.add(`${count} data rows, expected ${describeRows(range)}`);
    }
  }

  const verdict = problems.size > 0 ? notHeld(problems.text()) : held(notes.length > 0 ? notes.join("; ") : "the table parses");
  return withUnreadableNotes(verdict, { source: hiddenSource, target: false });
}

/**
 * What an aggregate problem in the source means: the model cannot fix the input. U-258: for a source
 * under unreadable paths (`unplaced`) no data row is named and `scope` is empty.
 */
function sourceProblem(
  outcome: Extract<AggregateOutcome, { ok: false }>,
  column: string,
  scope: string,
  unplaced = false,
  mask?: VerifierTextMask,
): Verdict {
  switch (outcome.problem) {
    case "not_a_number":
      if (unplaced) return undecided(`a source cell of column ${shownName(column, mask)} is not a number`);
      return undecided(`source data row ${outcome.dataRow} of column ${shownName(column, mask)} is not a number${scope}`);
    case "no_values":
      return undecided(`source column ${shownName(column, mask)} has no number to compute${scope}`);
    case "out_of_range":
      // R-13 L-1: the source's numbers overflow a double while being added; the target cannot fix that.
      return undecided(`the computation over source column ${shownName(column, mask)} is out of range of a double${scope}`);
  }
}

function compareValue(
  recomputed: number,
  cell: string,
  targetRow: number,
  targetColumn: string,
  tolerance: Tolerance,
  problems: Problems,
  label: string,
  hidden: Hidden,
  mask?: VerifierTextMask,
  withheld = false,
): boolean {
  const found = cell.length === 0 ? null : parseNumber(cell);
  if (found === null) {
    problems.add(`target data row ${targetRow} of column ${shownName(targetColumn, mask)} is ${cell.length === 0 ? "empty" : "not a number"}${label}`);
    return false;
  }
  if (withinTolerance(recomputed, found, tolerance)) return true;
  // U-223 (R-6): neither number for a source under unreadable paths, only where it did not match. A
  // target under them is not compared at all (U-258), so it does not come here. note-numbers-mask
  // (D3): the same words when the target's cell holds a registered value (`withheld`); a source value made
  // from such a cell is not compared at all (verify-cross XV-4), so it does not come here either.
  const where = `target data row ${targetRow} of column ${shownName(targetColumn, mask)} does not match${label}`;
  if (hidden.source || withheld) problems.add(where);
  else problems.add(`target data row ${targetRow}${label}: recomputed ${recomputed}, found ${found}`);
  return false;
}

async function checkAggregate(
  rule: Extract<DataRule, { type: "aggregate_match" }>,
  workspace: Workspace,
  reading: Reading,
): Promise<Verdict> {
  if (!isTableRef(rule.source) || !isTableRef(rule.target)) return undecided("the rule is not valid: source and target need a path and a format");
  if (typeof rule.column !== "string" || typeof rule.targetColumn !== "string") return undecided("the rule is not valid: column and targetColumn are required");
  if (!(AGGREGATE_OPS as readonly unknown[]).includes(rule.op)) return undecided("the rule is not valid: op must be sum, count, min, max or mean");
  const grouped = rule.groupBy !== undefined;
  if (grouped !== (rule.targetKeyColumn !== undefined)) return undecided("the rule is not valid: groupBy and targetKeyColumn go together");
  if (grouped && (typeof rule.groupBy !== "string" || typeof rule.targetKeyColumn !== "string")) {
    return undecided("the rule is not valid: groupBy and targetKeyColumn must be column names");
  }
  const tolerance = toleranceOf(rule.tolerance);
  if (tolerance === null) return undecided("the rule is not valid: tolerance values must be finite non-negative numbers");
  const op: AggregateOp = rule.op;

  // U-202: each table is read once, its tally kept by the rule's columns; the verdict below asks in
  // the order the whole-table reading asked (columns first, then the computed values).
  // note-numbers-mask (D3): a number made from a cell holding a registered value is not written.
  const secretCell = secretCellOf(reading.mask);
  const sourceTally = new SourceTally(rule.column, grouped ? (rule.groupBy as string) : null, op, secretCell);
  const source = await loadTable(rule.source, workspace, reading, sourceTally);
  if (!source.ok) return sourceLoadVerdict(rule.source, source, workspace, reading);
  // U-223 (R-6): every verdict from here on says once that the source is under unreadable paths,
  // and none of them writes a number read from it; the same for the target (PM), once it is read.
  const hidden: { source: boolean; target: boolean } = { source: await isUnreadable(source, workspace, reading), target: false };
  const finish = (verdict: Verdict): Verdict => withUnreadableNotes(verdict, hidden);
  const targetTally = new TargetTally(rule.targetColumn, grouped ? (rule.targetKeyColumn as string) : null);
  const target = await loadTable(rule.target, workspace, reading, targetTally);
  hidden.target = await isUnreadable(target, workspace, reading);
  // U-258 (PM): a target under unreadable paths is not judged, not even whether it is there.
  if (hidden.target) return finish(notJudged());
  if (!target.ok) return finish(loadVerdict("target", rule.target, target));
  // Keep scanning both tables before deciding: read/size/UTF-8/parse failures retain loadTable's
  // existing precedence. Cap failures do not erase ordinary rule failures, which still win globally.
  if (grouped && (sourceTally.exceededGroupLimit || targetTally.exceededGroupLimit)) {
    return finish(groupLimitUndecided());
  }
  // U-258: query_table does not give min or max of an unreadable table (Q-2), so neither does this rule.
  if (hidden.source && (op === "min" || op === "max")) return finish(notCompared());

  const sourceColumn = findColumn(source, rule.column);
  if (!sourceColumn.ok) return finish(undecided(`source column ${shownName(rule.column, reading.mask)} is ${sourceColumn.problem}`));
  const targetColumn = findColumn(target, rule.targetColumn);
  if (!targetColumn.ok) return finish(notHeld(`target column ${shownName(rule.targetColumn, reading.mask)} is ${targetColumn.problem}`));
  const problems = new Problems();

  const k = reading.minGroupSize;
  if (!grouped) {
    // U-258: the whole table is one group; query_table hides it under k rows and its value under k cells.
    if (hidden.source && source.rows < k) return finish(notCompared());
    const outcome = sourceTally.total.result();
    if (hidden.source && (outcome.ok ? outcome.values < k : outcome.problem === "no_values")) return finish(notCompared());
    if (!outcome.ok) return finish(sourceProblem(outcome, rule.column, "", hidden.source, reading.mask));
    // verify-cross XV-4: a value made from a cell holding a registered value is not compared.
    if (sourceTally.total.fromSecret()) return finish(notGivenSecret());
    if (target.rows !== 1) return finish(notHeld(`target has ${target.rows} data rows; expected exactly 1`));
    const cell = targetTally.firstCell;
    const withheld = secretCell?.(cell) === true;
    if (compareValue(outcome.value, cell, 1, rule.targetColumn, tolerance, problems, "", hidden, reading.mask, withheld)) {
      // The recomputed number agrees with the target's own: written for neither hidden table, nor
      // when the target's cell holds a registered value (note-numbers-mask D3).
      return finish(held(hidden.source || withheld ? "target data row 1 agrees" : `recomputed ${outcome.value} from ${outcome.values} cells; target data row 1 agrees`));
    }
    return finish(notHeld(problems.text()));
  }

  const groupBy = rule.groupBy as string;
  const keyName = rule.targetKeyColumn as string;
  const keyColumn = findColumn(source, groupBy);
  if (!keyColumn.ok) return finish(undecided(`source column ${shownName(groupBy, reading.mask)} is ${keyColumn.problem}`));
  const targetKey = findColumn(target, keyName);
  if (!targetKey.ok) return finish(notHeld(`target column ${shownName(keyName, reading.mask)} is ${targetKey.problem}`));

  // U-258 (F-1): for a source under unreadable paths only the groups of at least k rows are compared,
  // as query_table shows only those; the others are left out before anything is computed of them.
  const shown = [...sourceTally.groups].filter(([, group]) => !hidden.source || group.rows >= k);
  const hiddenGroups = sourceTally.groups.size - shown.length;
  const shownKeys = new Set(shown.map(([key]) => key));
  // U-258 (PM): a shown group whose value comes from fewer than k cells (none at all included) is left
  // out too, as query_table gives its value as null.
  let fewCells = 0;
  // R-13 L-2 (PM decision: kept, and named in DATA_CHECKS_LIMITS): a group without any number in the
  // column leaves the whole rule undecided, like every other source problem.
  const computed = new Map<string, { value: number; firstDataRow: number }>();
  // verify-cross XV-4: a group whose value is made from a cell holding a registered value is left out as a
  // group with too few cells is: its key was given (query_table shows it with a null value), its row is not
  // compared, and it is no missing group.
  const secretGroups = new Set<string>();
  for (const [key, group] of shown) {
    const outcome = group.aggregate.result();
    if (hidden.source && (outcome.ok ? outcome.values < k : outcome.problem === "no_values")) {
      fewCells += 1;
      continue;
    }
    if (!outcome.ok) {
      // U-258 (F-2): no source data row, no group label for a source under unreadable paths.
      return finish(sourceProblem(outcome, rule.column, hidden.source ? "" : ` (group first seen at source data row ${group.firstDataRow})`, hidden.source, reading.mask));
    }
    if (group.aggregate.fromSecret()) {
      secretGroups.add(key);
      continue;
    }
    computed.set(key, { value: outcome.value, firstDataRow: group.firstDataRow });
  }

  for (const dataRow of targetTally.emptyKeyRows) problems.add(`target data row ${dataRow} has an empty key`);
  const targetRows = targetTally.byKey;
  let agreed = 0;
  let missing = 0;
  for (const [key, { value, firstDataRow }] of computed) {
    const entry = targetRows.get(key);
    const label = hidden.source ? "" : ` (group first seen at source data row ${firstDataRow})`;
    if (entry === undefined) {
      if (hidden.source) missing += 1;
      else problems.add(`no target row for the group first seen at source data row ${firstDataRow}`);
      continue;
    }
    const rows = entry.rows;
    if (rows.length > 1) {
      problems.add(`target data rows ${rows.join(", ")} have the same key${label}`);
      continue;
    }
    const targetRow = rows[0] as number;
    const withheld = secretCell?.(entry.cell) === true;
    if (compareValue(value, entry.cell, targetRow, rule.targetColumn, tolerance, problems, label, hidden, reading.mask, withheld)) agreed += 1;
  }
  if (missing > 0) problems.add(`no target row for ${missing} of the source's groups of at least ${k} rows`);
  if (hidden.source) {
    // U-258 (F-1): a key of a hidden group and a key no source row has read alike, counted by target row.
    let strange = 0;
    // A group shown with its value left out is no stranger: its key was given; its row is not compared.
    for (const [key, { rows }] of targetRows) if (!shownKeys.has(key)) strange += rows.length;
    if (strange > 0) {
      problems.add(`${strange} target data ${strange === 1 ? "row has" : "rows have"} a key that is not one of the source's groups of at least ${k} rows`);
    }
  } else {
    for (const [key, { rows }] of targetRows) {
      if (!computed.has(key) && !secretGroups.has(key)) problems.add(`target data row ${rows[0]} has a key that no source row has`);
    }
  }
  // U-223 (R-6): how many source rows had no group value is a number read from the source.
  const skipped =
    sourceTally.withoutKey === 0 ? "" : hidden.source ? "; source rows without a group value left out" : `; ${sourceTally.withoutKey} source rows without a group value left out`;
  // U-258: that groups were left out is said, not how many or which.
  const leftOut =
    (hiddenGroups === 0 ? "" : `; the source's groups of fewer than ${k} rows are not compared`) +
    (fewCells === 0 ? "" : `; the source's groups whose value comes from fewer than ${k} cells are not compared`) +
    (secretGroups.size === 0 ? "" : SECRET_GROUPS_NOTE);
  if (problems.size > 0) return finish(notHeld(`${problems.text()}${skipped}${leftOut}`));
  // U-258: nothing compared and nothing wrong is no pass (verify-cross XV-4: nor when every group was left out so).
  if (hidden.source && computed.size === 0) return finish(notCompared(`${skipped}${leftOut}`));
  if (secretGroups.size > 0 && computed.size === 0) return finish(notGivenSecret(`${skipped}${leftOut}`));
  // How many groups agreed is how many rows the target has.
  return finish(held(`${agreed} groups agree${skipped}${leftOut}`));
}

async function checkRule(rule: DataRule, workspace: Workspace, reading: Reading): Promise<Verdict> {
  if (typeof rule !== "object" || rule === null) return undecided("the rule is not valid");
  if (rule.type === "table_shape") return checkShape(rule, workspace, reading);
  if (rule.type === "aggregate_match") return checkAggregate(rule, workspace, reading);
  return undecided("the rule is not valid: unknown type");
}

function safeLabel(rule: DataRule, mask?: VerifierTextMask): string {
  try {
    return describeDataRule(rule, mask);
  } catch {
    return "a data rule that is not valid";
  }
}

export interface DataChecksOptions {
  /** Largest table read, in bytes. Defaults to MAX_DATA_TABLE_BYTES; tests lower it. */
  readonly maxTableBytes?: number;
  /** U-202: bytes read at a time. Defaults to DATA_TABLE_CHUNK_BYTES; tests make it small to split everything. */
  readonly chunkBytes?: number;
  /**
   * U-223 (R-6): the run's unreadable paths, every source united (ResolvedTaskSpec.unreadablePaths).
   * A source under them gives no number read from it in the evidence; the verdict is the same.
   * Absent or empty: none, and the result is as before. A value that is not a list covers everything.
   */
  readonly unreadablePaths?: readonly string[];
  /**
   * U-258 (PM, F-1): the run's group size k (ResolvedTaskSpec.minGroupSize), never below 5. A grouped
   * aggregate over a source under unreadable paths compares only the groups of at least k rows.
   * Absent: DEFAULT_MIN_GROUP_SIZE.
   */
  readonly minGroupSize?: number;
  /** verify-cut-mask (T-6): the run's mask; the names the evidence shows are masked before they are cut. */
  readonly mask?: VerifierTextMask;
}

export async function runDataChecksVerifier(
  config: DataChecksVerifierConfig,
  workspace: Workspace,
  signal: AbortSignal,
  options: DataChecksOptions = {},
): Promise<RawVerifierResult> {
  const reading: Reading = {
    maxBytes: options.maxTableBytes ?? MAX_DATA_TABLE_BYTES,
    chunkBytes: Math.max(1, Math.floor(options.chunkBytes ?? DATA_TABLE_CHUNK_BYTES)),
    unreadable: unreadableSet(options.unreadablePaths),
    minGroupSize: effectiveMinGroupSize(options.minGroupSize, []),
    signal,
    ...(options.mask === undefined ? {} : { mask: options.mask }),
  };
  const rules = Array.isArray(config.rules) ? config.rules : [];
  if (rules.length === 0) {
    return createRawVerifierResult({
      id: config.id,
      kind: "data_checks",
      outcome: "inconclusive",
      evidence: "the verifier has no rules, so nothing was checked",
      checked: ["that the verifier has at least one rule"],
      limits: [],
    });
  }
  const checked: string[] = [];
  const lines: string[] = [];
  let failed = false;
  let open = false;
  let notComparedRules = 0;
  let groupLimitRules = 0;
  for (const rule of rules) {
    const label = safeLabel(rule, reading.mask);
    checked.push(label);
    let verdict: Verdict;
    if (signal.aborted) {
      verdict = undecided("cancelled before this rule was checked");
    } else {
      try {
        verdict = await checkRule(rule, workspace, reading);
      } catch (error) {
        // IR-C2: as the file rules' read cut short by the signal (verify/index.ts).
        if (error instanceof RuleCancelled) verdict = undecided("cancelled while this rule was checked");
        else verdict = undecided(`check failed: ${error instanceof Error ? error.message : String(error)}`);
      }
      // C2R-1/2: cancellation wins for this rule after any returned verdict or thrown error.
      if (signal.aborted) verdict = undecided("cancelled while this rule was checked");
    }
    if (verdict.state === "not_held") failed = true;
    if (verdict.state === "undecided") open = true;
    if (verdict.notCompared === true) notComparedRules += 1;
    if (verdict.groupLimitExceeded === true) groupLimitRules += 1;
    lines.push(`${verdict.state.replace("_", " ")}: ${label} (${verdict.note})`);
  }
  return createRawVerifierResult({
    id: config.id,
    kind: "data_checks",
    outcome: failed ? "fail" : open ? "inconclusive" : "pass",
    evidence: lines.join("\n"),
    checked,
    limits: [
      ...DATA_CHECKS_LIMITS,
      ...(notComparedRules === 0 ? [] : [notComparedLimit(notComparedRules, rules.length)]),
      ...(groupLimitRules === 0 ? [] : [`${groupLimitRules} of ${rules.length} rules exceeded the 10,000-group comparison safety limit`]),
    ],
  });
}
