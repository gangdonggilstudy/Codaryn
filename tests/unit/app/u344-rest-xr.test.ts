/**
 * rest-xr (cross-model review xmodel-rest-review-codex06-06, XR-1 to XR-3):
 * - XR-1: the kept-lines view of `codaryn changes` (format.ts hideKeysKeepingLines) looked for key shapes
 *   only in the text with the unsafe and the format characters left out. A word, a format character and
 *   then a key shape split by a line break: there the word and the key shape were glued, the shape lost
 *   its word start (`\b`) and was not found, and each shown line was too short a piece for the last step.
 *   It now looks in both views hideKeysAcrossControls uses (SHAPE_VIEWS) and joins the spans.
 * - XR-2: a failed model listing's message had only the registered values (the chosen provider's key and
 *   the variables file's new values) scrubbed; another provider's current key and key shapes went out in
 *   the CLI's JSON error and the app's models() error. It is now masked as the listed output is: the
 *   registered values, every current key and the key shapes found in one pass (maskAndHide).
 * - XR-3: the kept-lines view gave both code units of a character outside the BMP its start, so a current
 *   key ending in one left the low surrogate after "[key]". Each code unit now has its own place.
 * Texts without such a case are shown as before. Made-up values only; key-shaped text is assembled from
 * parts; the lister is a stand-in, so no request leaves the process.
 */

import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, test } from "node:test";

import type { ChangedFileView, ChangesOutput } from "../../../src/app/index.js";
import { createCodarynApp } from "../../../src/app/index.js";
import { hideKeysAcrossControls, hideKeysKeepingLines } from "../../../src/app/input/format.js";
import { runChanges } from "../../../src/cli/changes.js";
import { renderOutcome } from "../../../src/cli/guard.js";
import { runModels } from "../../../src/cli/models.js";
import { ANTHROPIC_API_KEY_ENV, OPENAI_API_KEY_ENV } from "../../../src/contracts/index.js";
import type { ListAnthropicModels, MaskedText } from "../../../src/contracts/index.js";
import { appEnvironment, tempDir } from "./support.js";

const K = "[key]";
const ZWSP = "​";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const made = (length: number, step: number, start: number): string => Array.from({ length }, (_, i) => ALPHABET[(i * step + start) % ALPHABET.length]).join("");
/** The made characters of each shape after its prefix: no 8-character piece of them may be printed. */
const OPENAI_SECRET = made(48, 11, 5);
const OPENAI_SHAPE = ["sk", "proj", OPENAI_SECRET].join("-");
const LEGACY_SECRET = made(48, 13, 1);
const LEGACY_SHAPE = ["sk", LEGACY_SECRET].join("-");
const ANTHROPIC_SECRET = made(40, 7, 3);
const ANTHROPIC_SHAPE = ["sk", "ant", "api03", ANTHROPIC_SECRET].join("-");

/** Every 8-character piece of `value` found in `text`. */
function pieces(text: string, value: string): number {
  let found = 0;
  for (let i = 0; i + 8 <= value.length; i += 1) if (text.includes(value.slice(i, i + 8))) found += 1;
  return found;
}

/** A code unit of a surrogate pair standing alone (not valid Unicode). */
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

const masked = (text: string): MaskedText => text as MaskedText;

/** `codaryn changes` as text for one file the run changed from "a\nb\n" to `after`, with `key` as the current key. */
async function changesText(after: string, key: string): Promise<string> {
  const file: ChangedFileView = { path: masked("notes.md"), created: false, state: "as_run_left", before: masked("a\nb\n"), after: masked(after), unavailable: null };
  const output: ChangesOutput = { schemaVersion: 1, kind: "changes", runId: "run-1", exitCode: 0, masking: "current_secrets", files: [file] };
  const outcome = await runChanges({ argv: ["changes", "--workspace", "w", "--run", "run-1"], env: { [ANTHROPIC_API_KEY_ENV]: key }, app: { changes: async () => ({ ok: true as const, output }) } });
  assert.ok("text" in outcome, JSON.stringify(outcome));
  return outcome.text;
}

