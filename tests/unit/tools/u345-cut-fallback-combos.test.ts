/**
 * tests-cut-fallback (cross-model review xmodel-boundary-review-codex06-02, notes on the stop cut): two
 * paths of the stop cut's search (dropUnfinishedLine with the run's mask, evidence-lows Low-3) that no
 * test ran before.
 * - The fallback steps back twice: the search goes past 64 steps, a value lies across the search start,
 *   so the cut moves to that line's start, and another value lies across the line's start too. Nothing
 *   of the stream is kept.
 * - The mask fails late: it masks a few texts and then fails, in the middle of the narrowing or inside
 *   the fallback's own checks. Nothing of the stream is kept, as when it fails at once.
 * The code already went to "keep nothing" on both paths; these tests pass without a product change. Each
 * test says that its input takes the path it is about (where the values lie, and which texts were masked
 * up to the failure), and keeps a control run that keeps something. Made-up values only, put together
 * from parts.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { MAX_UNFINISHED_LINE_DROP_BYTES, dropUnfinishedLine } from "../../../src/tools/command-runner.js";
import type { EnvValueCheck } from "../../../src/tools/command-runner.js";
import { envValueFreeOfSecrets } from "../../../src/tools/index.js";

/** How far before the cut the search looks (command-runner CROSSING_SEARCH_UNITS). */
const SEARCH = 16_384;
/** How many steps back the search takes before it falls back (command-runner MAX_CROSSING_STEPS). */
const MAX_STEPS = 64;
/** One made-up value that matches every 3 characters of an `abcabc…` run: each split leaves a raw letter. */
const RUN = ["abc", "abc", "ab"].join("");
/** A made-up value laid across the search start. */
const FAR = ["made", "up", "fallback", "value", "0042"].join("-");
/** A made-up two-line value laid across the last line break. */
const TWO = [["made", "up", "two"].join("-"), ["line", "0042"].join("-")].join("\n");
/** A made-up value laid across the cut of a line without a long run. */
const ONE = ["made", "up", "narrow", "value", "0042"].join("-");

/**
 * A text whose last line holds a long `abc` run that its stop cut lands 400 characters into (more than 64
 * steps back), as in crossing-cut-overlap.test.ts. `around` holds the text's only line break and comes
 * after 10 characters; `middle` starts 50 characters after `around`, and the search start (cut - 16,384)
 * is 1,000 characters after that. The length, and so the cut and the search start, do not depend on
 * `middle`.
 */
function longLine(around: string, middle: string): { readonly text: string; readonly from: number; readonly lineStart: number; readonly middleAt: number } {
  assert.equal(around.split("\n").length, 2, "one line break around");
  const head = `${"p".repeat(10)}${around}`;
  const before = "q".repeat(50);
  const run = "abc".repeat(200);
  const after = "s".repeat(MAX_UNFINISHED_LINE_DROP_BYTES - 200);
  const fill = SEARCH + 600;
  assert.ok(middle.length <= fill);
  const text = `${head}${before}${middle}${"r".repeat(fill - middle.length)}${run}${after}`;
  const cut = text.length - MAX_UNFINISHED_LINE_DROP_BYTES;
  return { text, from: cut - SEARCH, lineStart: text.indexOf("\n") + 1, middleAt: head.length + before.length };
}

/** A first line, then a last line long enough that the search start lies in it, with `ONE` across its stop cut. */
function narrowLine(): { readonly text: string; readonly cut: number; readonly from: number; readonly valueAt: number } {
  const head = `${"p".repeat(10)}\n${"q".repeat(SEARCH + 600)}`;
  const inside = 6;
  const text = `${head}${ONE}${"s".repeat(MAX_UNFINISHED_LINE_DROP_BYTES - (ONE.length - inside))}`;
  const cut = text.length - MAX_UNFINISHED_LINE_DROP_BYTES;
  assert.equal(cut, head.length + inside);
  return { text, cut, from: cut - SEARCH, valueAt: head.length };
}

/**
 * The run's value check for `secrets`, with a mask that notes every text it is given and, from its
 * `failAfter + 1`th call on, fails (returns null) as a mask that cannot mask the text does.
 */
function noting(secrets: readonly string[], failAfter = Number.POSITIVE_INFINITY): { readonly check: EnvValueCheck; readonly seen: string[] } {
  const real = envValueFreeOfSecrets(createPrivacyGateway({ secrets }));
  const mask = real.mask;
  assert.ok(mask !== undefined);
  const seen: string[] = [];
  const check = Object.assign((value: string) => real(value), {
    mask: (text: string): string | null => {
      seen.push(text);
      return seen.length > failAfter ? null : mask(text);
    },
  });
  return { check, seen };
}

