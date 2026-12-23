/**
 * models-text-mask (review echo-fixes-review-codex4-01 L-1; N-23(h), N-27 (c)): `codaryn models`
 * without --json hides a key shape split by a control character in a model id or a listed name, as
 * its JSON line does. Before, renderModels replaced the control character with "?" first (cleanText)
 * and only then masked the whole text, so a key shape split by TAB or LF was no longer one key and
 * was printed in pieces. A current key value split that way was already hidden, and stays hidden. An
 * output without keys is written as before (the replaced control characters included). Made values
 * only: the key shape is put together from parts; the lister is a stand-in.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { runModels } from "../../../src/cli/models.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const made = (length: number, step: number, start: number): string =>
  Array.from({ length }, (_, i) => ALPHABET[(i * step + start) % ALPHABET.length]).join("");
/** A made value of the Anthropic key shape, put together so the source holds no key-shaped text. */
const KEY_SHAPE = ["sk", "ant", "api03", made(48, 13, 1)].join("-");
const CURRENT = ["synthetic", "models", "text", made(10, 7, 2)].join("-");
const SEPARATORS: readonly (readonly [string, string])[] = [["TAB", "\t"], ["LF", "\n"], ["CR", "\r"], ["ESC", "\u001b"]];

const split = (value: string, separator: string): string => `${value.slice(0, 12)}${separator}${value.slice(12)}`;

/** Every 8-character piece of `value` found in `text`. */
function pieces(text: string, value: string): number {
  let found = 0;
  for (let i = 0; i + 8 <= value.length; i += 1) if (text.includes(value.slice(i, i + 8))) found += 1;
  return found;
}

/** `codaryn models` (text) with a stand-in lister that lists one model, `id` named `displayName`. */
async function modelsText(env: Record<string, string>, displayName = "model-a", id = "model-a"): Promise<string> {
  const outcome = await runModels({
    argv: ["models"],
    env,
    cwd: "D:/synthetic-models-text",
    readFile: async () => "",
    loadEnvFile: () => {},
    listModels: async () => ({ ok: true, models: [{ id, displayName, createdAt: null, maxInputTokens: null, maxOutputTokens: null }] }),
  });
  assert.ok("text" in outcome, JSON.stringify(outcome));
  return outcome.text;
}

describe("models (text): a key shape split by a control character is hidden", () => {
  for (const [name, separator] of SEPARATORS) {
    test(`in CODARYN_MODEL, split by ${name}: no piece, [key] in its place`, async () => {
      const text = await modelsText({ ANTHROPIC_API_KEY: CURRENT, CODARYN_MODEL: split(KEY_SHAPE, separator) });
      assert.deepEqual({ pieces: pieces(text, KEY_SHAPE), hidden: text.includes("[key]") }, { pieces: 0, hidden: true });
    });

    test(`in a listed name, split by ${name}: no piece, [key] in its place`, async () => {
      const text = await modelsText({ ANTHROPIC_API_KEY: CURRENT }, `Name ${split(KEY_SHAPE, separator)}`);
      assert.deepEqual({ pieces: pieces(text, KEY_SHAPE), hidden: text.includes("[key]") }, { pieces: 0, hidden: true });
    });

    test(`in a listed id, split by ${name}: no piece, [key] in its place`, async () => {
      const text = await modelsText({ ANTHROPIC_API_KEY: CURRENT }, "Name", `id-${split(KEY_SHAPE, separator)}`);
      assert.deepEqual({ pieces: pieces(text, KEY_SHAPE), hidden: text.includes("[key]") }, { pieces: 0, hidden: true });
    });

    test(`the current key in CODARYN_MODEL, split by ${name}, stays hidden`, async () => {
      const text = await modelsText({ ANTHROPIC_API_KEY: CURRENT, CODARYN_MODEL: split(CURRENT, separator) });
      assert.equal(pieces(text, CURRENT), 0);
    });
  }
});

describe("models (text): an output without keys is written as before", () => {
  test("control characters in a name and an id are still replaced by ?; other text is kept", async () => {
    const text = await modelsText({ ANTHROPIC_API_KEY: CURRENT, CODARYN_MODEL: "model-\tb\u200b-한글" }, "Name\twith\nlines é");
    assert.equal(text.includes("Name?with?lines é"), true, text);
    assert.equal(text.includes("model-?b\u200b-한글"), true, text);
    assert.equal(text.includes("[key]"), false, text);
  });
});
