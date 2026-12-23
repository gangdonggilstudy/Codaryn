/**
 * P1 bundle A (DR-69, DR-70; proposal docs/reviews/2026-11-13-p1-bundle-proposal.md 3.1 to 3.3,
 * Q-1 to Q-9, R-1 to R-8, P-1 to P-4): the contract of `query_table`, of the group size k and of the
 * private data task type, before anything carries them out (U-197, unit A-1).
 *
 * `query_table` is a read-only task type tool: Codaryn reads a workspace table (CSV, TSV, JSON
 * Lines) locally, aggregates it and gives the model the aggregates only. DR-70 (the user's
 * decision): from a table under unreadablePaths (PolicyConfig, task.ts) the model may get nothing
 * but the column names, the key values of groups that at least k rows share, those groups' row
 * counts and their aggregates. No row is sent. Groups of fewer than k rows are merged into one count
 * of such groups (`suppressedGroups`): their keys, row counts and aggregates are not given, nor is how
 * many rows they hold, although it can be had by subtracting the groups shown from a total (review
 * R-102 L-2; Q-8 below).
 *
 * What this protects and what not (Q-8): the guarantee is that no row is sent. k lowers the chance
 * that a small group shows by mistake; it does not stop someone who subtracts one answer from
 * another (that needs added noise, outside P1).
 *
 * U-208 (A-5): a task type tool (WORKFLOW_TOOL_NAMES); the tool runner reads the table in pieces
 * (src/tabular, U-202) and applies k, the operations of unreadable tables and the pages here.
 * U-210 (A-6): the parsers take `unreadablePaths` and `minGroupSize`, `analyze-private` is built
 * in, and the CLI fills the run's list and k and gives them, from one place (runGuards, review R-108
 * H-1), to the gate of every run (a carried-out plan's too) and of a plan of moves' apply, the tool
 * runner, the verifier runner (U-223) and the integrity checks. Not yet: the app's assembly (p5a).
 *
 * Codex V-19 (DR-70, PM): "held by at least k rows together" binds the cells that went into each
 * number too, not only the rows of its group. On a table under unreadablePaths (k at least 5; a
 * table's k 1 hides nothing):
 * - a group's value (QueryGroup.values) is given only when at least k cells went into it: for sum and
 *   mean the numbers of the group's column (U-277: a cell that is not a number is left out, below),
 *   for count the cells it counts, which is the value itself. Otherwise the value is null and its
 *   operation's index is in QueryGroup.fewCells. A group of k rows whose column holds one number
 *   gives neither that number as its sum or mean nor a count of 1.
 * - The same holds for the one group without groupBy, and would hold for any row merging hidden
 *   groups (there is none: they are merged into suppressedGroups, a number of groups only).
 * - describe: a column's nonEmpty or numeric below k is null, as when the table's rows are hidden.
 *
 * Codex V-28 M1 and V-28b (U-277, PM): no refusal turns on whether a cell of a sum's or mean's column
 * is a number, nor on where such cells lie. That is all (Codex V-28c, U-283): the table's other
 * refusals still turn on the table, each by its own rule: too_large on the file's size; not_text and
 * not_table on the file's form (describe meets the same); unknown_column and duplicate_column on its
 * header; too_many_groups on how many keys the groupBy columns hold (Q-5, MAX_QUERY_COUNTED_GROUPS);
 * after_not_found, for a well-formed cursor, on how many groups are shown.
 * On a table under unreadablePaths:
 * - No query is not_number. A cell that is not a number in a sum's or mean's column is always read as
 *   an empty one: left out of the value, as describe's `numeric` leaves it out. A count counts it, as
 *   a count counts any non-empty cell on every table (describe's `nonEmpty`).
 * - A sum or mean of fewer than k numbers is null with its index in fewCells (V-19, above). A column
 *   of text summed gives null as an empty column does; describe's `numeric` tells why.
 * - Before (V-28 M1) the first row whose cell was not a number chose the error's operation, and any
 *   one such cell made it. A refusal at k such cells in the groups shown (V-28b) told, beside
 *   describe's counts of the whole table, whether a hidden row's cell was a number.
 * - Known, as differences of answers that k does not stop (Q-8 above; docs/privacy.md, section 15):
 *   - A shown group's sum and mean, when given, tell how many numbers went into them (sum over mean,
 *     unless the mean is 0); beside the group's count, how many of its non-empty cells are not
 *     numbers.
 *   - A sum or mean left null in fewCells tells that 0 to k - 1 numbers went into it; beside the
 *     group's count c, that at least c - k + 1 of its non-empty cells are not numbers.
 *   - describe's `nonEmpty` and `numeric`, and a query without groupBy, count the whole table: the
 *     hidden groups and the rows without a key too. Less what the two points above tell of the shown
 *     groups, they tell how many non-empty cells and numbers the other rows hold, exactly or within
 *     a range. When the other rows are one row (describe's rows less the shown groups' rows), that
 *     tells whether its cell is empty, a number or neither, as the whole table's sum less the shown
 *     groups' sums tells its number (Q-8).
 *   - Each of these needs a count or a sum given to the model; none needs a refusal, so no answer's
 *     being given or refused tells a cell's type.
 * - A table outside unreadablePaths is as before: the first data row whose cell is not a number is
 *   not_number at that row (U-202).
 *
 * The reading's rules (U-202, accepted by the PM for U-208):
 * - A row whose cell in any groupBy column is empty is left out of the groups and counted apart; that
 *   count is not given to the model. Only rows in a group are aggregated, so a cell of a row left out
 *   is never checked as a number.
 * - An operation with no value (sum, min, max or mean over no number, or a sum or mean beyond a
 *   double's range) is null. count is always a number. So is a value made from a cell holding a
 *   registered value (for sum and mean any such cell taken, for min and max a cell holding the
 *   extreme): its digits would pass the mask (note-numbers-mask, query-table-mask: the tool runner
 *   gives the tool the run's mask).
 * - Without groupBy the whole table is one group with no keys, even with no data row (then it holds
 *   0 rows and, under unreadablePaths, is hidden as any group of fewer than k rows).
 * - `duplicate_column` only for a column the query names (groupBy or an operation's column) that the
 *   header holds twice, or a groupBy name given twice; other doubled header names do not matter.
 * - Which problem wins: the table first (`not_text`, then `not_table`), then the columns (groupBy in
 *   order, then the operations' columns in order), then the first data row whose cell is not a
 *   number for a numeric operation (the lowest operation on a tie), then too many groups. U-277: on a
 *   table under unreadablePaths there is no not_number (above).
 */

