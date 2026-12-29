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
import { Worker } from "node:worker_threads";

import type { ChangedFileView, ChangesOutput } from "../../../src/app/index.js";
import { hideKeysKeepingLines, keyAroundToken } from "../../../src/app/input/format.js";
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

// changes-held-key review (review-changes-held-key-codex06-16): CH-1, CH-2.
/** Made-up current keys holding INNER with a character the kept lines leave out inside them: a TAB in the front, a zero-width space at the end. */
const KEY_TAB = ["Hq", "\t", "3v", INNER, TAIL].join("");
const KEY_FORMAT = [HEAD, INNER, "Kd", "​", "5n"].join("");

describe("changes-held-key CH-1: a current key holding a left-out character, split again by a line break beside its token", () => {
  for (const [label, key] of [["a TAB in its front", KEY_TAB], ["a zero-width space in its end", KEY_FORMAT]] as const) {
    const value = key.indexOf(INNER);
    // Every break place outside the registered value: in the front, right before and after the value, in the end.
    const places = [...Array.from({ length: value }, (_, i) => i + 1), ...Array.from({ length: key.length - value - INNER.length }, (_, i) => value + INNER.length + i)];
    for (const [name, separator] of BREAKS) {
      test(`RED: ${label}, ${name}: the record helpers hide the key whole as the kept lines do, at every break place`, () => {
        for (const at of places) {
          const text = mask(`a\nnote ${key.slice(0, at)}${separator}${key.slice(at)} end\nb\n`);
          assert.match(text, TOKEN, `the gateway made the value a token (break after ${at})`);
          assert.equal(hideKeysKeepingLines(text, key), `a\nnote ${K}${separator}${K} end\nb\n`, `kept lines, break after ${at}`);
          assert.equal(shownRecordText(text, key), `a\nnote ${K} end\nb\n`, `shownRecordText, break after ${at}`);
          assert.equal(shownRecordStrings({ after: text }, key).after, `a\nnote ${K} end\nb\n`, `shownRecordStrings, break after ${at}`);
        }
      });
    }
  }

  test("stays: such a key whole on one line beside its token, and a key of left-out characters only around a token", () => {
    for (const key of [KEY_TAB, KEY_FORMAT]) {
      const text = mask(`a\nnote ${key} end\nb\n`);
      assert.equal(hideKeysKeepingLines(text, key), `a\nnote ${K} end\nb\n`);
      assert.equal(shownRecordText(text, key), `a\nnote ${K} end\nb\n`);
    }
    const blank = "\t​­‌".repeat(4);
    const token = mask(`x ${INNER} y`);
    assert.equal(shownRecordText(`a\t${token}\nb`, blank), `a\t${token}\nb`, "empty without its left-out characters: not looked for");
    assert.equal(hideKeysKeepingLines(`a\t${token}\nb`, blank), `a\t${token}\nb`);
  });
});

