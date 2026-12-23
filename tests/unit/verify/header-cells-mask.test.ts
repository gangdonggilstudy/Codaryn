/**
 * query-table-mask (mask-order sweep D3): data_checks lists column names as JSON literals, each masked
 * and cut at 76 units, joined by ", ". A key-like registered value that two neighbouring names split
 * between them is found by the run's mask only in the joined text (letters and digits compared), and
 * when the first name is cut the engine's later mask of the evidence no longer finds it: the rest of the
 * value stayed (11 of 16 characters). Now the joined names are masked once more, and the names a value
 * crosses are shown as the fixed text for a name that could not be masked. Names without registered
 * values are shown as before. Made values only; real workspace in a temporary folder.
 */
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import type { DataRule, Workspace } from "../../../src/contracts/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { createVerifierRunner } from "../../../src/verify/index.js";
import type { CommandRunner } from "../../../src/verify/index.js";
import { createWorkspace } from "../../../src/workspace/index.js";

/** A key-like value (16 letters and digits, both cases and a digit), registered. */
const VALUE = ["AbCd", "EfGh", "5678", "1234"].join("");
const NOT_MASKED = "(a name that could not be masked)";
const csv = (path: string) => ({ path, format: "csv" as const });

async function withWorkspace<T>(files: Record<string, string>, body: (workspace: Workspace) => Promise<T>): Promise<T> {
  const base = await mkdtemp(join(tmpdir(), "header-cells-mask-"));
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

/** The table_shape verdict's texts, each masked again as the engine masks them (run-verify.ts). */
async function shown(header: readonly string[], columns: readonly string[], secrets: readonly string[] = [VALUE]) {
  const mask = gatewayMask(secrets);
  const rule: DataRule = { type: "table_shape", table: csv("t.csv"), columns: [...columns] };
  const result = await withWorkspace({ "t.csv": `${header.join(",")}\n${header.map(() => "1").join(",")}\n` }, async (workspace) =>
    createVerifierRunner({ workspace, commandRunner: noCommands, mask }).run({ id: "data", kind: "data_checks", rules: [rule] }, new AbortController().signal),
  );
  return { result, texts: [result.evidence, ...result.checked, ...result.limits].map((text) => mask(text) ?? "(not masked)") };
}

/** Every 4-character piece of VALUE in `texts`. */
const pieces = (texts: readonly string[]): number => texts.reduce((sum, text) => sum + [...Array(VALUE.length - 3).keys()].filter((i) => text.includes(VALUE.slice(i, i + 4))).length, 0);

describe("data_checks names: a registered value two names split between them", () => {
  test("the first name cut: no piece after the engine's mask, both names shown as the fixed text", async () => {
    const header = [`${"Lorem".repeat(15)}${VALUE.slice(0, 4)}`, `${VALUE.slice(4)}x`];
    const { texts, result } = await shown(header, ["a", "b"]);
    assert.equal(pieces(texts), 0, JSON.stringify(texts));
    assert.equal(result.evidence.split(NOT_MASKED).length - 1, 2, result.evidence);
  });

  test("a rule's names split the same way: no piece", async () => {
    const columns = [`${"Ipsum".repeat(15)}${VALUE.slice(0, 5)}`, `${VALUE.slice(5)}`];
    const { texts } = await shown(["a", "b"], columns);
    assert.equal(pieces(texts), 0, JSON.stringify(texts));
  });

  // query-table-fix (review query-table-review-codex4-01 L1): only the names the value crosses become the
  // fixed text; the names around them are shown as before.
  test("two names before the crossing pair keep their text", async () => {
    const header = ["alpha", "beta", `${"Lorem".repeat(15)}${VALUE.slice(0, 4)}`, `${VALUE.slice(4)}x`];
    const { texts, result } = await shown(header, ["a", "b"]);
    assert.equal(pieces(texts), 0, JSON.stringify(texts));
    assert.equal(result.evidence.split(NOT_MASKED).length - 1, 2, result.evidence);
    assert.ok(result.evidence.includes('"alpha", "beta", '), result.evidence);
  });

  test("a name before and a name after the crossing pair keep their text", async () => {
    const header = ["alpha", `${"Lorem".repeat(15)}${VALUE.slice(0, 4)}`, `${VALUE.slice(4)}x`, "delta"];
    const { texts, result } = await shown(header, ["a", "b"]);
    assert.equal(pieces(texts), 0, JSON.stringify(texts));
    assert.equal(result.evidence.split(NOT_MASKED).length - 1, 2, result.evidence);
    assert.ok(result.evidence.includes('"alpha", ') && result.evidence.includes(', "delta"'), result.evidence);
  });

  test("a value over three names and a second one inside the last two: all three are the fixed text", async () => {
    // LONG spans the three names; INNER (letters and digits of LONG's middle) spans only the last two.
    // A name is marked when masking it with the names after it changes its own text, so the first name,
    // whose head of LONG nothing else covers, is marked too.
    const LONG = `${VALUE}${["IjKl", "Mn90"].join("")}`;
    const INNER = LONG.slice(6, 22);
    const header = [`a${LONG.slice(0, 4)}`, LONG.slice(4, 12), `${LONG.slice(12)}x`];
    const { texts, result } = await shown(header, ["a", "b"], [LONG, INNER]);
    const longPieces = texts.reduce((sum, text) => sum + [...Array(LONG.length - 3).keys()].filter((i) => text.includes(LONG.slice(i, i + 4))).length, 0);
    assert.equal(longPieces, 0, JSON.stringify(texts));
    assert.equal(result.evidence.split(NOT_MASKED).length - 1, 3, result.evidence);
  });

  test("names without registered values: shown as before", async () => {
    const header = [`${"Lorem".repeat(15)}AbCd`, "EfGh56781234x"];
    const { result } = await shown(header, ["a", "b"], ["fake-unused-registered-0042"]);
    assert.ok(result.evidence.includes(`"${"Lorem".repeat(15).slice(0, 75)}..."`), result.evidence);
    assert.ok(result.evidence.includes('"EfGh56781234x"'), result.evidence);
    assert.equal(result.evidence.includes(NOT_MASKED), false, result.evidence);
  });
});