import { AGGREGATE_OPS } from "./verify.js";
import type { AggregateOp, TableFormat, VerifierConfig } from "./verify.js";
import type { PolicyConfig } from "./task.js";
import type { ToolDefinition, ToolDescriptor } from "./tool.js";

/** Q-4: the group size k when the user's settings set none. */
export const DEFAULT_MIN_GROUP_SIZE = 5;
/**
 * Q-4, DR-70: the values `PolicyConfig.minGroupSize` may take, in any source: whole numbers from 5
 * to 1000. Review V-12 M-1: the user's decision DR-70 ("5 rows or more") comes before the
 * proposal's Q-4 (settings 2 to 1000), so no source, the config file included, lowers k below 5;
 * each can only raise it (effectiveMinGroupSize).
 */
export const MIN_GROUP_SIZE_LIMITS = { min: 5, max: 1000 } as const;

/**
 * Q-4, DR-70: the run's k (ResolvedTaskSpec.minGroupSize): DEFAULT_MIN_GROUP_SIZE raised by every
 * source that states a larger value, the config file's as well as a profile's, a definition's or a
 * task file's, never lowered: never below MIN_GROUP_SIZE_LIMITS.min, whatever a source holds. Values
 * are assumed checked against MIN_GROUP_SIZE_LIMITS by the parsers. Pure.
 */
export function effectiveMinGroupSize(configured: number | undefined, raises: readonly (number | undefined)[]): number {
  const given = [configured, ...raises].filter((value): value is number => value !== undefined);
  return Math.max(DEFAULT_MIN_GROUP_SIZE, MIN_GROUP_SIZE_LIMITS.min, ...given);
}

