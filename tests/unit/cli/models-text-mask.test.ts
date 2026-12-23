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

// models-mask-order (review models-text-mask-review-codex3-01 L1, L2): a registered value (the
// variables file, not a CODARYN setting) or a current key value with a key-shaped part and a character
// a key does not have (`.`, `!`). When the key shape was hidden first, the whole value could no longer
// be found and the rest of it was printed. Each value is now masked whole first, as in the JSON line.
const SHAPE_PART = ["sk", "ant", made(12, 7, 3)].join("-");
const REGISTERED_BEFORE = `${made(12, 5, 9)}.${SHAPE_PART}`;
const REGISTERED_AFTER = `${SHAPE_PART}!${made(12, 3, 4)}`;
const MIXED_KEY = `${SHAPE_PART}.${made(12, 9, 6)}`;
const REGISTERED_PLAIN = made(24, 5, 2);
const TOKEN_ENV = "MODELS_TEAM_TOKEN";

/**
 * `codaryn models` (text) with a stand-in lister. `vars` is what the variables file sets (given with
 * --vars-file); with `ask`, a config file is given and the terminal question is answered with Enter.
 */
async function modelsRun(
  env: Record<string, string>,
  models: readonly { readonly id: string; readonly displayName: string }[],
  vars: Record<string, string> = {},
  ask = false,
): Promise<{ readonly text: string; readonly question: string | null }> {
  const asked: string[] = [];
  const outcome = await runModels({
    argv: ["models", ...(Object.keys(vars).length > 0 ? ["--vars-file", "vars.env"] : []), ...(ask ? ["--config", "config.json"] : [])],
    env,
    cwd: "D:/synthetic-models-text",
    readFile: async (file: string) => (file.endsWith("config.json") ? `{ "schemaVersion": 1 }\n` : ""),
    loadEnvFile: () => {
      Object.assign(env, vars);
    },
    listModels: async () => ({ ok: true, models: models.map((model) => ({ ...model, createdAt: null, maxInputTokens: null, maxOutputTokens: null })) }),
    ...(ask
      ? {
          ask: async (question: string) => {
            asked.push(question);
            return null;
          },
        }
      : {}),
  });
  assert.ok("text" in outcome, JSON.stringify(outcome));
  return { text: outcome.text, question: asked[0] ?? null };
}

describe("models (text): a registered value or the current key with a key-shaped part is hidden whole", () => {
  test("a registered value with a word and a dot before a key shape, in a listed name: [secret], no piece", async () => {
    const { text } = await modelsRun({ ANTHROPIC_API_KEY: CURRENT }, [{ id: "model-a", displayName: `Team ${REGISTERED_BEFORE}` }], { [TOKEN_ENV]: REGISTERED_BEFORE });
    assert.deepEqual({ pieces: pieces(text, REGISTERED_BEFORE), shown: text.includes("Team [secret]") }, { pieces: 0, shown: true }, text);
  });

  test("a registered value with ! and a word after a key shape, in CODARYN_MODEL: [secret], no piece", async () => {
    const { text } = await modelsRun({ ANTHROPIC_API_KEY: CURRENT, CODARYN_MODEL: `m-${REGISTERED_AFTER}` }, [{ id: "model-a", displayName: "model-a" }], { [TOKEN_ENV]: REGISTERED_AFTER });
    assert.deepEqual({ pieces: pieces(text, REGISTERED_AFTER), shown: text.includes(": m-[secret] ") }, { pieces: 0, shown: true }, text);
  });

  test("the current key with a dot and a word after a key shape, in CODARYN_MODEL: no piece", async () => {
    const { text } = await modelsRun({ ANTHROPIC_API_KEY: MIXED_KEY, CODARYN_MODEL: MIXED_KEY }, [{ id: "model-a", displayName: "model-a" }]);
    assert.equal(pieces(text, MIXED_KEY), 0, text);
  });

  test("the current key with a dot and a word after a key shape, in a listed id: no piece", async () => {
    const { text } = await modelsRun({ ANTHROPIC_API_KEY: MIXED_KEY }, [{ id: `id-${MIXED_KEY}`, displayName: "Name" }]);
    assert.equal(pieces(text, MIXED_KEY), 0, text);
  });

  test("a registered value that is a key shape as a whole: [secret], as in the JSON line", async () => {
    const { text } = await modelsRun({ ANTHROPIC_API_KEY: CURRENT }, [{ id: "model-a", displayName: `Team ${KEY_SHAPE}` }], { [TOKEN_ENV]: KEY_SHAPE });
    assert.deepEqual({ pieces: pieces(text, KEY_SHAPE), shown: text.includes("Team [secret]"), key: text.includes("[key]") }, { pieces: 0, shown: true, key: false }, text);
  });

  test("the terminal question's table hides a registered value the same way", async () => {
    const { question } = await modelsRun({ ANTHROPIC_API_KEY: CURRENT }, [{ id: "model-a", displayName: `Team ${REGISTERED_BEFORE}` }], { [TOKEN_ENV]: REGISTERED_BEFORE }, true);
    assert.notEqual(question, null);
    assert.deepEqual({ pieces: pieces(question ?? "", REGISTERED_BEFORE), shown: (question ?? "").includes("Team [secret]") }, { pieces: 0, shown: true }, question ?? "");
  });
});

