/**
 * changes-held-key (cross-model review review-cli-held-key-codex06-08, HK-3): in a file's text that
 * `codaryn changes` shows, a current key (4 characters, a registered value of 10, 4 more) split by a line
 * break outside the value, with the value standing as the gateway's token, kept the key's characters across
 * the break (1 to 4, a split 1-character piece included), in the text and in --json.
 * - The kept-lines view (format.ts hideKeysKeepingLines) did not know tokens; it now takes a current key a
 *   record's token runs through (its first characters right before the token and its last right after, by
 *   recordPlaces's measures, keyAroundToken) in the view it already looks in: the unsafe characters, line
 *   feeds included, and the format characters left out. The key is hidden whole, each line's piece "[key]".
 * - recordPlaces (shownRecordText, shownRecordStrings: report, runs and the CLI's --json of changes on the
 *   other unit's branch) looked for those characters only right beside the token; it now also looks across
 *   the characters the kept-lines view leaves out, so both give the same rule.
 * Texts without a token, a break inside the registered value (no token then) and texts without a current key
 * are shown as before. Made-up values only; the gateway is the real one with a made-up registered value.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { ChangedFileView, ChangesOutput } from "../../../src/app/index.js";
import { hideKeysKeepingLines } from "../../../src/app/input/format.js";
import { runChanges } from "../../../src/cli/changes.js";
import type { MaskedText } from "../../../src/contracts/index.js";
import { shownRecordStrings, shownRecordText } from "../../../src/presentation/report-core.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";

const K = "[key]";
const INNER = ["Rt8s", "Lm2p", "Wx"].join("");
const HEAD = ["Hq", "3v"].join("");
const TAIL = ["Kd", "5n"].join("");
/** A made-up current key of 18 characters holding the registered value INNER. */
const KEY = [HEAD, INNER, TAIL].join("");
const gateway = createPrivacyGateway({ secrets: [INNER] });
const TOKEN = /\[\[CODARYN_SECRET:[0-9a-f]{16}\]\]/;

function mask(text: string): string {
  const masked = gateway.mask(text);
  assert.ok(masked.ok);
  return masked.text;
}

/** The file's added text: the key split by `separator` after `at` of its characters, masked as the app masks it. */
const fileText = (at: number, separator: string): string => mask(`a\nnote ${KEY.slice(0, at)}${separator}${KEY.slice(at)} end\nb\n`);

const masked = (text: string): MaskedText => text as MaskedText;

/** `codaryn changes` as text (the CLI path on this branch) for one file changed from "a\nb\n" to `after`. */
async function changesText(after: string): Promise<string> {
  const file: ChangedFileView = { path: masked("notes.md"), created: false, state: "as_run_left", before: masked("a\nb\n"), after: masked(after), unavailable: null };
  const output: ChangesOutput = { schemaVersion: 1, kind: "changes", runId: "run-1", exitCode: 0, masking: "current_secrets", files: [file] };
  const outcome = await runChanges({ argv: ["changes", "--workspace", "w", "--run", "run-1"], env: { OPENAI_API_KEY: KEY }, app: { changes: async () => ({ ok: true as const, output }) } });
  assert.ok("text" in outcome, JSON.stringify(outcome));
  return outcome.text;
}

const PLACES: readonly (readonly [string, number])[] = [
  ["in front", 1], ["in front", 2], ["in front", 3], ["right before the value", 4],
  ["right after the value", 14], ["at the end", 15], ["at the end", 16], ["at the end", 17],
];
const BREAKS: readonly (readonly [string, string])[] = [["LF", "\n"], ["CRLF", "\r\n"]];

