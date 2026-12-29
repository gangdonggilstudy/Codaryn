/**
 * shape-two-views (after cross-model review XR-1, codex-worker-3's find in fix-rest-xr-codex3-01): the
 * shared key-shape pass (text-safety keySpans, used by hideKeys, maskAndHide and hideKeysInStrings)
 * looked for key shapes only in the text with control and format characters left out. A word, then such
 * a character (U+200B, U+00AD, ESC, TAB, a line feed), then an OpenAI key shape was glued into one word
 * there, so the shape's word start (`\b`) was gone and the key was shown: the models list JSON, a failed
 * listing's message, GUI screen text and the report. The pass now also takes a shape that starts right
 * after such a run with a word character before it, as if the run were a word boundary there.
 * - SV-1 (cross-model review review-shape-two-views-codex06-11): the first fix put a boundary at every such
 *   place, also inside a project key's body (which may hold a word character, such a character and `sk-`),
 *   so the key was split there and neither view found it. The body is now read whole in the view with the
 *   characters left out; only the shape's start is taken as a boundary.
 * A shape glued to a word with nothing between is still no key shape (DR-33 `\b`). Texts without such a
 * run are shown as before. Made-up values only; key-shaped text is put together from parts.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { exactPlaces, hideKeys, hideKeysInStrings, maskAndHide } from "../../../src/app/input/text-safety.js";
import { API_KEY_MASK_PATTERN_SOURCES } from "../../../src/contracts/index.js";

/** A made-up key body of 34 letters and digits. */
const BODY = ["QwErTy12", "AsDf34Zx", "Cv56QwEr", "Ty12AsDf34"].join("");
/** A made-up OpenAI project-key shape (`sk-proj-` and 20 or more characters). */
const PREFIXED = ["sk", "proj", BODY].join("-");
/** A made-up OpenAI legacy-key shape (`sk-` and 40 or more letters and digits, all three kinds). */
const LEGACY = ["sk", ["Ab12Cd34", "Ef56Gh78", "Ij90Kl12", "Mn34Op56", "Qr78St90"].join("")].join("-");
/** A made-up Anthropic shape in the real format, found after a word before too. */
const ANTHROPIC = ["sk", "ant", "api03", ["Zx98Cv76", "Bn54Mq32", "Wl10Ek29", "Rj38"].join("")].join("-");
/** A made-up current key of 18 characters with no key shape. */
const CURRENT = ["Zq7m", "K2pX", "9wRt", "4Bv8", "Nc"].join("");

/** The characters the shape view leaves out (control and format characters), each between a word and a shape. */
const GLUES: readonly (readonly [string, string])[] = [
  ["U+200B", "\u200b"],
  ["U+00AD", "\u00ad"],
  ["ESC", "\u001b"],
  ["TAB", "\t"],
  ["LF", "\n"],
];

const none = exactPlaces([], "[secret]");
/** hideKeys, maskAndHide and hideKeysInStrings all show `text` as `expected`. */
function allShow(text: string, expected: string, currentKey: string | null = null): void {
  assert.equal(hideKeys(text, currentKey), expected, "hideKeys");
  assert.equal(maskAndHide(text, none, currentKey), expected, "maskAndHide");
  assert.deepEqual(hideKeysInStrings({ id: text, list: [text] }, currentKey), { id: expected, list: [expected] }, "hideKeysInStrings");
}

describe("a word, a left-out character, then an OpenAI key shape (shape-two-views)", () => {
  for (const [name, glue] of GLUES) {
    test(`${name} between a word and a project-key shape: the shape is hidden`, () => {
      allShow(`x${glue}${PREFIXED} y`, `x${glue}[key] y`);
    });

    test(`${name} between a word and a legacy-key shape: the shape is hidden`, () => {
      allShow(`name${glue}${LEGACY}`, `name${glue}[key]`);
    });
  }

  test("a run of left-out characters between the word and the shape: the shape is hidden", () => {
    allShow(`x\u200b\u001b\u00ad${PREFIXED} y`, `x\u200b\u001b\u00ad[key] y`);
  });

  test("the shape glued so and also split inside by a left-out character: all of it is hidden", () => {
    allShow(`x\u200b${PREFIXED.slice(0, 12)}\u200b${PREFIXED.slice(12)} y`, `x\u200b[key] y`);
    allShow(`x\u001bs\u200bk-${PREFIXED.slice(3)} y`, `x\u001b[key] y`);
  });

  test("a registered value inside the glued shape: the shape's place reaches past it and becomes [key]", () => {
    const registered = exactPlaces([BODY.slice(4, 20)], "[secret]");
    assert.equal(maskAndHide(`x\u200b${PREFIXED} y`, registered, null), `x\u200b[key] y`);
  });

  test("a message like the probe's failed listing holds no piece of the key", () => {
    for (const [, glue] of GLUES) {
      const out = maskAndHide(`listing failed: model x${glue}${PREFIXED} y`, none, null) ?? "";
      assert.equal(out.includes(BODY.slice(0, 12)), false, JSON.stringify(out));
      assert.equal(hideKeys(`x${glue}${PREFIXED} y`, null).includes(BODY.slice(-12)), false);
    }
  });
});

