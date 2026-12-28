/**
 * shape-two-views (after cross-model review XR-1, codex-worker-3's find in fix-rest-xr-codex3-01): the
 * shared key-shape pass (text-safety keySpans, used by hideKeys, maskAndHide and hideKeysInStrings)
 * looked for key shapes only in the text with control and format characters left out. A word, then such
 * a character (U+200B, U+00AD, ESC, TAB, a line feed), then an OpenAI key shape was glued into one word
 * there, so the shape's word start (`\b`) was gone and the key was shown: the models list JSON, a failed
 * listing's message, GUI screen text and the report. The pass now also looks in a second view where each
 * such run between a word character and a key shape's `sk-` stands as a word boundary.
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
