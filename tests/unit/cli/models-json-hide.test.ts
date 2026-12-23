/**
 * echo-fixes D2 (review echo-sweep-codex3-01): `codaryn models --json` and the app's listModels hide
 * keys and registered values in each string before the JSON is written (N-27 (c); cli-contract
 * "the output's names and ids ... key values and values from the variables file are hidden").
 * Before, both masked the JSON text: a key in CODARYN_MODEL split by an invisible character was
 * written as `\u200b` and no longer matched, and a registered value with non-ASCII text was written
 * as `\uXXXX` escapes and was not scrubbed. The text output (cleanText, scrub, hideKeys) was right.
 * An output without keys is written as before. Made values only; the lister is a stand-in.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createCodarynApp } from "../../../src/app/index.js";
import type { AppEnvironment, AppHooks } from "../../../src/app/index.js";
import { runModels } from "../../../src/cli/models.js";
import { jsonLine } from "../../../src/presentation/json.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const made = (length: number, step: number, start: number): string =>
  Array.from({ length }, (_, i) => ALPHABET[(i * step + start) % ALPHABET.length]).join("");
/** A made value of the Anthropic key shape, put together so the source holds no key-shaped text. */
const KEY_SHAPE = ["sk", "ant", "api03", made(48, 13, 1)].join("-");
const SPLIT = `${KEY_SHAPE.slice(0, 12)}\u200b${KEY_SHAPE.slice(12)}`;
/** A made value of the OpenAI project-key shape: the Anthropic lister refuses only its own shape. */
const OPENAI_SHAPE = ["sk", "proj", made(40, 17, 5)].join("-");
const OPENAI_SPLIT = `${OPENAI_SHAPE.slice(0, 10)}​${OPENAI_SHAPE.slice(10)}`;
const CURRENT = ["synthetic", "echo", "models", "value"].join("-");
const REGISTERED = `토큰-${made(14, 29, 3)}-값`;
const REGISTERED_ENV = "ECHO_TEAM_TOKEN";

type Listing = NonNullable<AppHooks["listModels"]>;
const listed = (displayName: string) =>
  ({ ok: true, models: [{ id: "model-a", displayName, createdAt: null, maxInputTokens: null, maxOutputTokens: null }] }) as const;
const list = (displayName = "model-a"): Listing => async () => listed(displayName);

/** Every 8-character piece of `value` found in `text`. */
function pieces(text: string, value: string): number {
  let found = 0;
  for (let i = 0; i + 8 <= value.length; i += 1) if (text.includes(value.slice(i, i + 8))) found += 1;
  return found;
}

async function cliModels(env: Record<string, string>, json: boolean, vars: Record<string, string> | null = null, displayName = "model-a"): Promise<string> {
  const argv = ["models", ...(json ? ["--json"] : []), ...(vars === null ? [] : ["--vars-file", "made.env"])];
  const outcome = await runModels({
    argv,
    env,
    cwd: "D:/synthetic-echo-models",
    readFile: async () => (vars === null ? "" : Object.entries(vars).map(([name, value]) => `${name}=${value}`).join("\n")),
    loadEnvFile: () => {
      Object.assign(env, vars ?? {});
    },
    listModels: list(displayName),
  });
  assert.ok("text" in outcome, JSON.stringify(outcome));
  return outcome.text;
}

function appEnvironment(env: Record<string, string>): AppEnvironment {
  return {
    env, cwd: "D:/synthetic-echo-models", platform: "win32", homeDir: null,
    nodeVersion: "26.0.0", installDir: null, osLocale: null,
    readFile: async () => { throw new Error("unexpected synthetic read"); },
    isDirectory: async () => false, isFile: async () => false,
    readVarsFile: () => { throw new Error("unexpected synthetic vars reader"); },
    clock: { now: () => 0 }, randomBytes: (size) => new Uint8Array(size),
  };
}

describe("D2: models --json hides each string before the JSON is written", () => {
  test("a key in CODARYN_MODEL split by U+200B: no piece in the JSON, as in the text", async () => {
    const json = await cliModels({ ANTHROPIC_API_KEY: CURRENT, CODARYN_MODEL: SPLIT }, true);
    const text = await cliModels({ ANTHROPIC_API_KEY: CURRENT, CODARYN_MODEL: SPLIT }, false);
    assert.equal(pieces(text, KEY_SHAPE), 0);
    assert.equal(pieces(json, KEY_SHAPE), 0);
    assert.equal(pieces(JSON.stringify(JSON.parse(json)), KEY_SHAPE), 0);
  });

  // S-4: a value --vars-file sets is a secret (the CODARYN settings, CODARYN_MODEL among them, are
  // not); in models it can reach the output only in the lister's text, as U332's closed-word case.
  test("a registered value with non-ASCII text in a listed name: [secret] in the JSON, as in the text", async () => {
    const vars = { [REGISTERED_ENV]: REGISTERED };
    const json = await cliModels({ ANTHROPIC_API_KEY: CURRENT }, true, vars, `Name ${REGISTERED}`);
    const text = await cliModels({ ANTHROPIC_API_KEY: CURRENT }, false, { ...vars }, `Name ${REGISTERED}`);
    assert.equal(pieces(text, REGISTERED), 0);
    const output = JSON.parse(json) as { models: { displayName: string }[] };
    assert.equal(output.models[0]?.displayName, "Name [secret]");
    assert.equal(pieces(JSON.stringify(output), REGISTERED), 0);
  });

  test("an output without keys is written as before", async () => {
    const json = await cliModels({ ANTHROPIC_API_KEY: CURRENT, CODARYN_MODEL: "model-ü-한글" }, true);
    assert.equal(json, jsonLine(JSON.parse(json)));
    assert.equal(json.includes("model-\\u00fc-\\ud55c\\uae00"), true);
  });
});

describe("D2: the app's listModels hides each string", () => {
  test("a key in CODARYN_MODEL split by U+200B: no piece in the output", async () => {
    const app = createCodarynApp(appEnvironment({ ANTHROPIC_API_KEY: CURRENT, CODARYN_MODEL: SPLIT }), { listModels: list() });
    const result = await app.listModels({ provider: "anthropic", configPath: null, varsFile: null });
    assert.ok(result.ok, JSON.stringify(result));
    assert.equal(pieces(JSON.stringify(result.output), KEY_SHAPE), 0);
  });

  test("a display name with a split OpenAI key shape from the Anthropic lister: no piece in the output", async () => {
    const app = createCodarynApp(appEnvironment({ ANTHROPIC_API_KEY: CURRENT }), { listModels: list(`Name ${OPENAI_SPLIT}`) });
    const result = await app.listModels({ provider: "anthropic", configPath: null, varsFile: null });
    assert.ok(result.ok, JSON.stringify(result));
    assert.equal(pieces(JSON.stringify(result.output), OPENAI_SHAPE), 0);
  });
});
