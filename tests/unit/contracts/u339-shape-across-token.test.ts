/**
 * final-shape-token (codex-worker-4's report-runs finding): safeModelText masks first and hides key
 * shapes after (R-52). When the gateway turns a registered value inside a key shape into its token,
 * the key-shape search used to stop at the token, so the record kept `[key][token]tail`, or the
 * whole key around the token when the part before it was too short for a shape. Now a token counts
 * as one key character in that search: a key shape that runs across a token, or touches one, becomes
 * one `[key]` with the token. Tokens away from key shapes, and text without key shapes, stay.
 * Made-up values only; key-shaped text is assembled from parts.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { HIDDEN_KEY_MARKER, safeModelText } from "../../../src/contracts/index.js";
import type { MaskedText, MaskOutcome } from "../../../src/contracts/index.js";

const VALUE = ["made", "up", "VALUE", "0042"].join("-");
const TOKEN = "[[CODARYN_SECRET:00000000000000ab]]";
/** The gateway's exact match for one registered value. */
const gateway = (text: string): MaskOutcome => ({ ok: true, text: text.split(VALUE).join(TOKEN) as MaskedText });
const shown = (text: string): string | null => safeModelText(text, gateway);

const ANT = ["sk", "ant", "api03", ""].join("-");
const PROJ = ["sk", "proj", ""].join("-");
const TAIL = "Tail77889900QqRrSsTt";
const KEY = `${ANT}${"Zq9".repeat(12)}`;
const K = HIDDEN_KEY_MARKER;

describe("final-shape-token: a key shape across or next to a token is hidden with it", () => {
  test("RED: the part after the token (the key's tail) is hidden, not left after [key][token]", () => {
    assert.equal(shown(`s ${ANT}Ab12${VALUE}${TAIL} end`), `s ${K} end`);
  });

  test("RED: a part before the token too short for a shape no longer leaves the whole key around the token", () => {
    assert.equal(shown(`s ${ANT}${VALUE}${TAIL} end`), `s ${K} end`);
    assert.equal(shown(`${PROJ}Ab12Cd34${VALUE}Ef56Gh78Ij90Kl12Mn34`), K, "the OpenAI shape too");
  });

  test("RED: the piece before the token is not left when the shape after it matches (front[token][key])", () => {
    assert.equal(shown(`${ANT.slice(0, 9)}${VALUE}${KEY}`), K);
  });

  test("RED: a token touching a key shape before or after goes with it", () => {
    assert.equal(shown(`a ${VALUE}${KEY} b`), `a ${K} b`);
    assert.equal(shown(`a ${KEY}${VALUE} b`), `a ${K} b`);
  });

  test("a `\\bsk-` shape right after a token still starts there (the token is no word character)", () => {
    assert.equal(shown(`a ${VALUE}${PROJ}${"Ab12".repeat(8)} b`), `a ${K} b`);
    assert.equal(shown(`a ${VALUE}\n${PROJ}${"Ab12".repeat(8)} b`), `a ${K} b`);
  });

  test("RED: two tokens in one key, and a token across a LF inside the key, are one [key]", () => {
    assert.equal(shown(`${ANT}Ab12${VALUE}Mid99${VALUE}${TAIL}`), K);
    assert.equal(shown(`x ${ANT}Ab12\n${VALUE}${TAIL}\n. y`), `x ${K}\n. y`);
  });

  test("stays: a token alone, a token beside other text, a token apart from a key", () => {
    assert.equal(shown(`see ${VALUE} here`), `see ${TOKEN} here`);
    assert.equal(shown(`abc${VALUE}def`), `abc${TOKEN}def`);
    assert.equal(shown(`key ${KEY} and ${VALUE}`), `key ${K} and ${TOKEN}`);
    assert.equal(shown(`${VALUE} ${KEY}`), `${TOKEN} ${K}`);
    assert.equal(shown(`${ANT}${VALUE}`), `${ANT}${TOKEN}`, "the public head and a token are no key shape");
    assert.equal(shown(`${VALUE}\n\n${VALUE}`), `${TOKEN}\n\n${TOKEN}`);
  });

  test("stays: the word sk right before a token is no `sk-` prefix; a real key after it is still hidden", () => {
    assert.equal(shown(`sk${VALUE}run${KEY}`), `sk${TOKEN}run${K}`);
    assert.equal(shown(`'sk${VALUE}-${PROJ}${"Ab12".repeat(8)}`), `'sk${TOKEN}-${K}`);
    assert.equal(shown(`ask ${VALUE}${"x".repeat(40)}`), `ask ${TOKEN}${"x".repeat(40)}`);
  });

  test("stays: a key shape without tokens, as before", () => {
    assert.equal(shown(`key ${KEY} and it works`), `key ${K} and it works`);
    assert.equal(shown(`${KEY}\tb`), K);
  });
});