describe("changes-held-key HK-3: a current key holding a token, split by a line break outside the value", () => {
  for (const [name, separator] of BREAKS) {
    for (const [where, at] of PLACES) {
      test(`RED: ${name} ${where} (after ${at}): no key character, each line's piece [key], lines kept; JSON helpers alike`, async () => {
        const text = fileText(at, separator);
        assert.match(text, TOKEN, "the gateway made the value a token");
        // The kept lines (the human text's view): the key whole, one [key] per line.
        const kept = hideKeysKeepingLines(text, KEY);
        assert.equal(kept, `a\nnote ${K}${separator}${K} end\nb\n`);
        assert.equal(kept.split("\n").length, text.split("\n").length);
        // The record helpers (report, runs, the CLI's --json on the other unit's branch): one [key].
        assert.equal(shownRecordText(text, KEY), `a\nnote ${K} end\nb\n`);
        assert.equal(shownRecordStrings({ after: text }, KEY).after, `a\nnote ${K} end\nb\n`);
        // The CLI's text on this branch: no key character, the file's lines.
        const shown = await changesText(text);
        assert.deepEqual(shown.split("\n").slice(2, 5), ["@@ -2,0 +2,2 @@", `+ note ${K}`, `+ ${K} end`]);
      });
    }
  }

  test("RED: a TAB or a zero-width space in those places is left out the same way (one line, one [key])", () => {
    for (const [separator, at] of [["\t", 2], ["​", 14], ["­", 16]] as const) {
      const text = fileText(at, separator);
      assert.equal(hideKeysKeepingLines(text, KEY), `a\nnote ${K} end\nb\n`, JSON.stringify(separator));
      assert.equal(shownRecordText(text, KEY), `a\nnote ${K} end\nb\n`, JSON.stringify(separator));
    }
  });

  test("RED: the key whole on one line beside its token is one [key] in the kept lines too", () => {
    const text = fileText(0, "");
    assert.match(text, TOKEN);
    assert.equal(hideKeysKeepingLines(text, KEY), `a\nnote ${K} end\nb\n`);
    assert.equal(shownRecordText(text, KEY), `a\nnote ${K} end\nb\n`, "as before");
  });
});

describe("changes-held-key: texts outside HK-3 are shown as before", () => {
  test("stays: a break inside the registered value (no token then): [key] per line in the kept lines, one [key] in the record helpers", () => {
    for (const [, separator] of BREAKS) {
      for (const at of [5, 9, 13]) {
        const text = fileText(at, separator);
        assert.doesNotMatch(text, TOKEN);
        assert.equal(hideKeysKeepingLines(text, KEY), `a\nnote ${K}${separator}${K} end\nb\n`);
        assert.equal(shownRecordText(text, KEY), `a\nnote ${K} end\nb\n`);
      }
    }
  });

  test("stays: tokens without a current key around them, and texts without a token or without a current key", () => {
    const token = mask(`x ${INNER} y`);
    const lines = `${token}\nplain ${HEAD}\n${TAIL} words\n`;
    assert.equal(hideKeysKeepingLines(lines, KEY), lines, "the key's ends on other lines, not beside the token");
    assert.equal(shownRecordText(lines, KEY), lines);
    assert.equal(hideKeysKeepingLines(token, null), token);
    assert.equal(shownRecordText(token, null), token);
    const split = `a ${KEY.slice(0, 9)}\n${KEY.slice(9)} b`;
    assert.equal(hideKeysKeepingLines(split, KEY), `a ${K}\n${K} b`, "a key split by a line break, no token");
    assert.equal(shownRecordText(split, KEY), `a ${K} b`, "no token: recordPlaces adds nothing, hideKeys's one [key] as before");
  });

  test("stays: a token with only the key's public head or too few characters beside it keeps its neighbours", () => {
    const token = mask(INNER);
    const head = ["sk", "proj", ""].join("-");
    const key = `${head}${INNER}${TAIL}`;
    assert.equal(hideKeysKeepingLines(`see ${head}\n${token}`, key), `see ${head}\n${token}`, "the public head alone is not taken");
    assert.equal(shownRecordText(`see ${head}\n${token}`, key), `see ${head}\n${token}`);
    assert.equal(hideKeysKeepingLines(`ab\n${token} words`, `ab${INNER}${TAIL}`), `ab\n${token} words`, "two characters are too few");
  });
});