/** Q-4: a table outside unreadablePaths has no hidden groups (k is 1); one under them has the run's k. */
export function minGroupSizeFor(unreadable: boolean, runMinGroupSize: number): number {
  return unreadable ? runMinGroupSize : 1;
}

/** Q-2: the operations on a table outside unreadablePaths: all of data_checks' (AGGREGATE_OPS). */
export const QUERY_TABLE_OPS = AGGREGATE_OPS;
/**
 * Q-2: the operations on a table under unreadablePaths: no min or max, which are always one
 * person's own value however large the group is.
 */
export const UNREADABLE_TABLE_OPS = ["count", "sum", "mean"] as const satisfies readonly AggregateOp[];

/** Q-3: most columns one query groups by (0 to 2); no filter in P1 (it is the easiest way to single someone out). */
export const MAX_QUERY_GROUP_COLUMNS = 2;
/** Q-5: most operations in one query. */
export const MAX_QUERY_OPERATIONS = 8;
/** Q-5: most groups one call returns; more continue with `after`. */
export const MAX_QUERY_RESULT_GROUPS = 200;
/** Q-5: most groups one query may count; more is `too_many_groups` (a near-unique column groups so). */
export const MAX_QUERY_COUNTED_GROUPS = 10_000;
/** Q-5: largest table `query_table` reads (64 MiB, read in pieces). More is `too_large`. */
export const MAX_QUERY_TABLE_BYTES = 64 * 1024 * 1024;

/**
 * One aggregate: data_checks' operations (src/tabular), empty cells skipped. `count` counts the
 * column's non-empty cells and needs no number; the others need every non-empty cell of the column to
 * be a number (else `invalid_table`, `not_number`). U-277: on a table under unreadablePaths a cell
 * that is not a number is left out as an empty cell is, and there is no not_number (above).
 */
export interface QueryOperation {
  readonly op: AggregateOp;
  readonly column: string;
}

/**
 * Arguments of `query_table`. Either `describe: true` (the table's shape, Q-6) or 1 to
 * MAX_QUERY_OPERATIONS operations over the groups of 0 to MAX_QUERY_GROUP_COLUMNS columns.
 */
export interface QueryTableArgs {
  /** A table file relative to the workspace root. */
  readonly path: string;
  /** Absent: from the extension (`.csv`, `.tsv`, `.jsonl`); another extension needs it. */
  readonly format?: TableFormat;
  /** Q-6: the table's shape instead of a query; then no other field but `path` and `format`. */
  readonly describe?: true;
  /** Column names to group by; absent or empty: the whole table as one group. Each name once. */
  readonly groupBy?: readonly string[];
  readonly operations?: readonly QueryOperation[];
  /** The `next` of the previous call of the same query (QUERY_CURSOR_PATTERN_SOURCE): the groups from it. */
  readonly after?: string;
}

/**
 * Review V-12 M-2 (R-102 L-1): the only form of `next` and `after`: `g` and the ordinal, from 0, of
 * the next group to give among the query's shown groups (those of at least k rows, in their order).
 * It carries no key, no column value and nothing else read from a row, and counts no hidden group, so
 * it says nothing about the table but how many groups were shown before it.
 */
export const QUERY_CURSOR_PATTERN_SOURCE = "^g(0|[1-9][0-9]{0,8})$";

/** V-12 M-2: the cursor of the shown group at `index` (a whole number from 0). Pure. */
export function queryCursorOf(index: number): string {
  return `g${index}`;
}

/** V-12 M-2: the ordinal a cursor names, or null when it is not one (then `after_not_found`). Pure. */
export function queryCursorIndex(cursor: string): number | null {
  return new RegExp(QUERY_CURSOR_PATTERN_SOURCE).test(cursor) ? Number(cursor.slice(1)) : null;
}

/**
 * Q-6: one column as `describe` gives it: its name, its non-empty cells and those read as numbers.
 * The counts are null when the table's rows are hidden (a table under unreadablePaths with fewer
 * than k data rows), and (V-19) each count below k is null on such a table.
 */
export interface QueryColumnShape {
  readonly name: string;
  readonly nonEmpty: number | null;
  readonly numeric: number | null;
}

