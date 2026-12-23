/**
 * command-evidence-mask (cut-before-mask-sweep D5): a stop's cut of an unfinished line (V-2,
 * dropUnfinishedLine) moves before the earliest registered value that crosses it, also when values
 * overlap or one lies inside another (privacy.md 6: "the start of the value", with no condition).
 * Before, the search assumed values do not overlap: with a made-up URL and the password inside it both
 * registered, the URL's raw pieces stayed around the password's token. The run's value check
 * (envValueFreeOfSecrets) now also carries the run's mask, which tells the cut where a value crosses it.
 * Made-up values only; the runner case starts a node child in a temporary folder.
 */

import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { MAX_UNFINISHED_LINE_DROP_BYTES, dropUnfinishedLine } from "../../../src/tools/command-runner.js";
import { createWorkspaceCommandRunner, envValueFreeOfSecrets } from "../../../src/tools/index.js";

/** A made-up password and a made-up connection text holding it, put together so no source line reads like one. */
const INNER = ["made", "up", "pass", "word", "0123456789"].join("-");
const OUTER = ["pg", "://svc:", INNER, "@db.local/app"].join("");
/** Two made-up values that share their middle. */
const MIDDLE = ["MIDDLE", "0042"].join("-");
const LEFT = `made-up-left-${MIDDLE}`;
const RIGHT = `${MIDDLE}-right-part`;
const PAD = 5000;

/** A line without a break whose stop cut (MAX_UNFINISHED_LINE_DROP_BYTES from its end) lands at `PAD + at`. */
function lineAround(value: string, at: number): string {
  const tail = MAX_UNFINISHED_LINE_DROP_BYTES + at - value.length;
  assert.ok(tail >= 0);
  return `${"x".repeat(PAD)}${value}${"y".repeat(tail)}`;
}

const keptBy = (line: string, secrets: readonly string[]): string => dropUnfinishedLine(line, envValueFreeOfSecrets(createPrivacyGateway({ secrets })));

describe("D5: the stop's cut and overlapping registered values", () => {
  test("the inner value whole before the cut, the outer one across it: cut before the outer one", () => {
    const line = lineAround(OUTER, OUTER.length - 6);
    assert.equal(keptBy(line, [OUTER, INNER]).length, PAD);
  });

  test("the inner value after the cut, the outer one across it: cut before the outer one", () => {
    const line = lineAround(OUTER, 4);
    assert.equal(keptBy(line, [OUTER, INNER]).length, PAD);
  });

  test("two values sharing their middle, the later one across the cut: cut before the earlier one", () => {
    const joined = `made-up-left-${MIDDLE}-right-part`;
    const line = lineAround(joined, joined.length - 3);
    assert.equal(keptBy(line, [LEFT, RIGHT]).length, PAD);
  });

  test("two values that touch, the later one across the cut: cut before the later one only", () => {
    // The gate merges touching matches into one token; the earlier value is still whole on its side.
    const first = ["made", "up", "first", "0042"].join("-");
    const second = ["made", "up", "second", "0042"].join("-");
    const line = lineAround(`${first}${second}`, first.length + 5);
    assert.equal(keptBy(line, [first, second]).length, PAD + first.length);
  });

  test("what is kept, masked, holds no raw piece of either value", () => {
    const gate = createPrivacyGateway({ secrets: [OUTER, INNER] });
    const kept = dropUnfinishedLine(lineAround(OUTER, OUTER.length - 6), envValueFreeOfSecrets(gate));
    const masked = gate.mask(kept);
    assert.ok(masked.ok);
    assert.equal(/[^x]/.test(masked.text), false, masked.text.slice(PAD - 10));
  });

  test("one value across the cut: cut before it, as before", () => {
    assert.equal(keptBy(lineAround(OUTER, 10), [OUTER]).length, PAD);
  });

  test("no registered value: the cut is the plain one, the same as without a check", () => {
    for (const at of [0, 3, 40]) {
      const line = lineAround(OUTER, at);
      assert.equal(keptBy(line, []), dropUnfinishedLine(line));
      assert.equal(keptBy(line, []).length, PAD + at);
    }
  });

  test("a bare check without the run's mask still moves the cut before a single value", () => {
    const line = lineAround(OUTER, 10);
    assert.equal(dropUnfinishedLine(line, (text) => !text.includes(OUTER)).length, PAD);
  });
});

describe("D5 through the runner: a command stopped by its time limit", () => {
  const dirs: string[] = [];
  after(async () => {
    for (const dir of dirs) await rm(dir, { recursive: true, force: true });
  });

  test("the stopped stream keeps no raw piece of the outer value", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "codaryn-crossing-cut-"));
    dirs.push(root);
    const line = lineAround(OUTER, OUTER.length - 6);
    const privacy = createPrivacyGateway({ secrets: [OUTER, INNER] });
    const runner = createWorkspaceCommandRunner({ workspace: { root }, privacy });
    const script = `process.stdout.write(${JSON.stringify(line)}); setTimeout(() => {}, 60000);`;
    const ran = await runner.run({ executable: "node", args: ["-e", script], cwdAbsolute: root, timeoutMs: 1500 }, new AbortController().signal);
    assert.ok(!("spawnFailed" in ran), JSON.stringify(ran).slice(0, 200));
    assert.equal(ran.timedOut, true);
    assert.equal(ran.stdout.length, PAD, `kept ${ran.stdout.length}`);
  });
});
