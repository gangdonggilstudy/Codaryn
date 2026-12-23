/**
 * query-table-mask (review note-numbers-review-codex4-01: the known gap and L4):
 * - The tool runner gives query_table the run's mask, so a value made from a cell holding a registered
 *   value is null in a real run too. Before, src/tools/index.ts called queryTableTool without it: the
 *   cell `000123456789012` was a token in read_file's result but `123456789012` in query_table's, and
 *   that number reached the next model request.
 * - The answer for a cell text is remembered while one table is read, so a repeated text, and the same
 *   cell for several operations, asks the mask once (a real run always gives a mask: the key is
 *   registered for an API run). The values are the same.
 * Made values only; temporary folders; scripted model.
 */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import type { EngineDeps, PolicyConfig, Workspace } from "../../../src/contracts/index.js";
import { PRIVACY_TOKEN_PATTERN_SOURCE } from "../../../src/contracts/index.js";
import { runTask } from "../../../src/engine/index.js";
import { createPolicyGate } from "../../../src/policy/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { createToolRunner } from "../../../src/tools/index.js";
import { queryTableTool } from "../../../src/tools/query-table.js";
import { createVerifierRunner } from "../../../src/verify/index.js";
import type { CommandRunner } from "../../../src/verify/index.js";
import { createWorkspace } from "../../../src/workspace/index.js";
import { FakeClock, FakeJournal, FakeModel, FakeVerifiers, finalAnswer, makeTask, response } from "../engine/fakes.js";

/** A made account number with leading zeros, registered; Number() makes DIGITS of it. */
const DIGITS = ["1234", "5678", "9012"].join("");
const ACCOUNT = `000${DIGITS}`;
const POLICY: PolicyConfig = { commands: [], network: "deny", destructive: "deny", restorePathTokens: false };

let base: string;
let workspace: Workspace;

before(async () => {
  base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "codaryn-qtm-")));
  await fs.writeFile(path.join(base, "a.csv"), `id,acct\n1,${ACCOUNT}\n2,5\n`, "utf8");
  const repeated = ["g,v", ...Array.from({ length: 2000 }, (_, i) => `${i % 2},${(i * 7) % 10}`)];
  await fs.writeFile(path.join(base, "r.csv"), `${repeated.join("\n")}\n`, "utf8");
  await fs.writeFile(path.join(base, "t.csv"), "v\n0\n", "utf8");
  workspace = await createWorkspace({ root: base });
});

after(async () => {
  await fs.rm(base, { recursive: true, force: true });
});

describe("query_table in a real tool runner: the run's mask is given", () => {
  test("read_file gives a token; query_table gives null; no request to the model holds the digits", async () => {
    const privacy = createPrivacyGateway({ secrets: [ACCOUNT] });
    const model = new FakeModel([
      () => response([{ id: "r1", name: "read_file", args: { path: "a.csv" } }]),
      () => response([{ id: "q1", name: "query_table", args: { path: "a.csv", groupBy: ["id"], operations: [{ op: "max", column: "acct" }] } }]),
      () => finalAnswer("done"),
    ]);
    const journal = new FakeJournal();
    const deps: EngineDeps = {
      task: makeTask({ workspaceRoot: workspace.root, workflow: "analyze", tools: ["read_file", "query_table"], plan: "none", completion: "verifiers", policy: POLICY, minGroupSize: 5 }),
      runId: "20261223T120000Z-0000a3f6",
      model,
      privacy,
      policy: createPolicyGate({ config: POLICY, workspace }),
      tools: createToolRunner({ workspace, privacy, minGroupSize: 5 }),
      verifiers: new FakeVerifiers(),
      journal,
      clock: new FakeClock(),
      signal: new AbortController().signal,
    };
    const result = await runTask(deps);
    const results = journal.ofType("tool_result").map((event) => event.result);
    const read = String(results.find((one) => one.callId === "r1")?.content ?? "");
    const query = String(results.find((one) => one.callId === "q1")?.content ?? "");
    assert.match(read, new RegExp(PRIVACY_TOKEN_PATTERN_SOURCE), read);
    assert.ok(query.includes('"values":[null]') && query.includes('"values":[5]'), query);
    const everything = JSON.stringify({ requests: model.requests, events: journal.events, result });
    assert.equal(everything.includes(DIGITS), false, "the digits reached a request, the journal or the result");
  });
});

/** The run's mask over a gateway with two values registered (neither in the tables), counting its calls. */
function countingMask(): { readonly mask: (text: string) => string | null; readonly calls: () => number } {
  const privacy = createPrivacyGateway({ secrets: ["fake-unused-registered-0042", "000999888777666"] });
  let calls = 0;
  return {
    mask: (text) => {
      calls += 1;
      const masked = privacy.mask(text);
      return masked.ok ? masked.text : null;
    },
    calls: () => calls,
  };
}

describe("a cell text's answer is remembered while one table is read", () => {
  test("query_table: 2,000 cells of 10 texts and four sums and means ask the mask a handful of times, values unchanged", async () => {
    const operations = [{ op: "sum" as const, column: "v" }, { op: "mean" as const, column: "v" }, { op: "sum" as const, column: "v" }, { op: "mean" as const, column: "v" }];
    const counted = countingMask();
    const masked = await queryTableTool({ workspace, minGroupSize: 5, mask: counted.mask }, { path: "r.csv", groupBy: ["g"], operations }, new AbortController().signal);
    const plain = await queryTableTool({ workspace, minGroupSize: 5 }, { path: "r.csv", groupBy: ["g"], operations }, new AbortController().signal);
    assert.deepEqual(masked, plain);
    assert.ok(counted.calls() <= 20, `the mask was asked ${counted.calls()} times`);
  });

  test("data_checks: a sum over 2,000 cells of 10 texts asks the mask a handful of times, the verdict unchanged", async () => {
    const noCommands: CommandRunner = {
      async run() {
        throw new Error("no command in these tests");
      },
    };
    const rule = { type: "aggregate_match" as const, source: { path: "r.csv", format: "csv" as const }, column: "v", op: "sum" as const, target: { path: "t.csv", format: "csv" as const }, targetColumn: "v" };
    const counted = countingMask();
    const masked = await createVerifierRunner({ workspace, commandRunner: noCommands, mask: counted.mask }).run({ id: "d", kind: "data_checks", rules: [rule] }, new AbortController().signal);
    const plain = await createVerifierRunner({ workspace, commandRunner: noCommands }).run({ id: "d", kind: "data_checks", rules: [rule] }, new AbortController().signal);
    assert.deepEqual([masked.outcome, masked.evidence, masked.checked], [plain.outcome, plain.evidence, plain.checked]);
    assert.ok(counted.calls() <= 40, `the mask was asked ${counted.calls()} times`);
  });
});