describe("the glued shape with the key-piece rules (shape-two-views)", () => {
  test("a current key's first characters at a marked end beside a glued shape: both hidden", () => {
    const text = `x\u200b${PREFIXED} then ${CURRENT.slice(0, 10)}`;
    assert.equal(hideKeys(text, CURRENT, { atEnd: true }), `x\u200b[key] then [key]`);
    assert.equal(maskAndHide(text, none, CURRENT, { atEnd: true }), `x\u200b[key] then [key]`);
    const shown = hideKeysInStrings({ finalMessage: { text, truncated: true } }, CURRENT);
    assert.deepEqual(shown, { finalMessage: { text: `x\u200b[key] then [key]`, truncated: true } });
  });

  test("a current key's first characters before a cut mark beside a glued shape: both hidden", () => {
    const text = `x\t${PREFIXED} ${CURRENT.slice(0, 9)}… more`;
    assert.equal(hideKeys(text, CURRENT), `x\t[key] [key]… more`);
    assert.equal(maskAndHide(text, none, CURRENT), `x\t[key] [key]… more`);
  });

  test("a glued shape cut at a marked end, still a shape: hidden", () => {
    const text = `x\u00ad${PREFIXED.slice(0, 30)}`;
    assert.equal(hideKeys(text, null, { atEnd: true }), `x\u00ad[key]`);
    assert.equal(maskAndHide(text, none, null, { atEnd: true }), `x\u00ad[key]`);
  });

  test("a glued current key cut at a marked end, no longer a shape: its first characters are hidden as before", () => {
    const text = `x\u200b${PREFIXED.slice(0, 20)}`;
    assert.equal(hideKeys(text, PREFIXED, { atEnd: true }), `x\u200b[key]`);
    assert.equal(maskAndHide(text, none, PREFIXED, { atEnd: true }), `x\u200b[key]`);
  });

  test("`pieces: false` (a text shown as written): the glued whole shape is still hidden", () => {
    assert.equal(hideKeys(`x\u200b${PREFIXED}`, null, { pieces: false }), `x\u200b[key]`);
  });
});

describe("shapes glued with nothing between, and earlier cases, stay as they were (shape-two-views)", () => {
  test("a shape glued to a word with nothing between is no key shape (DR-33): shown", () => {
    allShow(`x${PREFIXED} y`, `x${PREFIXED} y`);
    allShow(`name${LEGACY}`, `name${LEGACY}`);
    allShow(`x_${PREFIXED}`, `x_${PREFIXED}`);
  });

  test("a left-out character between a word and something that is no key shape: shown", () => {
    allShow(`x\u200bsk-learn more`, `x\u200bsk-learn more`);
    allShow(`x\u200bsk-proj-short y`, `x\u200bsk-proj-short y`);
    allShow(`x\u200bSK-${PREFIXED.slice(3)} y`, `x\u200bSK-${PREFIXED.slice(3)} y`);
  });

  test("a left-out character after a space or a sign, before a shape: hidden as before", () => {
    allShow(`x \u200b${PREFIXED} y`, `x \u200b[key] y`);
    allShow(`x:\u001b${PREFIXED}`, `x:\u001b[key]`);
    allShow(`\u200b${PREFIXED}`, `\u200b[key]`);
  });

  test("earlier cases: a shape after a space, one split by a bell, an Anthropic real-format key after a word", () => {
    allShow(`see ${PREFIXED} now`, "see [key] now");
    allShow(`see ${PREFIXED.slice(0, 14)}\u0007${PREFIXED.slice(14)} now`, "see [key] now");
    allShow(`x${ANTHROPIC} y`, "x[key] y");
    allShow(`x\u200b${ANTHROPIC} y`, "x\u200b[key] y");
    allShow("plain text\twith\u200bmarks", "plain text\twith\u200bmarks");
  });

  test("a current key is hidden as before", () => {
    allShow(`key ${CURRENT} here`, "key [key] here", CURRENT);
  });

  test("every word start a hiding shape asks for comes right before `sk-` (where the second view puts its boundary)", () => {
    for (const source of API_KEY_MASK_PATTERN_SOURCES) {
      for (const after of source.split("\\b").slice(1)) assert.ok(after.startsWith("sk-"), source);
    }
  });
});

