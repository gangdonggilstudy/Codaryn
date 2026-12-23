/**
 * verify-cut-mask (T-6, privacy.md 5 "masked, then cut"): data_checks shows a column name as a JSON
 * literal cut at 80 UTF-16 units (76 and `..."`): names of the rule (configuration text) and, for
 * table_shape, the names of the table's own header (file content). With the run's mask the literal is
 * masked first and cut after, never inside a privacy token or a surrogate pair, so a registered value at
 * the cut leaves no raw head in `checked` or the evidence. Plain names keep their bytes. Real workspace.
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

const SHORT = "fake-secret-VALUE-0042";
const BROKEN_TOKEN = /\[\[(?!CODARYN_SECRET:[0-9a-f]{16}\]\])/;
const csv = (path: string) => ({ path, format: "csv" as const });

async function withWorkspace(files: Record<string, string>, body: (workspace: Workspace) => Promise<void>): Promise<void> {
  const base = await mkdtemp(join(tmpdir(), "verify-cut-data-"));
  const root = join(base, "ws");
  await mkdir(root, { recursive: true });
  try {
    for (const [name, content] of Object.entries(files)) await writeFile(join(root, name), content, "utf8");
    await body(await createWorkspace({ root }));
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

async function run(workspace: Workspace, rules: DataRule[], mask?: (text: string) => string | null) {
  const runner = createVerifierRunner({ workspace, commandRunner: noCommands, ...(mask === undefined ? {} : { mask }) });
  return runner.run({ id: "data", kind: "data_checks", rules }, new AbortController().signal);
}

describe("verify-cut-mask: data_checks names are masked before they are cut", () => {
  test("a column name of the table's header (file content) whose registered value crosses the cut", async () => {
    const name = `${"c".repeat(60)}${SHORT}`;
    await withWorkspace({ "t.csv": `id,${name}\n1,2\n` }, async (workspace) => {
      const result = await run(workspace, [{ type: "table_shape", table: csv("t.csv"), columns: ["id", "other"] }], gatewayMask([SHORT]));
      assert.equal(result.outcome, "fail");
      assert.equal(result.evidence.includes(SHORT.slice(0, 8)), false, result.evidence);
      assert.equal(BROKEN_TOKEN.test(result.evidence), false, result.evidence);
      assert.ok(result.evidence.includes(`"${"c".repeat(60)}..."`), result.evidence);
    });
  });

  test("a column name of the rule (configuration text) whose registered value crosses the cut", async () => {
    const name = `${"k".repeat(60)}${SHORT}`;
    await withWorkspace({ "t.csv": "id,other\n1,2\n" }, async (workspace) => {
      const result = await run(workspace, [{ type: "table_shape", table: csv("t.csv"), columns: ["id", name] }], gatewayMask([SHORT]));
      const shown = JSON.stringify([result.checked, result.evidence]);
      assert.equal(shown.includes(SHORT.slice(0, 8)), false, shown);
      for (const text of [...result.checked, result.evidence]) assert.equal(BROKEN_TOKEN.test(text), false, text);
    });
  });

  test("a surrogate pair at the cut is not split", async () => {
    // The literal is '"' and the name: the pair takes units 75 and 76, and the old cut kept 76 units.
    const name = `${"s".repeat(74)}\u{1F600}${"t".repeat(10)}`;
    await withWorkspace({ "t.csv": `id,${name}\n1,2\n` }, async (workspace) => {
      const result = await run(workspace, [{ type: "table_shape", table: csv("t.csv"), columns: ["id", "other"] }], gatewayMask([SHORT]));
      assert.equal(result.evidence.isWellFormed(), true, JSON.stringify(result.evidence));
    });
  });

  test("a name the mask cannot mask is not shown", async () => {
    const name = `${"c".repeat(60)}${SHORT}`;
    await withWorkspace({ "t.csv": `id,${name}\n1,2\n` }, async (workspace) => {
      const result = await run(workspace, [{ type: "table_shape", table: csv("t.csv"), columns: ["id", "other"] }], () => null);
      assert.equal(result.evidence.includes(SHORT.slice(0, 8)), false, result.evidence);
    });
  });

  test("plain names keep their bytes, with or without the mask", async () => {
    const long = "b".repeat(100);
    const quoted = `quote " and \\ ${"e".repeat(90)}`;
    await withWorkspace({ "t.csv": `id,${long}\n1,2\n`, "u.csv": "id,v\n1,2\n" }, async (workspace) => {
      const rules: DataRule[] = [
        { type: "table_shape", table: csv("t.csv"), columns: ["id", "other"] },
        { type: "table_shape", table: csv("u.csv"), columns: ["id", quoted] },
      ];
      const plain = await run(workspace, rules);
      const masked = await run(workspace, rules, gatewayMask([SHORT]));
      assert.deepEqual([masked.checked, masked.evidence], [plain.checked, plain.evidence]);
      assert.ok(plain.evidence.includes(`${JSON.stringify(long).slice(0, 76)}..."`), plain.evidence);
    });
  });
});