/** A current key that is not key-shaped. */
const CURRENT = ["synthetic", "rest", "xr", made(10, 7, 2)].join("-");

describe("rest-xr XR-1: a word, a format character and a key shape split by a line break, in the kept lines", () => {
  for (const [name, shape, secret] of [
    ["OpenAI project", OPENAI_SHAPE, OPENAI_SECRET],
    ["legacy OpenAI", LEGACY_SHAPE, LEGACY_SECRET],
  ] as const) {
    test(`RED: ${name} shape: no piece, one [key] per line, the lines kept`, () => {
      const text = `a\nword${ZWSP}${shape.slice(0, 20)}\n${shape.slice(20)} end\nb`;
      const shown = hideKeysKeepingLines(text, null);
      assert.equal(shown, `a\nword${ZWSP}${K}\n${K} end\nb`);
      assert.equal(shown.split("\n").length, text.split("\n").length);
      assert.equal(pieces(shown, secret), 0);
    });
  }

  test("RED: changes (text) shows no piece and keeps the file's lines", async () => {
    const shown = await changesText(`a\nword${ZWSP}${OPENAI_SHAPE.slice(0, 20)}\n${OPENAI_SHAPE.slice(20)} end\nb\n`, CURRENT);
    assert.equal(pieces(shown, OPENAI_SECRET), 0, shown);
    const region = shown.split("\n").slice(2);
    assert.equal(region[0], "@@ -2,0 +2,2 @@");
    assert.equal(region.filter((line) => line.startsWith("+ ")).length, 2);
    assert.match(region[2] ?? "", /^\+ \[key\] end$/);
  });

  test("stays: shapes without a format character, a format character inside a shape, current keys, touching spans", () => {
    assert.equal(hideKeysKeepingLines(`x ${OPENAI_SHAPE} y`, null), `x ${K} y`);
    assert.equal(hideKeysKeepingLines(`x ${OPENAI_SHAPE.slice(0, 20)}\n${OPENAI_SHAPE.slice(20)} y`, null), `x ${K}\n${K} y`);
    assert.equal(hideKeysKeepingLines(`x ${ANTHROPIC_SHAPE.slice(0, 20)}${ZWSP}\n${ANTHROPIC_SHAPE.slice(20)} y`, null), `x ${K}\n${K} y`);
    assert.equal(hideKeysKeepingLines(`word${ZWSP}${ANTHROPIC_SHAPE} y`, null), `word${ZWSP}${K} y`);
    assert.equal(hideKeysKeepingLines(`x ${CURRENT.slice(0, 9)}\n${CURRENT.slice(9)} y`, CURRENT), `x ${K}\n${K} y`);
    assert.equal(hideKeysKeepingLines(`${CURRENT}${CURRENT}`, CURRENT), K, "touching spans are one there, as before");
    assert.equal(hideKeysKeepingLines(`plain${ZWSP} text\nwith lines`, CURRENT), `plain${ZWSP} text\nwith lines`);
  });
});

/** Not key-shaped; the chosen provider's key (registered: scrubbed as before). */
const CHOSEN_KEY = "fake-chosen-key-value-0344";
/** Not key-shaped; another provider's current key (not registered for the listing). */
const OTHER_KEY = "fake-other-provider-key-0344";

function failingLister(message: string): ListAnthropicModels {
  return async () => ({ ok: false, kind: "api_error", message, httpStatus: 500, retryable: true });
}

/** The name a variables file sets in the RX-1 tests (a plain variable, not a key variable). */
const VARS_NAME = "CODARYN_U344_PLAIN";

/** A variables file in `base` that sets VARS_NAME to `value`; its path. */
async function varsFile(base: string, value: string): Promise<string> {
  const file = path.join(base, "vars.env");
  await writeFile(file, `${VARS_NAME}=${value}\n`, "utf8");
  return file;
}

