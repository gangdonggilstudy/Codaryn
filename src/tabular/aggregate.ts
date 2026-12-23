/**
 * Numbers and aggregates for data checks (VF-04, G-D). Pure.
 *
 * - A number is `-?digits[.digits][e|E[+|-]digits]` and finite as a double. Anything else, a sign
 *   `+`, spaces, thousands separators or a decimal comma included, is not a number.
 * - Empty cells are skipped by every op. `count` counts the non-empty cells and needs no number.
 *   `sum`, `min`, `max` and `mean` need every non-empty cell to be a number, and at least one.
 * - Sums use compensated (Neumaier) summation, so long columns of decimals keep their precision.
 * - A sum or mean whose computation leaves a double's range (a partial sum overflows) has no value
 *   to compare: `out_of_range` (review R-13 L-1), never NaN or Infinity.
 */

import type { AggregateOp } from "../contracts/index.js";
import type { Table } from "./table.js";

const NUMBER = /^-?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;

/** The cell's number, or null when it is not a number in the contract's form. */
export function parseNumber(cell: string): number | null {
  if (!NUMBER.test(cell)) return null;
  const value = Number(cell);
  return Number.isFinite(value) ? value : null;
}

/** A cell with its 1-based data row, as an aggregate takes it. */
export interface CellAt {
  readonly cell: string;
  readonly dataRow: number;
}

export type AggregateOutcome =
  | {
      readonly ok: true;
      readonly value: number;
      /** Non-empty cells the value is made of. */
      readonly values: number;
    }
  /** A non-empty cell is not a number: the first such data row. */
  | { readonly ok: false; readonly problem: "not_a_number"; readonly dataRow: number }
  /** `sum`, `min`, `max`, `mean` over no non-empty cell: there is no value to compare. */
  | { readonly ok: false; readonly problem: "no_values" }
  /** `sum` or `mean` whose computation left a double's range: there is no value to compare. */
  | { readonly ok: false; readonly problem: "out_of_range" };

/**
 * note-numbers-mask (D3, D4): true for a cell whose text holds a registered value (the run's mask
 * changes it). A number made from such a cell carries the value's digits past the mask
 * (`000123456789012` becomes 123456789012), so whoever shows the number asks `fromSecret` first.
 */
export type SecretCell = (cell: string) => boolean;

/** query-table-mask: most cell texts `rememberedSecretCell` keeps; past it, it starts over. */
export const MAX_REMEMBERED_CELLS = 4096;

/**
 * query-table-mask (review L4): `secretCell` with answers kept while one table is read. A real run
 * always gives a mask (an API run registers its key), so every number cell of a sum or mean is asked
 * about, once per operation, and the mask costs about as much per character as reading does.
 * - The last text's answer: the operations of a row over one column ask about the same cell in turn.
 * - Each text's answer, for a repeated text (an amount met again), at most `limit` texts. When that
 *   many were asked and fewer were found again than asked, the table's texts are mostly different and
 *   keeping them costs more than it saves: from then on only the last text is kept. Otherwise the
 *   memory starts over. A table of all-different texts asks as often as before.
 */
export function rememberedSecretCell(secretCell: SecretCell, limit = MAX_REMEMBERED_CELLS): SecretCell {
  let known: Map<string, boolean> | null = new Map<string, boolean>();
  let found = 0;
  let lastCell: string | null = null;
  let lastAnswer = false;
  return (cell) => {
    if (cell === lastCell) return lastAnswer;
    let answer = known?.get(cell);
    if (answer !== undefined) {
      found += 1;
    } else {
      answer = secretCell(cell);
      if (known !== null && known.size >= limit) {
        if (found < known.size) known = null;
        else known.clear();
        found = 0;
      }
      known?.set(cell, answer);
    }
    lastCell = cell;
    lastAnswer = answer;
    return answer;
  };
}

/**
 * U-202 (bundle A, A-2): one aggregate taken a cell at a time, so a table read in pieces needs no
 * column in memory. The same arithmetic in the same order as over a whole column: Neumaier's
 * compensated sum, min and max from the first number on, and the first cell that is not a number
 * decides (the cells after it are not looked at).
 */
export class RunningAggregate {
  /** Non-empty cells. */
  private present = 0;
  /** Numbers taken (sum, min, max, mean). */
  private numbers = 0;
  private notNumberAt: number | null = null;
  private sum = 0;
  private compensation = 0;
  private extreme = 0;
  /** note-numbers-mask: the value is made from a cell `secretCell` named (see `fromSecret`). */
  private secret = false;

  /**
   * `nonNumbers`: "refuse" (the default, data_checks and query_table on a table outside
   * unreadablePaths): a non-empty cell that is not a number makes the result `not_a_number` at its
   * data row. U-277 (Codex V-28 M1, V-28b), query_table on a table under unreadablePaths: "skip":
   * such a cell is left out as an empty one is, and nothing tells it was there but `taken()`.
   * note-numbers-mask: `secretCell`, the run's mask as a question (the callers give it remembered,
   * rememberedSecretCell). Absent (no mask given: tests and callers outside a run), no cell is asked
   * about and `fromSecret` stays false; a real run always gives one.
   */
  constructor(
    readonly op: AggregateOp,
    private readonly nonNumbers: "refuse" | "skip" = "refuse",
    private readonly secretCell?: SecretCell,
  ) {}