/** The earlier keyAroundToken (0a19c7b8), as the reference its replacement must answer like. */
function earlierKeyAroundToken(view: string, start: number, end: number, key: string): { before: number; after: number } | null {
  const head = /^sk-(?:ant-(?:[a-z]{2,8}[0-9]{2}-)?|proj-|svcacct-|admin-)?/.exec(key)?.[0].length ?? 0;
  let before = 0;
  for (let length = Math.min(key.length - 1, start); length > 0; length -= 1) {
    if (view.startsWith(key.slice(0, length), start - length)) {
      before = length > head ? length : 0;
      break;
    }
  }
  let after = 0;
  for (let length = Math.min(key.length - 1 - before, view.length - end); length > 0; length -= 1) {
    if (view.startsWith(key.slice(key.length - length), end)) {
      after = length;
      break;
    }
  }
  const piece = key.slice(Math.min(head, before), before) + key.slice(key.length - after);
  const sides = piece.length >= 3 && (piece.length >= 6 || [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((kind) => kind.test(piece)).length >= 2);
  return sides ? { before, after } : null;
}

/** Runs `keyAroundToken` and `recordPlaces` on a long adversarial input in a worker, so the earlier quadratic loop cannot stop the run. */
const COST_RUN = `
const { parentPort, workerData } = require("node:worker_threads");
(async () => {
  const format = await import(workerData.format);
  const core = await import(workerData.core);
  const results = [];
  for (const length of [376, 3008]) {
    const token = '[[CODARYN_SECRET:0123456789abcdef]]';
    const key = 'a'.repeat(length / 2) + 'b' + 'a'.repeat(length / 2 - 1);
    const count = 600;
    const text = ('a'.repeat(length - 1) + token).repeat(count);
    const starts = Array.from({length: count}, (_, i) => length - 1 + i * (length - 1 + token.length));
    const measure = () => { let found = 0; for (const at of starts) if (format.keyAroundToken(text, at, at + token.length, key) !== null) found++; return found; };
    const record = () => core.recordPlaces(key)(text).length;
    measure(); record();
    const times = [], records = [];
    let found, places;
    for (let i = 0; i < 5; i++) {
      let start = performance.now(); found = measure(); times.push(performance.now() - start);
      start = performance.now(); places = record(); records.push(performance.now() - start);
      if (found !== count || places !== 2 * count) throw new Error('changed output');
    }
    results.push({measureMs: Math.min(...times), recordPlacesMs: Math.min(...records), found, places});
  }
  parentPort.postMessage({small: results[0], ...results[1]});
})();
`;

describe("changes-held-key CH-2: the key-around-token measure in time near linear in the key's length, same answers", () => {
  test("same answers as the earlier loop, on random and repetitive keys and views", () => {
    let seed = 347002;
    const rnd = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const from = (set: string, n: number): string => Array.from({ length: n }, () => set[Math.floor(rnd() * set.length)]).join("");
    const token = "[[CODARYN_SECRET:00000000000000ab]]";
    let cases = 0;
    for (let i = 0; i < 4000; i += 1) {
      const set = ["ab", "aB1", "abc", "Ab3xY9", "a"][i % 5] as string;
      const key = (i % 7 === 0 ? ["sk", "proj", ""].join("-") : "") + from(set, 3 + Math.floor(rnd() * 30));
      const view = `${from(set, Math.floor(rnd() * 40))}${token}${from(set, Math.floor(rnd() * 40))}`;
      const start = view.indexOf(token);
      assert.deepEqual(keyAroundToken(view, start, start + token.length, key), earlierKeyAroundToken(view, start, start + token.length, key), JSON.stringify({ key, view }));
      cases += 1;
    }
    assert.equal(cases, 4000);
  });

  test("RED: 600 tokens with a 3,000-character key that matches long before failing: well inside a loose bound", async () => {
    const tokenText = "[[CODARYN_SECRET:0123456789abcdef]]";
    const length = 3000;
    const key = `${"a".repeat(length / 2)}b${"a".repeat(length / 2 - 1)}`;
    const count = 600;
    const text = `${"a".repeat(length - 1)}${tokenText}`.repeat(count);
    const starts = Array.from({ length: count }, (_, i) => length - 1 + i * (length - 1 + tokenText.length));
    const data = {
      format: new URL("../../../src/app/input/format.js", import.meta.url).href,
      core: new URL("../../../src/presentation/report-core.js", import.meta.url).href,
      key, text, starts, tokenLength: tokenText.length,
    };
    const answer = await new Promise<{ measureMs: number; recordPlacesMs: number; found: number; places: number; small: {measureMs: number; recordPlacesMs: number} }>((resolve, reject) => {
      const worker = new Worker(COST_RUN, { eval: true, workerData: data, resourceLimits: { maxOldGenerationSizeMb: 256 } });
      const timer = setTimeout(() => {
        void worker.terminate();
        reject(new Error("no answer within 300,000 ms"));
      }, 300_000);
      worker.once("message", (value) => {
        clearTimeout(timer);
        void worker.terminate();
        resolve(value);
      });
      worker.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
    assert.deepEqual([answer.found, answer.places], [count, 2 * count], "each token taken with the key's first half before it");
    for (const field of ['measureMs', 'recordPlacesMs'] as const) {
      const ratio = answer[field] / answer.small[field];
      console.log('CH-2 ' + field + ' N=' + answer.small[field].toFixed(3) + ' 8N=' + answer[field].toFixed(3) + ' ratio=' + ratio.toFixed(3));
      assert.ok(ratio < 24, field + ' 8M/M=' + ratio.toFixed(3));
    }
  });
});