/** The CLI's JSON error of a failed listing; with `vars`, a variables file sets VARS_NAME to it (registered). */
async function cliFailure(message: string, vars?: string): Promise<Record<string, unknown>> {
  const base = await tempDir("codaryn-unit-u344-");
  const env: Record<string, string> = { [ANTHROPIC_API_KEY_ENV]: CHOSEN_KEY, [OPENAI_API_KEY_ENV]: OTHER_KEY };
  const file = vars === undefined ? null : await varsFile(base, vars);
  const outcome = await runModels({
    argv: ["models", "--json", ...(file === null ? [] : ["--vars-file", file])],
    env,
    cwd: base,
    readFile: (name) => readFile(name, "utf8"),
    loadEnvFile: () => {
      if (vars === undefined) throw new Error("no variables file in this test");
      env[VARS_NAME] = vars;
    },
    listModels: failingLister(message),
  });
  assert.ok("output" in outcome && outcome.output.kind === "error", JSON.stringify(outcome));
  return JSON.parse(renderOutcome(outcome)) as Record<string, unknown>;
}

/** The app's models() error of a failed listing; with `vars`, a variables file sets VARS_NAME to it (registered). */
async function appFailure(message: string, vars?: string): Promise<Record<string, unknown>> {
  const base = await tempDir("codaryn-unit-u344-");
  const config = path.join(base, "config.json");
  await writeFile(config, `${JSON.stringify({ schemaVersion: 1, model: "fake-model-a" }, null, 2)}\n`, "utf8");
  const file = vars === undefined ? null : await varsFile(base, vars);
  const app = createCodarynApp(await appEnvironment(base, { env: { [ANTHROPIC_API_KEY_ENV]: CHOSEN_KEY, [OPENAI_API_KEY_ENV]: OTHER_KEY } }), { listModels: failingLister(message) });
  const failed = await app.listModels({ provider: "anthropic", configPath: config, varsFile: file });
  if (failed.ok) assert.fail(JSON.stringify(failed));
  return { ...failed.error };
}

const PREFIX = "the model list request failed (api_error): ";
const SUFFIX = "; nothing was written";

describe("rest-xr XR-2: a failed listing's message is masked as the listed output is", () => {
  const message = `HTTP 500 for ${OTHER_KEY}, echoed ${OPENAI_SHAPE} and ${ANTHROPIC_SHAPE}`;
  const expected = `${PREFIX}HTTP 500 for ${K}, echoed ${K} and ${K}${SUFFIX}`;

  test("RED: the CLI's JSON error hides another provider's current key and the key shapes; code and facts stay", async () => {
    const output = await cliFailure(message);
    assert.equal(output.message, expected);
    assert.deepEqual([output.code, output.category, output.retryable, output.exitCode], ["model_list_failed", "environment", true, 8]);
    const printed = JSON.stringify(output);
    assert.deepEqual([printed.includes(OTHER_KEY), pieces(printed, OPENAI_SECRET), pieces(printed, ANTHROPIC_SECRET)], [false, 0, 0]);
  });

  test("RED: the app's models() error hides them the same way", async () => {
    const error = await appFailure(message);
    assert.equal(error.message, expected);
    assert.deepEqual([error.code, error.category, error.retryable], ["model_list_failed", "environment", true]);
  });

  test("RED: a key shape split by a control character is one [key], not a cleaned-up piece", async () => {
    const split = `${OPENAI_SHAPE.slice(0, 24)}\u0007${OPENAI_SHAPE.slice(24)}`;
    assert.equal((await cliFailure(`bad ${split} done`)).message, `${PREFIX}bad ${K} done${SUFFIX}`);
  });

  test("stays: no key in the message (control characters replaced), and the chosen key as [secret]", async () => {
    assert.equal((await cliFailure("HTTP 500 upstream\u0007 error")).message, `${PREFIX}HTTP 500 upstream? error${SUFFIX}`);
    assert.equal((await cliFailure(`HTTP 500 for ${CHOSEN_KEY}`)).message, `${PREFIX}HTTP 500 for [secret]${SUFFIX}`);
    assert.equal((await appFailure(`HTTP 500 for ${CHOSEN_KEY}`)).message, `${PREFIX}HTTP 500 for [secret]${SUFFIX}`);
  });
});