  /**
   * note-numbers-mask: true when the value is made from a cell holding a registered value: for sum
   * and mean any number taken, for min and max a cell holding the extreme (a tie included); never for
   * count, whose value is no cell's text. The value itself is the same either way.
   */
  fromSecret(): boolean {
    return this.secret;
  }

  /** The extreme moved to `next` (from `cell`), or `cell` holds the same extreme: what it is made from. */
  private extremeFrom(next: number, value: number, cell: string): void {
    if (this.secretCell === undefined) return;
    if (this.numbers === 1 || next !== this.extreme) this.secret = this.secretCell(cell);
    else if (value === next && !this.secret) this.secret = this.secretCell(cell);
  }

  /** U-277: the cells that went into the value: count's non-empty cells, the others' numbers. */
  taken(): number {
    return this.op === "count" ? this.present : this.numbers;
  }

  add(cell: string, dataRow: number): void {
    if (cell.length === 0) return;
    this.present += 1;
    if (this.op === "count" || this.notNumberAt !== null) return;
    const value = parseNumber(cell);
    if (value === null) {
      if (this.nonNumbers === "refuse") this.notNumberAt = dataRow;
      return;
    }
    this.numbers += 1;
    switch (this.op) {
      case "sum":
      case "mean": {
        const total = this.sum + value;
        this.compensation += Math.abs(this.sum) >= Math.abs(value) ? this.sum - total + value : value - total + this.sum;
        this.sum = total;
        if (!this.secret && this.secretCell !== undefined) this.secret = this.secretCell(cell);
        break;
      }
      case "min": {
        const next = this.numbers === 1 ? value : Math.min(this.extreme, value);
        this.extremeFrom(next, value, cell);
        this.extreme = next;
        break;
      }
      case "max": {
        const next = this.numbers === 1 ? value : Math.max(this.extreme, value);
        this.extremeFrom(next, value, cell);
        this.extreme = next;
        break;
      }
    }
  }

  result(): AggregateOutcome {
    if (this.op === "count") return { ok: true, value: this.present, values: this.present };
    if (this.notNumberAt !== null) return { ok: false, problem: "not_a_number", dataRow: this.notNumberAt };
    if (this.numbers === 0) return { ok: false, problem: "no_values" };
    switch (this.op) {
      case "sum":
      case "mean": {
        const sum = this.sum + this.compensation;
        const value = this.op === "sum" ? sum : sum / this.numbers;
        return Number.isFinite(value) ? { ok: true, value, values: this.numbers } : { ok: false, problem: "out_of_range" };
      }
      case "min":
      case "max":
        return { ok: true, value: this.extreme, values: this.numbers };
    }
  }
}

export function aggregate(cells: readonly CellAt[], op: AggregateOp): AggregateOutcome {
  const running = new RunningAggregate(op);
  for (const item of cells) running.add(item.cell, item.dataRow);
  return running.result();
}

/** One column's cells with their data rows. */
export function columnCells(table: Table, column: number): CellAt[] {
  return table.rows.map((row, index) => ({ cell: row[column] ?? "", dataRow: index + 1 }));
}

export interface Group {
  /** The group value, exactly as the cells hold it. */
  readonly key: string;
  /** Data row where the group first appears. */
  readonly firstDataRow: number;
  readonly cells: readonly CellAt[];
}

export interface Grouping {
  /** Groups in order of first appearance. */
  readonly groups: readonly Group[];
  /** Data rows left out because their group cell is empty. */
  readonly withoutKey: number;
}

/** Splits a column's cells by the exact text of another column. Rows with an empty group cell are left out. */
export function groupCells(table: Table, column: number, keyColumn: number): Grouping {
  const groups = new Map<string, { key: string; firstDataRow: number; cells: CellAt[] }>();
  let withoutKey = 0;
  table.rows.forEach((row, index) => {
    const key = row[keyColumn] ?? "";
    const dataRow = index + 1;
    if (key.length === 0) {
      withoutKey += 1;
      return;
    }
    let group = groups.get(key);
    if (group === undefined) {
      group = { key, firstDataRow: dataRow, cells: [] };
      groups.set(key, group);
    }
    group.cells.push({ cell: row[column] ?? "", dataRow });
  });
  return { groups: [...groups.values()], withoutKey };
}

export interface Tolerance {
  readonly absolute: number;
  readonly relative: number;
}

/** |a - b| <= max(absolute, relative * max(|a|, |b|)), as the contract states. */
export function withinTolerance(a: number, b: number, tolerance: Tolerance): boolean {
  const allowed = Math.max(tolerance.absolute, tolerance.relative * Math.max(Math.abs(a), Math.abs(b)));
  return Math.abs(a - b) <= allowed;
}
