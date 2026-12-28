/**
 * note-numbers-mask D3, D4 and the data_checks part of L1 (cut-before-mask sweep; privacy.md: table
 * cells reach the model masked like any other tool result or evidence):
 * - D3: data_checks wrote `recomputed <n>, found <n>` and `recomputed <n> from <k> cells` from
 *   Number(cell). A cell that is a registered value with leading zeros (`000123456789012`) came out as
 *   digits the mask does not know. Now a number made from a cell holding a registered value (for sum
 *   and mean any cell taken, for min and max a cell holding the extreme), or a target cell holding one,
 *   is not written: the evidence says what it says for a source under unreadable paths.
 * - D4: query_table gave the same number in `values`. Now such a value is null (the run's mask given).
 * - L1 (data_checks names): a column name is masked before it becomes a JSON literal, so a registered
 *   value the name splits with a LF or a TAB is still found (the literal holds `\n`, `\t`, which are
 *   not the characters a split value is found across).
 * Without a mask, or with cells free of registered values, everything is as before. Made values only;
 * real workspace in a temporary folder.
 */
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import type { DataRule, Workspace } from "../../../src/contracts/index.js";
import { PRIVACY_TOKEN_PATTERN_SOURCE } from "../../../src/contracts/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { queryTable } from "../../../src/tabular/index.js";
import { queryTableTool } from "../../../src/tools/query-table.js";
import { createVerifierRunner } from "../../../src/verify/index.js";
import type { CommandRunner } from "../../../src/verify/index.js";
import { createWorkspace } from "../../../src/workspace/index.js";

/** A made account number with leading zeros, registered; Number() makes DIGITS of it. */
const DIGITS = ["1234", "5678", "9012"].join("");
const ACCOUNT = `000${DIGITS}`;
/** A registered value a column name splits with a LF or a TAB (the split form the mask finds in raw text). */
const NAME_VALUE = "fake-column-value-0042-long";
const TOKEN = new RegExp(PRIVACY_TOKEN_PATTERN_SOURCE);
const csv = (path: string) => ({ path, format: "csv" as const });

async function withWorkspace<T>(files: Record<string, string>, body: (workspace: Workspace) => Promise<T>): Promise<T> {
  const base = await mkdtemp(join(tmpdir(), "numbers-mask-"));
  const root = join(base, "ws");
  await mkdir(root, { recursive: true });
  try {
    for (const [name, content] of Object.entries(files)) await writeFile(join(root, name), content, "utf8");
    return await body(await createWorkspace({ root }));
  } finally {
    await rm(base, { recursive: true, force: true });
  }
}

const noCommands: CommandRunner = {
  async run() {
    throw new Error("no command in these tests");
  },
};

function gatewayMask(secrets: readonly string[]): (text: string) => string | null {
  const privacy = createPrivacyGateway({ secrets: [...secrets] });
  return (text) => {
    const masked = privacy.mask(text);
    return masked.ok ? masked.text : null;
  };
}

const MASK = gatewayMask([ACCOUNT, NAME_VALUE]);

async function evidenceOf(files: Record<string, string>, rules: DataRule[], mask: ((text: string) => string | null) | undefined = MASK) {
  return withWorkspace(files, async (workspace) => {
    const runner = createVerifierRunner({ workspace, commandRunner: noCommands, ...(mask === undefined ? {} : { mask }) });
    const result = await runner.run({ id: "data", kind: "data_checks", rules }, new AbortController().signal);
    return { outcome: result.outcome, evidence: result.evidence, shown: JSON.stringify([result.checked, result.evidence, result.limits]) };
  });
}

const match = (op: "sum" | "min" | "max" | "mean" | "count", extra: Partial<Extract<DataRule, { type: "aggregate_match" }>> = {}): DataRule => ({
  type: "aggregate_match",
  source: csv("a.csv"),
  column: "acct",
  op,
  target: csv("t.csv"),
  targetColumn: "acct",
  ...extra,
});

