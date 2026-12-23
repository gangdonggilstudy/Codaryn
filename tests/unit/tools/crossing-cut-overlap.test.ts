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
import { mkdtemp, rm, stat } from "node:fs/promises";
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

describe("D5 through the runner: a command stopped while its line is unfinished", () => {
  const dirs: string[] = [];
  after(async () => {
    for (const dir of dirs) await rm(dir, { recursive: true, force: true });
  });

  test("the stopped stream keeps no raw piece of the outer value", async () => {
    // evidence-lows (Low-4 d): stopped by a cancel once the child says it wrote its line (a file it makes
    // after the write), not by a short time limit a slow host could reach before the write.
    const root = await mkdtemp(path.join(tmpdir(), "codaryn-crossing-cut-"));
    dirs.push(root);
    const line = lineAround(OUTER, OUTER.length - 6);
    const privacy = createPrivacyGateway({ secrets: [OUTER, INNER] });
    const runner = createWorkspaceCommandRunner({ workspace: { root }, privacy });
    const script = `process.stdout.write(${JSON.stringify(line)}, () => require("fs").writeFileSync("written.txt", "1")); setTimeout(() => {}, 120000);`;
    const stop = new AbortController();
    const running = runner.run({ executable: "node", args: ["-e", script], cwdAbsolute: root, timeoutMs: 120_000 }, stop.signal);
    try {
      for (let waited = 0; !(await stat(path.join(root, "written.txt")).then(() => true, () => false)); waited += 50) {
        assert.ok(waited < 60_000, "the child did not write its line");
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    } finally {
      // small-leftovers: the child is stopped and waited for however the wait ends, so a child that never
      // writes its file does not stay until the runner's own 120 s limit after the test has failed.
      stop.abort();
      await running.catch(() => undefined);
    }
    const ran = await running;
    assert.ok(!("spawnFailed" in ran), JSON.stringify(ran).slice(0, 200));
    assert.equal(ran.stdout.length, PAD, `kept ${ran.stdout.length}`);
  });
});

describe("the stop cut's fallback when the search cannot finish (evidence-lows, Low-3)", () => {
  /** One made-up value that matches every 3 characters of an `abcabc…` run: each split leaves a raw letter. */
  const RUN = ["abc", "abc", "ab"].join("");
  const FAR = ["made", "up", "fallback", "value", "0042"].join("-");
  const SEARCH = 16_384;
  /**
   * A first line, then a last line whose stop cut lands 400 characters into a long `abc` run (more than 64
   * steps back). `middle` starts 50 characters into the last line; the search start (cut - 16,384) is
   * 1,000 characters after that. The length, and so the cut and the search start, do not depend on it.
   */
  function longLine(middle: string): { readonly text: string; readonly from: number; readonly lineStart: number; readonly middleAt: number } {
    const head = `${"p".repeat(10)}\n`;
    const before = "q".repeat(50);
    const run = "abc".repeat(200);
    const after = "s".repeat(MAX_UNFINISHED_LINE_DROP_BYTES - 200);
    const fill = SEARCH + 600;
    const text = `${head}${before}${middle}${"r".repeat(fill - middle.length)}${run}${after}`;
    const cut = text.length - MAX_UNFINISHED_LINE_DROP_BYTES;
    return { text, from: cut - SEARCH, lineStart: head.length, middleAt: head.length + before.length };
  }
  const probe = longLine("");

  test("more than 64 steps, a value across the search start: cut at that line's start, not inside the value", () => {
    const { text, from, lineStart } = longLine(`${"r".repeat(probe.from - probe.middleAt - 5)}${FAR}`);
    assert.equal(text.slice(from - 5, from - 5 + FAR.length), FAR, "FAR lies across the search start");
    const kept = dropUnfinishedLine(text, envValueFreeOfSecrets(createPrivacyGateway({ secrets: [RUN, FAR] })));
    assert.equal(kept, text.slice(0, lineStart));
  });

  test("more than 64 steps, the search start inside a surrogate pair: the pair is not split", () => {
    const { text, from } = longLine(`${"r".repeat(probe.from - probe.middleAt - 1)}\u{1F600}`);
    assert.equal(text.charCodeAt(from - 1) >= 0xd800 && text.charCodeAt(from - 1) <= 0xdbff, true, "a high surrogate just before the search start");
    const kept = dropUnfinishedLine(text, envValueFreeOfSecrets(createPrivacyGateway({ secrets: [RUN] })));
    assert.equal(kept, text.slice(0, from - 1));
  });

  test("the mask fails: nothing of the stream is kept", () => {
    const { text } = probe;
    const failing = Object.assign((value: string) => value.length >= 0, { mask: () => null });
    assert.equal(dropUnfinishedLine(text, failing), "");
  });
});