describe("models (text): the table is measured on the masked values", () => {
  /** The header and the rows of the table (after the count line and the blank line). */
  const tableOf = (text: string, rows: number): string[] => text.split("\n").slice(2, 3 + rows);

  test("rows with a registered value and the current key keep the columns of the other rows", async () => {
    const models = [
      { id: "model-a", displayName: `N ${REGISTERED_PLAIN}` },
      { id: "model-b", displayName: `N ${CURRENT}` },
      { id: "model-c", displayName: "Short" },
    ];
    const { text } = await modelsRun({ ANTHROPIC_API_KEY: CURRENT }, models, { [TOKEN_ENV]: REGISTERED_PLAIN });
    const table = tableOf(text, models.length);
    // cli-lows (models review L3): the header and one row per model, so the widths below are compared.
    assert.equal(table.filter((line) => line.length > 0).length, models.length + 1, text);
    assert.deepEqual(table.map((line) => line.length), table.map(() => table[0]?.length), text);
  });

  test("the terminal question's table too", async () => {
    const models = [
      { id: "model-a", displayName: `N ${REGISTERED_PLAIN}` },
      { id: "model-b", displayName: "Short" },
    ];
    const { question } = await modelsRun({ ANTHROPIC_API_KEY: CURRENT }, models, { [TOKEN_ENV]: REGISTERED_PLAIN }, true);
    // cli-lows (models review L3): the question was asked, its table has the header and one row per
    // model, and the registered value is [secret] in it (an empty table would pass the widths alone).
    assert.notEqual(question, null);
    const table = tableOf(question ?? "", models.length);
    assert.equal(table.filter((line) => line.length > 0).length, models.length + 1, question ?? "");
    assert.ok((question ?? "").includes("[secret]"), question ?? "");
    assert.deepEqual(table.map((line) => line.length), table.map(() => table[0]?.length), question ?? "");
  });
});

// cli-lows (models review L4): the tests above with MIXED_KEY use ANTHROPIC_API_KEY, the anthropic
// listing's own key (secrets[0]), so scrub hides it. Another provider's key with a key-shaped part and a
// character a key does not have is not a secret of the listing; only the current key step hides it.
describe("models (text): another provider's key with a key-shaped part is hidden by the current key step", () => {
  const OTHER_MIXED = `${SHAPE_PART}.${made(12, 11, 8)}`;

  test("in a listed id, with the anthropic provider: no piece", async () => {
    const { text } = await modelsRun({ ANTHROPIC_API_KEY: CURRENT, OPENAI_API_KEY: OTHER_MIXED }, [{ id: `id-${OTHER_MIXED}`, displayName: "Name" }]);
    assert.equal(pieces(text, OTHER_MIXED), 0, text);
    assert.ok(text.includes("[key]"), text);
  });

  test("in a listed name, in the terminal question's table: no piece", async () => {
    const { question } = await modelsRun({ ANTHROPIC_API_KEY: CURRENT, OPENAI_API_KEY: OTHER_MIXED }, [{ id: "model-a", displayName: `Team ${OTHER_MIXED}` }], {}, true);
    assert.notEqual(question, null);
    assert.equal(pieces(question ?? "", OTHER_MIXED), 0, question ?? "");
  });
});