/** Where `part` starts when it is the end of `text` from some point on; -1 otherwise. */
function suffixStart(text: string, part: string): number {
  const start = text.length - part.length;
  return start >= 0 && text.slice(start) === part ? start : -1;
}

describe("the stop cut's fallback steps back twice (xmodel-boundary-review-codex06-02, note 1)", () => {
  const probe = longLine(TWO, "");

  test("more than 64 steps, values across the search start and across its line's start: nothing is kept", () => {
    const { text, from, lineStart } = longLine(TWO, `${"r".repeat(probe.from - probe.middleAt - 5)}${FAR}`);
    assert.equal(text.slice(from - 5, from - 5 + FAR.length), FAR, "FAR lies across the search start");
    const twoAt = text.indexOf(TWO);
    assert.ok(twoAt < lineStart && lineStart < twoAt + TWO.length, "TWO lies across the line's start");
    assert.equal(text.lastIndexOf("\n", from - 1) + 1, lineStart, "the search start's line is the last line");

    // Control: without TWO registered, the fallback keeps the text up to the line's start.
    assert.equal(dropUnfinishedLine(text, noting([RUN, FAR]).check), text.slice(0, lineStart));

    const { check, seen } = noting([RUN, FAR, TWO]);
    assert.equal(dropUnfinishedLine(text, check), "");
    // The search went past its steps with no failed mask: each step masks text[from, end) once.
    assert.ok(seen.filter((part) => part === text.slice(from)).length > MAX_STEPS, "the search reached its step limit");
    // Only the fallback masks windows that start before the search start: the search start's own check,
    // then the line start's.
    const atFrom = seen.indexOf(text.slice(0, from));
    const atLine = seen.indexOf(text.slice(0, lineStart));
    assert.ok(atFrom !== -1 && atLine > atFrom, "the fallback checked the search start, then the line's start");
  });
});

describe("the mask fails late in the stop cut's search (xmodel-boundary-review-codex06-02, note 2)", () => {
  test("the mask fails in the middle of the narrowing: nothing is kept", () => {
    const { text, cut, from, valueAt } = narrowLine();
    assert.ok(from > text.indexOf("\n") + 1, "the search start lies in the last line, so a fallback would keep text");

    // Control: a mask that does not fail moves the cut before ONE.
    const dry = noting([ONE]);
    assert.equal(dropUnfinishedLine(text, dry.check), text.slice(0, valueAt));
    // The first step masks text[cut, end), then text[from, end) and text[from, cut) to see that a value
    // crosses the cut, then two windows for each narrowing step.
    assert.deepEqual(dry.seen.slice(0, 3), [text.slice(cut), text.slice(from), text.slice(from, cut)]);
    const failAfter = 5;
    const second = suffixStart(text, dry.seen[failAfter] as string);
    assert.ok(from < second && second < cut, "the call that fails is the second narrowing step's");

    const late = noting([ONE], failAfter);
    assert.equal(dropUnfinishedLine(text, late.check), "");
    assert.deepEqual(late.seen.slice(0, failAfter + 1), dry.seen.slice(0, failAfter + 1), "the same texts up to the failure");
  });

  test("the mask fails inside the fallback's checks after more than 64 steps: nothing is kept", () => {
    const { text, from } = longLine("\n", "");

    // Control: a mask that does not fail falls back to the search start (no value lies across it).
    const dry = noting([RUN]);
    assert.equal(dropUnfinishedLine(text, dry.check), text.slice(0, from));
    // The fallback's first check masks text[from, end), then the whole text (its window starts at 0, before
    // the search start, which only the fallback's windows do), then text[0, from).
    const whole = dry.seen.indexOf(text);
    assert.ok(whole > 0, "the fallback masked the whole text");
    assert.equal(dry.seen[whole - 1], text.slice(from));
    assert.equal(dry.seen[whole + 1], text.slice(0, from));
    assert.ok(dry.seen.slice(0, whole - 1).filter((part) => part === text.slice(from)).length > MAX_STEPS, "the search reached its step limit first");

    // The fallback's first mask fails (its check then sees no crossing), or the second one does (its
    // check then sees one): nothing is kept either way.
    for (const failAfter of [whole - 1, whole]) {
      const late = noting([RUN], failAfter);
      assert.equal(dropUnfinishedLine(text, late.check), "", `fails after ${failAfter} masks`);
      assert.deepEqual(late.seen.slice(0, failAfter + 1), dry.seen.slice(0, failAfter + 1), "the same texts up to the failure");
    }
  });
});