/** A group in the result: its key values (one per groupBy column), its rows and one value per operation. */
export interface QueryGroup {
  readonly keys: readonly string[];
  readonly rows: number;
  /**
   * In the order of `operations`; null where the operation has no value (a mean of no number), where
   * fewer than k cells went into it (`fewCells`), or where it is made from a cell holding a registered
   * value (no `fewCells` then). Not rounded (Q-9).
   */
  readonly values: readonly (number | null)[];
  /**
   * V-19: the indexes (in `operations`) of the values left null because fewer than k cells went into
   * them, on a table under unreadablePaths (shownValues). Absent when there is none.
   */
  readonly fewCells?: readonly number[];
}

/**
 * What `query_table` returns, raw local text like every tool payload: the engine masks it before it
 * is recorded or sent, so column names and keys holding a registered value reach the model masked.
 * The only free text in it is column names and the keys of the groups shown (contract test); `next`
 * is a cursor (QUERY_CURSOR_PATTERN_SOURCE), never a key or a value from a row (V-12 M-2).
 * - describe: the columns (header order), the data rows (null when hidden, as the counts are) and
 *   the k that applied.
 * - groups: the query as asked, the groups of at least `minGroupSize` rows (code unit order of their
 *   keys, at most MAX_QUERY_RESULT_GROUPS), how many groups were merged away for fewer rows (over
 *   the whole query, on every page), `next` to continue (null at the end), and the k that applied.
 */
export type QueryTablePayload =
  | {
      readonly kind: "describe";
      readonly columns: readonly QueryColumnShape[];
      readonly rows: number | null;
      readonly minGroupSize: number;
    }
  | {
      readonly kind: "groups";
      readonly groupBy: readonly string[];
      readonly operations: readonly QueryOperation[];
      readonly groups: readonly QueryGroup[];
      readonly suppressedGroups: number;
      readonly next: string | null;
      readonly minGroupSize: number;
    };

/**
 * Why `query_table` refuses a table (tool error `invalid_table`; the message names the code and a
 * row or line number, never a cell's text and never a parser's own message, which can hold one; U-261:
 * then the problem's hint, QUERY_TABLE_PROBLEM_HINTS. On a table under unreadablePaths no row and no
 * line number: not_table names its parse problem's code only, and there is no not_number (U-277),
 * DR-70):
 * - not_text: the file is not UTF-8 text (U-208, U-202's reading tells it before a parse problem)
 * - not_table: the file does not parse as its format (quotes, field counts, a JSON line)
 * - unknown_column: a groupBy or operation column the header does not have
 * - duplicate_column: the header names a column twice, or groupBy names one twice
 * - not_number: a numeric operation met a non-empty cell that is not a number (U-277: never on a
 *   table under unreadablePaths)
 * - op_not_allowed: min or max on a table under unreadablePaths (UNREADABLE_TABLE_OPS)
 * - after_not_found: `after` is not a cursor (QUERY_CURSOR_PATTERN_SOURCE), or names no shown group of
 *   this query
 */
export const QUERY_TABLE_PROBLEMS = ["not_text", "not_table", "unknown_column", "duplicate_column", "not_number", "op_not_allowed", "after_not_found"] as const;
export type QueryTableProblem = (typeof QUERY_TABLE_PROBLEMS)[number];

/**
 * U-261 (nd-docs' F-3; texts drafted by nb-i18n, U-260): what to do about each problem, the hint
 * query_table puts after its `invalid_table` message (`table rejected: <problem>[ at <place>]. <hint>`).
 * One code has seven causes, so the code's one hint (TOOL_FAILURE_HINTS) fitted only some: asking a
 * table under unreadablePaths for max was told to look at the columns. Model-bound fixed texts
 * (FIXED_MODEL_TEXTS): nothing read from the table or the call in them.
 * Under unreadablePaths a message also leaves out the data row and the line it names elsewhere, so
 * nothing of a single row reaches the model (DR-70); the operation's index stays. U-277 (Codex V-28
 * M1, V-28b): nor does whether a cell is a number decide that such a table's query is refused: it has
 * no not_number, so the not_number hint goes to a table outside unreadablePaths only. The other
 * problems keep their own rules (above, U-283).
 */
