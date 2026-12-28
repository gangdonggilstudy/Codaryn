/**
 * verify-cross (cross-model review xmodel-verify-review-codex06-05, XV-1 to XV-4) on the verifiers' evidence.
 * - XV-1: data_checks marked the names a registered value crosses only up to the first change that starts
 *   in a name. A longer value from the same place (its first part registered too) reached one more name,
 *   which stayed shown with the value's tail. Now every crossing from a name counts, to the farthest.
 * - XV-2: the crossing was judged on the first 20 names only, so a value across the 20th and the 21st left
 *   the 20th shown with its piece. Now the names past the 20th are looked at too (a closed fallback past
 *   the look-ahead).
 * - XV-3: a Markdown item (a heading of the rule) and the headings in the rule's label were masked as
 *   written, cut, then quoted. A real control character becomes an escape in the quoted text and can write
 *   a registered value there (one that holds a written escape), whose cut head no later mask finds. Now as
 *   the contains rule: masked, quoted, masked again, cut.
 * - XV-4: data_checks compared a source value made from a cell holding a registered value, which
 *   query_table does not give the model, and said whether it agreed. Now it is not compared.
 * Without registered values everything reads as before. Made values only; real workspace in a temporary folder.
 */
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";

import type { DataRule, FileRule, Workspace } from "../../../src/contracts/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { createVerifierRunner } from "../../../src/verify/index.js";
import type { CommandRunner, VerifierRunnerOptions } from "../../../src/verify/index.js";
import { createWorkspace } from "../../../src/workspace/index.js";

const NOT_MASKED = "(a name that could not be masked)";
const csv = (path: string) => ({ path, format: "csv" as const });
/** A key-like registered value's first part (16 letters and digits) and the whole value (24). */
const PART = ["Ab12", "Cd34", "Ef56", "Gh78"].join("");
const LONG = `${PART}${["Ij90", "Kl12"].join("")}`;
/** Another key-like value, for a crossing apart from the first. */
const OTHER = ["Mn34", "Op56", "Qr78", "St90"].join("");