describe("data_checks: no number made from a cell holding a registered value", () => {
  test("max of a registered cell, the target disagrees: not compared (verify-cross XV-4), no digits", async () => {
    const run = await evidenceOf({ "a.csv": `id,acct\n1,${ACCOUNT}\n`, "t.csv": "acct\n0\n" }, [match("max")]);
    assert.equal(run.outcome, "inconclusive", run.evidence);
    assert.equal(run.shown.includes(DIGITS), false, run.evidence);
    assert.ok(run.evidence.includes("not compared: query_table does not give a value made from a cell that holds a registered value"), run.evidence);
  });

  test("max of a registered cell, the target agrees: not compared either (verify-cross XV-4), no digits", async () => {
    const run = await evidenceOf({ "a.csv": `id,acct\n1,${ACCOUNT}\n`, "t.csv": `acct\n${DIGITS}\n` }, [match("max")]);
    assert.equal(run.outcome, "inconclusive", run.evidence);
    assert.equal(run.shown.includes(DIGITS), false, run.evidence);
    assert.ok(run.evidence.includes("not compared: query_table does not give a value made from a cell that holds a registered value"), run.evidence);
  });

  test("a target cell holding a registered value: its number is not written", async () => {
    const run = await evidenceOf({ "a.csv": "id,acct\n1,7\n", "t.csv": `acct\n${ACCOUNT}\n` }, [match("max")]);
    assert.equal(run.outcome, "fail", run.evidence);
    assert.equal(run.shown.includes(DIGITS), false, run.evidence);
    assert.ok(run.evidence.includes("does not match"), run.evidence);
  });

  test("a sum with a registered cell and a zero: no digits", async () => {
    const run = await evidenceOf({ "a.csv": `id,acct\n1,${ACCOUNT}\n2,0\n`, "t.csv": "acct\n0\n" }, [match("sum")]);
    assert.equal(run.shown.includes(DIGITS), false, run.evidence);
  });

  test("grouped: the group made from the registered cell is left out (verify-cross XV-4); the other keeps its numbers", async () => {
    const files = { "a.csv": `id,acct\n1,${ACCOUNT}\n2,5\n`, "t.csv": "id,acct\n1,0\n2,6\n" };
    const run = await evidenceOf(files, [match("max", { groupBy: "id", targetKeyColumn: "id" })]);
    assert.equal(run.shown.includes(DIGITS), false, run.evidence);
    assert.ok(run.evidence.includes("the source's groups whose value is made from a cell that holds a registered value are not compared"), run.evidence);
    assert.ok(run.evidence.includes("target data row 2 (group first seen at source data row 2): recomputed 5, found 6"), run.evidence);
  });

  test("min whose extreme is a plain cell keeps its numbers", async () => {
    const run = await evidenceOf({ "a.csv": `id,acct\n1,${ACCOUNT}\n2,5\n`, "t.csv": "acct\n4\n" }, [match("min")]);
    assert.ok(run.evidence.includes("target data row 1: recomputed 5, found 4"), run.evidence);
  });

  test("cells without registered values: the numbers as before, with or without the mask", async () => {
    const files = { "a.csv": "id,acct\n1,4\n", "t.csv": "acct\n5\n" };
    const masked = await evidenceOf(files, [match("max")]);
    const plain = await evidenceOf(files, [match("max")], undefined);
    assert.ok(masked.evidence.includes("target data row 1: recomputed 4, found 5"), masked.evidence);
    assert.equal(masked.evidence, plain.evidence);
  });
});

describe("data_checks: a registered value the JSON literal's escapes write is masked before the cut", () => {
  // note-remask: a name with `\`, `"` or a LF becomes `\\`, `\"` or `\n` in its literal, which can be a
  // registered value the raw name did not hold. The engine masks the evidence again (run-verify.ts),
  // but not a value the 76-unit cut has already cut: so the literal is masked again before the cut.
  const ESCAPES = [
    ["a backslash", ["fake", "note-value-0042-long"].join("\\\\"), "\\"],
    ["a quote", ["fake", "note-value-0042-quote"].join('\\"'), '"'],
    ["a LF", ["fake", "note-value-0042-lines"].join("\\n"), "\n"],
  ] as const;
  const escMask = gatewayMask(ESCAPES.map(([, value]) => value));
  for (const [label, value, raw] of ESCAPES) {
    test(`${label}: no piece of the value, after the engine's mask too`, async () => {
      const name = `${"c".repeat(60)}${value.replace(raw === "\n" ? "\\n" : raw === '"' ? '\\"' : "\\\\", raw)}`;
      const run = await withWorkspace({ "t.csv": "id,acct\n1,2\n" }, async (workspace) => {
        const runner = createVerifierRunner({ workspace, commandRunner: noCommands, mask: escMask });
        return runner.run({ id: "data", kind: "data_checks", rules: [{ type: "table_shape", table: csv("t.csv"), columns: ["id", name] }] }, new AbortController().signal);
      });
      const texts = [run.evidence, ...run.checked, ...run.limits].map((text) => escMask(text) ?? "(not masked)");
      const found = texts.reduce((sum, text) => sum + [...Array(value.length - 7).keys()].filter((i) => text.includes(value.slice(i, i + 8))).length, 0);
      assert.equal(found, 0, JSON.stringify(texts));
    });
  }
});