export const QUERY_TABLE_PROBLEM_HINTS: { readonly [P in QueryTableProblem]: string } = {
  not_text: "The file is not UTF-8 text, so it cannot be read as a table.",
  not_table: "The file cannot be read as a table of its format at the place named; set format if the name's extension is wrong.",
  unknown_column: "Call query_table with describe set to true to see the table's columns, then query only those.",
  duplicate_column: "Call query_table with describe set to true to see the table's columns, then query only those.",
  not_number: "Sum, mean, min and max need a column of numbers; describe shows how many cells of each column read as numbers.",
  op_not_allowed: "A table under unreadablePaths takes only count, sum and mean; ask for those.",
  after_not_found: "That after value did not come from this table's results; query again without after.",
};

/**
 * DR-70, Q-4: the one rule for what of the computed groups may be given: the groups of at least
 * `minGroupSize` rows, in their order; the others merged into their number only. Pure.
 */
export function shownGroups(groups: readonly QueryGroup[], minGroupSize: number): { readonly groups: readonly QueryGroup[]; readonly suppressedGroups: number } {
  const shown = groups.filter((group) => group.rows >= minGroupSize);
  return { groups: shown, suppressedGroups: groups.length - shown.length };
}

/**
 * V-19 (DR-70): a group's values as they may be given: with k above 1 (a table under
 * unreadablePaths), each value into which fewer than `minGroupSize` cells went (`cells`, one count per
 * value: a count's non-empty cells, a sum's or mean's numbers, U-277) is null and its index listed in
 * `fewCells`. With k 1 the values as they are. Pure.
 */
export function shownValues(
  values: readonly (number | null)[],
  cells: readonly number[],
  minGroupSize: number,
): { readonly values: readonly (number | null)[]; readonly fewCells: readonly number[] } {
  if (minGroupSize <= 1) return { values, fewCells: [] };
  const fewCells = values.flatMap((_, index) => ((cells[index] ?? 0) < minGroupSize ? [index] : []));
  return { values: values.map((value, index) => (fewCells.includes(index) ? null : value)), fewCells };
}

/**
 * Q-6: a table's shape as `describe` may give it: rows and counts hidden when fewer than `minGroupSize`
 * rows; V-19: with k above 1, each count below k hidden too. Pure.
 */
export function shownShape(
  columns: readonly QueryColumnShape[],
  rows: number,
  minGroupSize: number,
): { readonly columns: readonly QueryColumnShape[]; readonly rows: number | null } {
  if (rows < minGroupSize) return { columns: columns.map((column) => ({ name: column.name, nonEmpty: null, numeric: null })), rows: null };
  if (minGroupSize <= 1) return { columns, rows };
  const count = (value: number | null): number | null => (value === null || value < minGroupSize ? null : value);
  return { columns: columns.map((column) => ({ name: column.name, nonEmpty: count(column.nonEmpty), numeric: count(column.numeric) })), rows };
}

/**
 * R-3: the tool's descriptor. Its path is read with the access `aggregate`, which only this tool
 * uses: the gate allows it under unreadablePaths where it refuses `read` (A-3), by the access and
 * never by the tool's name. U-208: a task type tool (WORKFLOW_TOOLS.query_table).
 */
export const QUERY_TABLE_TOOL_NAME = "query_table";
export const QUERY_TABLE_DESCRIPTOR: ToolDescriptor & { readonly name: typeof QUERY_TABLE_TOOL_NAME } = {
  name: QUERY_TABLE_TOOL_NAME,
  displayClass: "read",
  requires: {
    paths: [{ field: "path", access: "aggregate" }],
    command: false,
    network: false,
    destructive: false,
  },
  restoreFields: ["path"],
  documentFields: [],
};