async function withWorkspace<T>(files: Record<string, string>, body: (workspace: Workspace) => Promise<T>): Promise<T> {
  const base = await mkdtemp(join(tmpdir(), "u343-verify-cross-"));
  const root = join(base, "ws");
  await mkdir(root, { recursive: true });
  try {
    for (const [name, content] of Object.entries(files)) {
      await mkdir(dirname(join(root, name)), { recursive: true });
      await writeFile(join(root, name), content, "utf8");
    }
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

type Options = Omit<VerifierRunnerOptions, "workspace" | "commandRunner">;

async function runData(files: Record<string, string>, rules: DataRule[], options: Options) {
  return withWorkspace(files, async (workspace) =>
    createVerifierRunner({ workspace, commandRunner: noCommands, ...options }).run({ id: "data", kind: "data_checks", rules }, new AbortController().signal),
  );
}

/** Every 4-character piece of `value` found in `texts`. */
const pieces = (value: string, texts: readonly string[]): string[] =>
  [...Array(value.length - 3).keys()].map((i) => value.slice(i, i + 4)).filter((piece) => texts.some((text) => text.includes(piece)));

/** A table_shape rule listing `columns`, its label and evidence as the engine masks them again. */
async function shapeTexts(columns: readonly string[], secrets: readonly string[]) {
  const mask = gatewayMask(secrets);
  const rule: DataRule = { type: "table_shape", table: csv("t.csv"), columns: [...columns] };
  const result = await runData({ "t.csv": "a\n1\n" }, [rule], { mask });
  return { label: result.checked[0] as string, texts: [result.evidence, ...result.checked].map((text) => mask(text) ?? "(not masked)") };
}

describe("verify-cross XV-1: every crossing from a name, to the farthest", () => {
  test("RED: a long value whose first part is registered too, over three names: the third is the fixed text too", async () => {
    const { label, texts } = await shapeTexts([LONG.slice(0, 8), LONG.slice(8, 16), LONG.slice(16)], [PART, LONG]);
    assert.deepEqual(pieces(LONG, texts), [], JSON.stringify(texts));
    assert.equal(label.split(NOT_MASKED).length - 1, 3, label);
  });

  test("RED: a name holding the first part whole, the long value running on into the next names: all three the fixed text", async () => {
    // The first name's own masking makes it a token, and a token stops every later match of the long value.
    const { label, texts } = await shapeTexts([PART, LONG.slice(16, 20), LONG.slice(20)], [PART, LONG]);
    assert.deepEqual(pieces(LONG, texts), [], JSON.stringify(texts));
    assert.equal(label.split(NOT_MASKED).length - 1, 3, label);
  });

  test("stays: only the first part registered marks its two names; a name between two crossings stays shown", async () => {
    const part = await shapeTexts([LONG.slice(0, 8), LONG.slice(8, 16), LONG.slice(16)], [PART]);
    assert.equal(part.label.split(NOT_MASKED).length - 1, 2, part.label);
    assert.ok(part.label.includes(JSON.stringify(LONG.slice(16))), part.label);
    const apart = await shapeTexts([PART.slice(0, 8), PART.slice(8), "plain", OTHER.slice(0, 8), OTHER.slice(8)], [PART, OTHER]);
    assert.equal(apart.label.split(NOT_MASKED).length - 1, 4, apart.label);
    assert.ok(apart.label.includes('"plain"'), apart.label);
    assert.deepEqual([...pieces(PART, apart.texts), ...pieces(OTHER, apart.texts)], [], JSON.stringify(apart.texts));
  });
});

/** A key-like registered value of 60 letters and digits, longer than a token, so its token shortens the text. */
const WIDE = ["Ab3d", "Ef6h", "Ij9l", "Mn2p", "Qr5t", "Uv8x", "Yz1b", "Cd4f", "Gh7j", "Kl0n", "Op3r", "St6v", "Wx9z", "Bc2e", "Fg5i"].join("");

describe("verify-cross-02 (review VC-1, VC-2): a mask that fails on a part, and a shortened crossing", () => {
  test("RED (VC-1): the mask fails on the first two of three names a value crosses: the third is the fixed text too", async () => {
    const columns = [LONG.slice(0, 8), LONG.slice(8, 16), LONG.slice(16)];
    const gateway = gatewayMask([LONG]);
    // Null for a text holding the first two names without the third (both looks), the gateway otherwise.
    const mask = (text: string): string | null =>
      text.includes(columns[0] as string) && text.includes(columns[1] as string) && !text.includes(columns[2] as string) ? null : gateway(text);
    const result = await runData({ "t.csv": "a\n1\n" }, [{ type: "table_shape", table: csv("t.csv"), columns }], { mask });
    const label = result.checked[0] as string;
    const texts = [result.evidence, ...result.checked].map((text) => gateway(text) ?? "(not masked)");
    assert.deepEqual(pieces(LONG, texts), [], JSON.stringify(texts));
    assert.equal(label.split(NOT_MASKED).length - 1, 3, label);
  });

  test("RED (VC-1): the mask fails on one name as written (only the second look sees the long value): every name the fixed text", async () => {
    const columns = [PART, LONG.slice(16, 20), LONG.slice(20)];
    const gateway = gatewayMask([PART, LONG]);
    const mask = (text: string): string | null => (text === JSON.stringify(PART) ? null : gateway(text));
    const result = await runData({ "t.csv": "a\n1\n" }, [{ type: "table_shape", table: csv("t.csv"), columns }], { mask });
    const label = result.checked[0] as string;
    const texts = [result.evidence, ...result.checked].map((text) => gateway(text) ?? "(not masked)");
    assert.deepEqual(pieces(LONG, texts), [], JSON.stringify(texts));
    assert.equal(label.split(NOT_MASKED).length - 1, 3, label);
  });

  test("RED (VC-2): a long crossing becomes a shorter token; a plain name, then a second crossing: the plain name stays shown", async () => {
    const { label, texts } = await shapeTexts([WIDE.slice(0, 50), WIDE.slice(50), "plain", OTHER.slice(0, 8), OTHER.slice(8)], [WIDE, OTHER]);
    assert.equal(label.split(NOT_MASKED).length - 1, 4, label);
    assert.ok(label.includes('"plain"'), label);
    assert.deepEqual([...pieces(WIDE, texts), ...pieces(OTHER, texts)], [], JSON.stringify(texts));
  });
});

const plain = (count: number): string[] => Array.from({ length: count }, (_, i) => `c${String(i + 1).padStart(2, "0")}`);

describe("verify-cross XV-2: the crossing judged before the 20-name limit", () => {
  test("RED: a value across the 20th and 21st names: the 20th is the fixed text, no piece", async () => {
    const columns = [...plain(19), PART.slice(0, 8), PART.slice(8), "c22"];
    const { label, texts } = await shapeTexts(columns, [PART]);
    assert.deepEqual(pieces(PART, texts), [], JSON.stringify(texts));
    assert.ok(label.includes(`"c19", ${NOT_MASKED}, … 2 more]`), label);
  });

  test("RED: past the look-ahead (more than 4,096 units of names after the 20th) the boundary is closed", async () => {
    const columns = [...plain(19), PART.slice(0, 8), ...Array.from({ length: 1000 }, () => "-"), PART.slice(8)];
    const { label, texts } = await shapeTexts(columns, [PART]);
    assert.deepEqual(pieces(PART, texts), [], JSON.stringify(texts));
    assert.ok(label.includes(`"c19", ${NOT_MASKED}, … 1001 more]`), label);
  });

  test("stays: without a registered value in the names, a long list reads as without a mask", async () => {
    const columns = [...plain(19), PART.slice(0, 8), ...Array.from({ length: 1000 }, () => "-"), PART.slice(8)];
    const masked = await shapeTexts(columns, [OTHER]);
    const rule: DataRule = { type: "table_shape", table: csv("t.csv"), columns };
    const bare = await runData({ "t.csv": "a\n1\n" }, [rule], {});
    assert.equal(masked.label, bare.checked[0]);
  });
});

/** A registered value that holds a written escape (a backslash and `n`, as a key file can store a line break). */
const ESCAPED = ["Ab12", "\\n", "Cd34Ef56Gh78"].join("");
/** A heading whose LF becomes `\n` in its JSON literal, writing ESCAPED there, across the item cut. */
const HEADING = `${"h".repeat(70)}Ab12\nCd34Ef56Gh78`;

async function runMarkdown(rules: FileRule[], mask?: (text: string) => string | null) {
  return withWorkspace({ "doc.md": "# Other\n" }, async (workspace) =>
    createVerifierRunner({ workspace, commandRunner: noCommands, ...(mask === undefined ? {} : { mask }) }).run({ id: "doc", kind: "file_rules", rules }, new AbortController().signal),
  );
}

describe("verify-cross XV-3: Markdown items masked, quoted, masked again, then cut", () => {
  test("RED: a heading of the rule in the evidence and in the label: no piece of the value its literal writes", async () => {
    const mask = gatewayMask([ESCAPED]);
    const result = await runMarkdown([{ type: "markdown_headings", path: "doc.md", headings: [{ text: HEADING }] }], mask);
    const texts = [result.evidence, ...result.checked].map((text) => mask(text) ?? "(not masked)");
    assert.deepEqual(pieces(ESCAPED, texts), [], JSON.stringify(texts));
    assert.ok(texts.every((text) => text.includes("h".repeat(60))), JSON.stringify(texts));
  });

  test("stays: without such a value the items and the label are as without a mask", async () => {
    const rules: FileRule[] = [{ type: "markdown_headings", path: "doc.md", headings: [{ text: HEADING }, { text: "Short" }], order: "in_order" }];
    const masked = await runMarkdown(rules, gatewayMask([OTHER]));
    const bare = await runMarkdown(rules);
    assert.deepEqual([masked.evidence, masked.checked], [bare.evidence, bare.checked]);
  });
});

/** A made account number with leading zeros, registered (query_table gives no value made from it). */
const DIGITS = ["1234", "5678", "9012"].join("");
const ACCOUNT = `000${DIGITS}`;
const match = (op: "sum" | "max", extra: Partial<Extract<DataRule, { type: "aggregate_match" }>> = {}): DataRule => ({
  type: "aggregate_match",
  source: csv("data/a.csv"),
  column: "acct",
  op,
  target: csv("t.csv"),
  targetColumn: "acct",
  ...extra,
});
const SECRET_NOTE = "not compared: query_table does not give a value made from a cell that holds a registered value";

async function runAccounts(files: Record<string, string>, rule: DataRule, hidden = false) {
  const mask = gatewayMask([ACCOUNT]);
  const result = await runData(files, [rule], { mask, ...(hidden ? { unreadablePaths: ["data"] } : {}) });
  return { outcome: result.outcome, evidence: result.evidence, shown: JSON.stringify([result.checked, result.evidence, result.limits]) };
}

describe("verify-cross XV-4: a source value made from a registered cell is not compared", () => {
  test("RED: the whole value, the target agreeing or not: undecided, no agree or match words, no digits", async () => {
    for (const target of [DIGITS, "0"]) {
      const run = await runAccounts({ "data/a.csv": `id,acct\n1,${ACCOUNT}\n`, "t.csv": `acct\n${target}\n` }, match("max"));
      assert.equal(run.outcome, "inconclusive", run.evidence);
      assert.ok(run.evidence.includes(SECRET_NOTE), run.evidence);
      assert.equal(/agrees|does not match|recomputed/.test(run.evidence), false, run.evidence);
      assert.equal(run.shown.includes(DIGITS), false, run.evidence);
    }
  });

  test("RED: the whole value with the source under unreadable paths: undecided, the source's note too", async () => {
    const rows = [ACCOUNT, "1", "2", "3", "4"].map((cell, i) => `${i + 1},${cell}`).join("\n");
    const run = await runAccounts({ "data/a.csv": `id,acct\n${rows}\n`, "t.csv": "acct\n0\n" }, match("sum"), true);
    assert.equal(run.outcome, "inconclusive", run.evidence);
    assert.ok(run.evidence.includes(SECRET_NOTE), run.evidence);
    assert.ok(run.evidence.includes("the source is under unreadable paths"), run.evidence);
    assert.equal(/agrees|does not match/.test(run.evidence), false, run.evidence);
  });

  test("RED: grouped: the group made from a registered cell is left out, its target row named nowhere", async () => {
    const files = { "data/a.csv": `id,acct\n1,${ACCOUNT}\n2,5\n`, "t.csv": "id,acct\n1,0\n2,5\n" };
    const run = await runAccounts(files, match("max", { groupBy: "id", targetKeyColumn: "id" }));
    assert.equal(run.outcome, "pass", run.evidence);
    assert.ok(run.evidence.includes("1 groups agree"), run.evidence);
    assert.ok(run.evidence.includes("the source's groups whose value is made from a cell that holds a registered value are not compared"), run.evidence);
    assert.equal(run.evidence.includes("target data row 1"), false, run.evidence);
  });

  test("RED: grouped, every group made from a registered cell: undecided, not a pass", async () => {
    const files = { "data/a.csv": `id,acct\n1,${ACCOUNT}\n`, "t.csv": "id,acct\n1,0\n" };
    const run = await runAccounts(files, match("max", { groupBy: "id", targetKeyColumn: "id" }));
    assert.equal(run.outcome, "inconclusive", run.evidence);
    assert.ok(run.evidence.includes(SECRET_NOTE), run.evidence);
  });

  test("RED: grouped with the source under unreadable paths: the registered group left out as well", async () => {
    const rows = [
      ...[ACCOUNT, "1", "1", "1", "1"].map((cell) => `1,${cell}`),
      ...["1", "1", "1", "1", "1"].map((cell) => `2,${cell}`),
    ].join("\n");
    const run = await runAccounts({ "data/a.csv": `id,acct\n${rows}\n`, "t.csv": "id,acct\n1,0\n2,5\n" }, match("sum", { groupBy: "id", targetKeyColumn: "id" }), true);
    assert.equal(run.outcome, "pass", run.evidence);
    assert.ok(run.evidence.includes("1 groups agree"), run.evidence);
    assert.equal(/does not match|target data row 1/.test(run.evidence), false, run.evidence);
  });

  test("stays: a target cell alone holding a registered value is still compared, its number not written", async () => {
    const run = await runAccounts({ "data/a.csv": "id,acct\n1,7\n", "t.csv": `acct\n${ACCOUNT}\n` }, match("max"));
    assert.equal(run.outcome, "fail", run.evidence);
    assert.ok(run.evidence.includes('target data row 1 of column "acct" does not match'), run.evidence);
    assert.equal(run.shown.includes(DIGITS), false, run.evidence);
  });

  test("stays: cells without registered values compare and write their numbers as before", async () => {
    const files = { "data/a.csv": "id,acct\n1,4\n2,5\n", "t.csv": "id,acct\n1,4\n2,6\n" };
    const run = await runAccounts(files, match("max", { groupBy: "id", targetKeyColumn: "id" }));
    assert.equal(run.outcome, "fail", run.evidence);
    assert.ok(run.evidence.includes("target data row 2 (group first seen at source data row 2): recomputed 5, found 6"), run.evidence);
  });
});
