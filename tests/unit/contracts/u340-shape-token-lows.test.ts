/**
 * shape-token-lows (final-shape-review-codex3-01 Low-1 and Low-2) on safeModelText's key-shape step.
 * - Low-2: a token used to count as one key character, so an OpenAI shape that is a shape only by
 *   its length (`sk-proj-` and 20, `sk-` and 32) was too short in the view when a registered value
 *   sat inside it, and the head and the pieces around the token stayed visible. A token now counts
 *   as TOKEN_SHAPE_CELLS key characters, the shortest value an env file registers.
 * - Low-1: the word `sk` right before a token is still no `sk-` prefix, and a real key after it is
 *   still hidden; the result is the guard's, found without looking again from each position.
 * Made-up values only; key-shaped text is assembled from parts.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { MIN_ENV_SECRET_LENGTH } from "../../../src/app/input/security/index.js";
import { HIDDEN_KEY_MARKER, TOKEN_SHAPE_CELLS, safeModelText } from "../../../src/contracts/index.js";
import type { MaskedText, MaskOutcome } from "../../../src/contracts/index.js";

const VALUE = ["made", "up", "VALUE", "0042"].join("-");
const TOKEN = "[[CODARYN_SECRET:00000000000000cd]]";
const gateway = (text: string): MaskOutcome => ({ ok: true, text: text.split(VALUE).join(TOKEN) as MaskedText });
const shown = (text: string): string | null => safeModelText(text, gateway);
const K = HIDDEN_KEY_MARKER;
const SK = ["s", "k"].join("");
const PROJ = `${SK}-proj-`;

describe("shape-token-lows Low-2: a token counts as the shortest registered value's length", () => {
  test("RED: an OpenAI project shape near its least length with a value inside is hidden, head and pieces too", () => {
    // 10 + the value + 4 key characters: a shape in the text (32 after the head), 15 in a one-cell view.
    assert.equal(shown(`say ${PROJ}Ab12Cd34Ef${VALUE}Gh56 done`), `say ${K} done`);
  });

  test("RED: the loose OpenAI shape (32 after `sk-`) with a value inside is hidden", () => {
    assert.equal(shown(`say ${SK}-Ab_12-Cd34Ef56Gh${VALUE}Ij_78-Kl done`), `say ${K} done`);
  });

  test("RED: a key head with a value right after it is a key shape, as the text itself was", () => {
    assert.equal(shown(`${SK}-ant-api03-${VALUE}`), K);
  });

  test("the cells are the app's least env-file value length (the two must not drift apart)", () => {
    assert.equal(TOKEN_SHAPE_CELLS, MIN_ENV_SECRET_LENGTH);
  });

  test("stays: a token alone or beside words, and a short head before a token, are no key shape", () => {
    assert.equal(shown(`see ${VALUE} here`), `see ${TOKEN} here`);
    assert.equal(shown(`abc${VALUE}def`), `abc${TOKEN}def`);
    assert.equal(shown(`${PROJ}${VALUE} x`), `${PROJ}${TOKEN} x`, "8 cells after `sk-proj-` are not 20");
    assert.equal(shown(`${SK}-${VALUE}${VALUE}${VALUE} x`), `${SK}-${TOKEN}${TOKEN}${TOKEN} x`, "24 cells after `sk-` are not 32");
  });
});

describe("shape-token-lows Low-1: the word sk before a token, found in one pass", () => {
  test("`sk` and tokens in a row stay as they are; a key after them is still hidden", () => {
    const run = `${SK}${VALUE}`.repeat(50);
    assert.equal(shown(run), `${SK}${TOKEN}`.repeat(50));
    assert.equal(shown(`${run} ${PROJ}${"Ab12".repeat(8)}`), `${`${SK}${TOKEN}`.repeat(50)} ${K}`);
    assert.equal(shown(`${SK}${VALUE}-ant-api03-${"Zq9".repeat(12)}`), `${SK}${TOKEN}-ant-api03-${"Zq9".repeat(12)}`, "no `sk-` made from the token");
  });
});