/** What a provider tells the model about `query_table`. Fixed text. */
export const QUERY_TABLE_DEFINITION: ToolDefinition = {
  description:
    "Aggregate a table file (CSV, TSV or JSON Lines) in the workspace without reading its rows. " +
    "Set describe to true to get its column names and counts. Otherwise give operations (sum, count, " +
    "min, max or mean of a column) and up to two groupBy columns. Groups with too few rows are not " +
    "shown; only their number is given. Tables you may not read allow count, sum and mean only. " +
    "When next is not null, call again with after set to it to continue.",
  inputSchema: {
    type: "object",
    properties: {
      path: { type: "string", minLength: 1, description: "Table file relative to the workspace root." },
      format: { type: "string", enum: ["csv", "tsv", "jsonl"] },
      describe: { type: "boolean" },
      groupBy: { type: "array", maxItems: MAX_QUERY_GROUP_COLUMNS, items: { type: "string", minLength: 1 } },
      operations: {
        type: "array",
        minItems: 1,
        maxItems: MAX_QUERY_OPERATIONS,
        items: {
          type: "object",
          properties: {
            op: { type: "string", enum: [...AGGREGATE_OPS] },
            column: { type: "string", minLength: 1 },
          },
          required: ["op", "column"],
          additionalProperties: false,
        },
      },
      after: { type: "string", minLength: 1 },
    },
    required: ["path"],
    additionalProperties: false,
  },
};

/**
 * P-1: the built-in task type for tables with personal data (`analyze-private`): read_file,
 * search_files, query_table and write_file, no command (allowCommands false), `human_review`, and
 * resolved only when the effective policy's unreadablePaths is not empty. U-210 (A-6): a built-in id
 * (BUILTIN_WORKFLOW_IDS), its definition in src/workflows.
 */
export const ANALYZE_PRIVATE_WORKFLOW_ID = "analyze-private";

/**
 * R-5, P-1: why a task type cannot be resolved with unreadable paths. U-210 (A-6): WORKFLOW_PROBLEMS
 * entries too, with the CLI's texts:
 * - unreadable_with_commands: unreadablePaths with any command rule or `command` verifier (a command
 *   can read anything; its output and a command verifier's go to the model)
 * - unreadable_paths_required: `analyze-private` with an empty effective unreadablePaths
 */
export const PRIVATE_DATA_WORKFLOW_PROBLEMS = ["unreadable_with_commands", "unreadable_paths_required"] as const;
export type PrivateDataWorkflowProblem = (typeof PRIVATE_DATA_WORKFLOW_PROBLEMS)[number];

/**
 * U-203 (A-3, R-2): the union of the sources' unreadable paths (config file, profile, definition,
 * task file), in that order, each entry once: ResolvedTaskSpec.unreadablePaths, which the CLI and
 * the app set with it (A-6; R-102 M-1), the config file's own entries also in a task file's run and
 * under a profile. Pure.
 */
export function unreadablePathsOf(sources: readonly (readonly string[] | undefined)[]): readonly string[] {
  return [...new Set(sources.flatMap((source) => source ?? []))];
}

/**
 * U-203 (A-3, R-3): what the integrity checks watch: the policy's protected paths and the run's
 * unreadable paths (ResolvedTaskSpec.unreadablePaths, review R-102 M-1), each once
 * (IntegrityCheckerOptions.protectedPaths). Pure; the CLI and the app call it (A-6).
 */
export function integrityPathsOf(protectedPaths: readonly string[] | undefined, unreadablePaths: readonly string[] | undefined): readonly string[] {
  return unreadablePathsOf([protectedPaths, unreadablePaths]);
}

/**
 * U-203 (A-3, R-5): the resolution's refusal of unreadable paths beside commands: a command rule
 * (field `policy.commands`) or a `command` verifier (field `verifiers[i]`, the first) while the run
 * has any unreadable path (ResolvedTaskSpec.unreadablePaths, every source united, review R-102 M-1).
 * Null otherwise. Pure; the CLI resolves with it (U-210, A-6). The gate also denies every command
 * meanwhile.
 */
export function privateDataProblem(
  unreadablePaths: readonly string[] | undefined,
  policy: Pick<PolicyConfig, "commands">,
  verifiers: readonly VerifierConfig[],
): { readonly problem: PrivateDataWorkflowProblem; readonly field: string } | null {
  if ((unreadablePaths ?? []).length === 0) return null;
  if (policy.commands.length > 0) return { problem: "unreadable_with_commands", field: "policy.commands" };
  const index = verifiers.findIndex((verifier) => verifier.kind === "command");
  return index === -1 ? null : { problem: "unreadable_with_commands", field: `verifiers[${index}]` };
}