/** A plain registered value (a variables file's, not a key) with a `?` in it; 16 characters. */
const QUESTION_VALUE = "plain?value-0344";
/** The provider's text holds it with a control character where the `?` is; cleaning the text completes it. */
const WITH_CONTROL = QUESTION_VALUE.replace("?", "\u0007");

describe("rest-xr RX-1 (review review-rest-xr-codex06-09): masked again after the control characters are replaced", () => {
  test("RED: a registered value with `?`, held with a control character there, is [secret] in the CLI's and the app's error alike", async () => {
    const message = `rejected ${WITH_CONTROL} here`;
    const expected = `${PREFIX}rejected [secret] here${SUFFIX}`;
    const cli = await cliFailure(message, QUESTION_VALUE);
    const app = await appFailure(message, QUESTION_VALUE);
    assert.equal(cli.message, expected);
    assert.equal(app.message, cli.message);
    assert.equal(JSON.stringify([cli, app]).includes(QUESTION_VALUE), false);
  });

  test("RED: with another provider's key, a key shape and the chosen key too: each mark once and unchanged, the same in both", async () => {
    const message = `for ${OTHER_KEY} (${CHOSEN_KEY}) echoed ${OPENAI_SHAPE}, then ${WITH_CONTROL}.`;
    const expected = `${PREFIX}for ${K} ([secret]) echoed ${K}, then [secret].${SUFFIX}`;
    const cli = await cliFailure(message, QUESTION_VALUE);
    assert.equal(cli.message, expected);
    assert.equal((await appFailure(message, QUESTION_VALUE)).message, expected);
  });

  test("stays: the registered value as written is [secret], and without it a control character is still `?`", async () => {
    assert.equal((await cliFailure(`rejected ${QUESTION_VALUE} here`, QUESTION_VALUE)).message, `${PREFIX}rejected [secret] here${SUFFIX}`);
    assert.equal((await cliFailure(`rejected ${WITH_CONTROL} here`)).message, `${PREFIX}rejected ${QUESTION_VALUE} here${SUFFIX}`, "not registered: as before");
    assert.equal((await appFailure("HTTP 500 upstream\u0007 error", QUESTION_VALUE)).message, `${PREFIX}HTTP 500 upstream? error${SUFFIX}`);
  });
});

/** A made current key ending in a character outside the BMP (two code units). */
const ASTRAL_KEY = `${made(14, 5, 9)}\u{1F600}`;

describe("rest-xr XR-3: a current key ending in a character outside the BMP", () => {
  test("RED: the kept-lines view hides it whole, also split by a line break", () => {
    assert.equal(hideKeysKeepingLines(`a ${ASTRAL_KEY} b`, ASTRAL_KEY), `a ${K} b`);
    assert.equal(hideKeysKeepingLines(`a ${ASTRAL_KEY.slice(0, 6)}\n${ASTRAL_KEY.slice(6)} b`, ASTRAL_KEY), `a ${K}\n${K} b`);
  });

  test("RED: changes (text) shows [key] and no piece of a surrogate pair", async () => {
    const shown = await changesText(`a\nx ${ASTRAL_KEY} y\nb\n`, ASTRAL_KEY);
    assert.equal(shown.split("\n").slice(2, 4).join("\n"), "@@ -2,0 +2,1 @@\n+ x [key] y");
    assert.equal(LONE_SURROGATE.test(shown), false);
  });

  test("stays: characters outside the BMP elsewhere, and hideKeysAcrossControls", () => {
    assert.equal(hideKeysKeepingLines(`\u{1F600} ${CURRENT} \u{1F600}`, CURRENT), `\u{1F600} ${K} \u{1F600}`);
    assert.equal(hideKeysKeepingLines(`\u{1F600}${ASTRAL_KEY.slice(0, -2)}x`, ASTRAL_KEY), `\u{1F600}${ASTRAL_KEY.slice(0, -2)}x`);
    assert.equal(hideKeysAcrossControls(`\u{1F600} ${OPENAI_SHAPE}\u{1F600} \t${ANTHROPIC_SHAPE}`), `\u{1F600} ${K}\u{1F600} \t${K}`);
  });
});