/** Made-up letters and digits, `length` of them. */
const filler = (length: number): string => "Hk4tNw8pRz2mXc6vBq9s".repeat(Math.ceil(length / 20)).slice(0, length);
/**
 * A made-up project-key shape whose body holds, between its parts, a word character, a left-out character
 * and `sk-` (each `inner` part follows such a run). Its body without the left-out characters is
 * `first` + `sk-` + each inner part, so its length decides whether it is a shape (20 or more).
 */
function bodyWithStarts(first: string, inner: readonly string[], glue = "​"): string {
  return ["sk", "proj", [first, ...inner].join(`${glue}sk-`)].join("-");
}
/** The body's length with the left-out characters left out. */
const bodyLength = (key: string): number => key.replace(/[​­\u001b]/g, "").length - "sk-proj-".length;
function scaling(label: string, measure: (scale: number) => number): void {
  const small = measure(1), large = measure(8), ratio = large / small;
  console.log(label + ' N=' + small.toFixed(3) + ' 8N=' + large.toFixed(3) + ' ratio=' + ratio.toFixed(3));
  assert.ok(ratio < 24, label + ' 8N/N=' + ratio.toFixed(3));
}
function minimum(run: () => void): number {
  run();
  const times: number[] = [];
  for (let i = 0; i < 5; i += 1) { const start = performance.now(); run(); times.push(performance.now() - start); }
  return Math.min(...times);
}


describe("SV-1: a body holding a word character, a left-out character and `sk-` is not split", () => {
  test("glued to a word so at its start too, and not a current key: all of it is hidden", () => {
    const key = bodyWithStarts("abc", [filler(14)]);
    assert.equal(bodyLength(key), 20, "the shortest project-key body");
    allShow(`x​${key} y`, `x​[key] y`);
    allShow(`x​${key} y`, `x​[key] y`, CURRENT);
  });

  test("just under and just over the shortest body: shown at 19 (no shape), hidden at 21", () => {
    const short = bodyWithStarts("abc", [filler(13)]);
    assert.equal(bodyLength(short), 19);
    allShow(`x​${short} y`, `x​${short} y`);
    const long = bodyWithStarts("abc", [filler(15)]);
    assert.equal(bodyLength(long), 21);
    allShow(`x​${long} y`, `x​[key] y`);
  });

  test("several such places inside the body, with different left-out characters: all of it is hidden", () => {
    const key = ["sk", "proj", `ab​sk-cd­sk-ef\u001bsk-${filler(10)}`].join("-");
    assert.equal(bodyLength(key), 25);
    allShow(`name\u001b${key}`, `name\u001b[key]`);
    allShow(`x\t${bodyWithStarts("a1", ["b2", "c3", "d4", filler(8)], "\t")} y`, "x\t[key] y");
  });

  test("an inner part long enough to be a shape itself: the whole key is one [key], its head is not left", () => {
    const key = bodyWithStarts("abc", [filler(34)]);
    allShow(`x​${key} y`, `x​[key] y`);
    assert.equal(hideKeys(`x​${key} y`, null).includes("abc"), false);
  });

  test("the same key after a space (no glue at its start): hidden as before", () => {
    allShow(`x ${bodyWithStarts("abc", [filler(14)])} y`, "x [key] y");
  });

  test("cost: many glue places in a long text stay within a loose bound", () => {
    scaling('SV', scale => {
      const run = 'a​sk-'.repeat(2_500 * scale);
      const quick = 'ab​sk-x '.repeat(2_500 * scale);
      const late = `a​sk-${'b'.repeat(30)} `.repeat(1_000 * scale);
      const text = `${run} ${quick}${late}`;
      return minimum(() => {
        const shown = hideKeys(text, null);
        const masked = maskAndHide(text, none, null);
        assert.equal(shown, `a​[key] ${quick}${late}`);
        assert.equal(masked, shown);
      });
    });
  });
});