describe("data_checks: a column name is masked before it becomes a JSON literal", () => {
  for (const [label, separator] of [["LF", "\n"], ["TAB", "\t"]] as const) {
    test(`a registered value split by a ${label} in a rule's column name: a token, no piece`, async () => {
      const name = `${NAME_VALUE.slice(0, 13)}${separator}${NAME_VALUE.slice(13)}`;
      const run = await evidenceOf({ "t.csv": "id,acct\n1,2\n" }, [{ type: "table_shape", table: csv("t.csv"), columns: ["id", name] }]);
      assert.deepEqual([run.shown.includes(NAME_VALUE.slice(0, 13)), run.shown.includes(NAME_VALUE.slice(13))], [false, false], run.shown);
      assert.match(run.evidence, TOKEN, run.evidence);
    });
  }

  test("a header name split the same way (file content): a token, no piece", async () => {
    const name = `${NAME_VALUE.slice(0, 13)}\t${NAME_VALUE.slice(13)}`;
    const run = await evidenceOf({ "t.csv": `id,"${name}"\n1,2\n` }, [{ type: "table_shape", table: csv("t.csv"), columns: ["id", "other"] }]);
    assert.deepEqual([run.shown.includes(NAME_VALUE.slice(0, 13)), run.shown.includes(NAME_VALUE.slice(13))], [false, false], run.shown);
    assert.match(run.evidence, TOKEN, run.evidence);
  });
});

/** The rows of a table as one chunk. */
const chunks = (text: string): Uint8Array[] => [new TextEncoder().encode(text)];
const SECRET_CELL = (cell: string): boolean => MASK(cell) !== cell;

describe("query_table: a value made from a cell holding a registered value is null", () => {
  test("queryTable with secretCell: the registered group's max and sum are null, the other group's kept", async () => {
    const query = { groupBy: ["id"], operations: [{ op: "max" as const, column: "acct" }, { op: "sum" as const, column: "acct" }, { op: "count" as const, column: "acct" }], secretCell: SECRET_CELL };
    const outcome = await queryTable(chunks(`id,acct\n1,${ACCOUNT}\n1,0\n2,5\n2,6\n`), "csv", query);
    assert.ok(outcome.ok, JSON.stringify(outcome));
    assert.deepEqual(outcome.groups.map((group) => group.values), [[null, null, 2], [6, 11, 2]]);
  });

  test("queryTable: max tied between a plain cell and a registered one is null; min of the plain extreme kept", async () => {
    const query = { groupBy: [], operations: [{ op: "max" as const, column: "acct" }, { op: "min" as const, column: "acct" }], secretCell: SECRET_CELL };
    const outcome = await queryTable(chunks(`acct\n${DIGITS}\n${ACCOUNT}\n5\n`), "csv", query);
    assert.ok(outcome.ok, JSON.stringify(outcome));
    assert.deepEqual(outcome.groups.map((group) => group.values), [[null, 5]]);
  });

  test("queryTable without secretCell: as before", async () => {
    const outcome = await queryTable(chunks(`id,acct\n1,${ACCOUNT}\n`), "csv", { groupBy: ["id"], operations: [{ op: "max", column: "acct" }] });
    assert.ok(outcome.ok, JSON.stringify(outcome));
    assert.deepEqual(outcome.groups.map((group) => group.values), [[Number(DIGITS)]]);
  });

  test("the tool with the run's mask: null in the payload, no digits", async () => {
    const payload = await withWorkspace({ "a.csv": `id,acct\n1,${ACCOUNT}\n2,5\n` }, async (workspace) => {
      const deps = { workspace, minGroupSize: 5, mask: MASK };
      const result = await queryTableTool(deps, { path: "a.csv", groupBy: ["id"], operations: [{ op: "max", column: "acct" }] }, new AbortController().signal);
      assert.ok(result.ok, JSON.stringify(result));
      return JSON.stringify(result.payload);
    });
    assert.equal(payload.includes(DIGITS), false, payload);
    assert.ok(payload.includes('"values":[null]') && payload.includes('"values":[5]'), payload);
  });

  test("the tool without a mask: as before", async () => {
    const payload = await withWorkspace({ "a.csv": "id,acct\n1,4\n2,5\n" }, async (workspace) => {
      const result = await queryTableTool({ workspace, minGroupSize: 5 }, { path: "a.csv", groupBy: ["id"], operations: [{ op: "max", column: "acct" }] }, new AbortController().signal);
      assert.ok(result.ok, JSON.stringify(result));
      return JSON.stringify(result.payload);
    });
    assert.ok(payload.includes('"values":[4]') && payload.includes('"values":[5]'), payload);
  });
});
