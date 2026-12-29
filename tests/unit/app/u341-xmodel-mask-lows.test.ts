/**
 * xmodel-mask-lows (cross-model review xmodel-masking-review-codex06-01, XM-1 to XM-4) on the output masking.
 * - XM-1: each search went on from the end of its last find, so a second find of the same value that
 *   starts inside the first (a value that ends as it begins) was not taken and most of it stayed shown.
 *   Every search for hiding now takes such finds too: a registered value (exactPlaces), a current key as
 *   written, without separators and as letters and digits, the form a key-shape step leaves of a key, a key
 *   holding a registered value (maskAndHide), and the kept-lines view (hideKeysKeepingLines).
 * - XM-2: a current key of 16 or more blank, control and format characters only is empty without them; it
 *   was found at the same place for ever. It is not looked for in a form it is empty in, and hiding is as
 *   without it.
 * - XM-3, XM-4: whether registered places cover a key's place, and whether a key shape reaches across a
 *   token in a report's record, took time growing with the square of the input. Large inputs now finish
 *   well inside a loose bound (seconds before; tenths of a second after on the unit's machine).
 * Texts without such finds are shown as before (all earlier tests). Made-up values only; key-shaped text
 * is assembled from parts.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Worker } from "node:worker_threads";

import { hideKeysKeepingLines } from "../../../src/app/input/format.js";
import { exactPlaces, hideKeys, markRegistered, maskAndHide } from "../../../src/app/input/text-safety.js";
import type { RegisteredPlace, RegisteredPlaces } from "../../../src/app/input/text-safety.js";
import { recordPlaces } from "../../../src/presentation/report-core.js";

const K = "[key]";
const SECRET = "[secret]";
/** A made-up registered value of 9 characters that ends as it begins. */
const VALUE = ["M", "x3v", "Lq9w", "M"].join("");
/** A made-up current key of 16 characters that ends as it begins, key-like as letters and digits. */
const KEY = ["Pz8Q", "w2Lm", "5Rt7", "Yx4P"].join("");
/** A made-up current key of words that ends as it begins; no digit, so no key-like letters and digits. */
const WORDS = ["test", "value", "for", "a", "test"].join("-");
const TOKEN = "[[CODARYN_SECRET:00000000000000ab]]";
const TOKENS = /\[\[CODARYN_SECRET:[0-9a-f]{16}\]\]/g;
/** Two finds of `value` with its first and last character in common. */
const twice = (value: string): string => `${value}${value.slice(1)}`;

describe("xmodel-mask-lows XM-1: two finds of one value with characters in common are both hidden", () => {
  test("RED: a registered value (exactPlaces), with markRegistered and maskAndHide", () => {
    const registered = exactPlaces([VALUE], SECRET);
    assert.equal(markRegistered(`a ${twice(VALUE)} b`, registered), `a ${SECRET} b`);
    assert.equal(maskAndHide(`a ${twice(VALUE)} b`, registered, null), `a ${SECRET} b`);
    assert.equal(maskAndHide(`a ${VALUE}${VALUE.slice(1)}${VALUE.slice(1)} b`, registered, null), `a ${SECRET} b`, "three in a chain");
  });

  test("RED: a current key as written, without separators, and as letters and digits", () => {
    assert.equal(hideKeys(`a ${twice(KEY)} b`, KEY), `a ${K} b`);
    // A line break and a space inside the finds; WORDS has no key-like letters and digits, so only the
    // search without separators finds it.
    const words = twice(WORDS);
    assert.equal(hideKeys(`a ${words.slice(0, 5)}\n${words.slice(5, 30)} ${words.slice(30)} b`, WORDS), `a ${K} b`);
    // A middle dot (no separator) inside each find, so only the letters-and-digits search finds it.
    const key = twice(KEY);
    assert.equal(hideKeys(`a ${key.slice(0, 4)}·${key.slice(4, 24)}·${key.slice(24)} b`, KEY), `a ${K} b`);
  });

  test("RED: the form a key-shape step leaves of a key (contrived: a key ending in `[key` leaves `[key].[key`)", () => {
    const odd = [["sk", "ant", "api03", ""].join("-"), "Zq9".repeat(4), ".[key"].join("");
    assert.equal(hideKeys("[key].[key].[key", odd), K);
  });

  test("RED: a current key holding a registered value, in a record that holds the value as its token", () => {
    const held = `R4t${VALUE}y8uR`;
    const registered: RegisteredPlaces = (text) => {
      const places: RegisteredPlace[] = [...text.matchAll(TOKENS)].map((match) => ({ start: match.index, end: match.index + match[0].length, mark: match[0] }));
      for (let at = text.indexOf(VALUE); at !== -1; at = text.indexOf(VALUE, at + 1)) places.push({ start: at, end: at + VALUE.length, mark: TOKEN });
      return places.sort((a, b) => a.start - b.start);
    };
    const once = `R4t${TOKEN}y8uR`;
    assert.equal(maskAndHide(`see ${once} done`, registered, held), `see ${K} done`, "one find, as before");
    assert.equal(maskAndHide(`see ${once}${once.slice(1)} done`, registered, held), `see ${K} done`);
  });

  test("RED: the kept-lines view (hideKeysKeepingLines), its lines kept", () => {
    const key = twice(KEY);
    assert.equal(hideKeysKeepingLines(`a ${key} b`, KEY), `a ${K} b`);
    assert.equal(hideKeysKeepingLines(`a ${key.slice(0, 8)}\n${key.slice(8)} b`, KEY), `a ${K}\n${K} b`);
  });

  test("stays: finds apart or side by side, and texts without one, as before", () => {
    const registered = exactPlaces([VALUE], SECRET);
    assert.equal(markRegistered(`${VALUE} ${VALUE}`, registered), `${SECRET} ${SECRET}`);
    assert.equal(markRegistered(`${VALUE}${VALUE}`, registered), `${SECRET}${SECRET}`);
    assert.equal(maskAndHide(`${VALUE}${VALUE}`, registered, null), `${SECRET}${SECRET}`);
    assert.equal(hideKeys(`${KEY} and ${KEY}`, KEY), `${K} and ${K}`);
    assert.equal(hideKeys(`${KEY}${KEY}`, KEY), `${K}${K}`);
    assert.equal(hideKeysKeepingLines(`${KEY}${KEY}`, KEY), K, "touching spans are one there, as before");
    assert.equal(hideKeys(`plain ${KEY.slice(1)} text`, KEY), `plain ${KEY.slice(1)} text`);
  });
});

/** Runs the hiding in a worker, so a search that never ends cannot stop the test run. */
const BLANK_RUN = `
const { parentPort, workerData } = require("node:worker_threads");
(async () => {
  const safety = await import(workerData.safety);
  const { text, value, key, blanks } = workerData;
  const shown = (keys) => [
    safety.hideKeys(text, keys),
    safety.hideKeys(text, keys, { atEnd: true }),
    safety.maskAndHide(text, safety.exactPlaces([value], "[secret]"), keys),
  ];
  parentPort.postMessage({ blank: blanks.map((blank) => shown([blank, key])), without: shown([key]) });
})();
`;

interface BlankAnswer {
  readonly blank: readonly (readonly (string | null)[])[];
  readonly without: readonly (string | null)[];
}

function inWorker(data: Record<string, unknown>, limitMs: number): Promise<BlankAnswer> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(BLANK_RUN, { eval: true, workerData: data, resourceLimits: { maxOldGenerationSizeMb: 128 } });
    const timer = setTimeout(() => {
      void worker.terminate();
      reject(new Error(`no answer within ${limitMs} ms`));
    }, limitMs);
    worker.once("message", (answer: BlankAnswer) => {
      clearTimeout(timer);
      void worker.terminate();
      resolve(answer);
    });
    worker.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    worker.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`the worker ended (${code}) without an answer`));
    });
  });
}

describe("xmodel-mask-lows XM-2: a current key of blank, control and format characters only", () => {
  test("RED: ends in time, and hides as without it (space, TAB and format characters; format characters only)", async () => {
    const shape = ["sk", "ant", "api03", "Zq9".repeat(12)].join("-");
    const text = `see ${KEY} and ${VALUE}, a shape ${shape}, a cut…${KEY.slice(0, 8)}`;
    const blanks = [" \t​­".repeat(4), "​­‌⁠".repeat(4)];
    const safety = new URL("../../../src/app/input/text-safety.js", import.meta.url).href;
    const answer = await inWorker({ safety, text, value: VALUE, key: KEY, blanks }, 15_000);
    assert.equal(answer.without[0], `see ${K} and ${VALUE}, a shape ${K}, a cut…${KEY.slice(0, 8)}`);
    for (const shown of answer.blank) assert.deepEqual(shown, answer.without);
  });
});

function scaling(label: string, measure: (scale: number) => number): void {
  const small = measure(1), large = measure(8), ratio = large / small;
  console.log(label + ' N=' + small.toFixed(3) + ' 8N=' + large.toFixed(3) + ' ratio=' + ratio.toFixed(3));
  assert.ok(ratio < (label === 'XM-3' ? 26 : 18.5), label + ' 8N/N=' + ratio.toFixed(3));
}
function minimum(run: () => void): number {
  run();
  const times: number[] = [];
  for (let i = 0; i < 5; i += 1) { const start = performance.now(); run(); times.push(performance.now() - start); }
  return Math.min(...times);
}

describe("xmodel-mask-lows XM-3, XM-4: large inputs in time near linear, same answers", () => {
  test("XM-3: which runs become [key] stays (keys covered by touching or overlapping values, or not)", () => {
    const first = ["Ab3d", "Ef6h"].join("");
    const second = ["Ij9l", "Mn2p"].join("");
    const key = `${first}${second}`;
    const gap = `${first}Z${second}`;
    const registered = exactPlaces([first, second], SECRET);
    assert.equal(maskAndHide(`x ${key} y`, registered, [key, gap]), `x ${SECRET}${SECRET} y`);
    assert.equal(maskAndHide(`x ${gap} y`, registered, [key, gap]), `x ${K} y`, "one character no value covers");
    assert.equal(maskAndHide(`x ${key}${key} y`, registered, [key, gap]), `x ${SECRET.repeat(4)} y`);
    assert.equal(maskAndHide(`x ${key}${gap} y`, registered, [key, gap]), `x ${K} y`, "a later key in the run not covered");
    const wide = `${first}Ij`;
    const overlapping = exactPlaces([wide, `6hIj9l${second.slice(4)}`], SECRET);
    assert.equal(maskAndHide(`x ${first}${second} y`, overlapping, key), `x ${SECRET} y`, "overlapping values cover it");
  });

  test("XM-3: a registered current key 64,000 times side by side", () => {
    const key = ["Pz8Q", "w2Lm", "5Rt7", "Yx4V"].join("");
    scaling('XM-3', scale => {
      const count = 8_000 * scale;
      const text = `a ${key.repeat(count)} b`;
      const expected = `a ${SECRET.repeat(count)} b`;
      return minimum(() => assert.equal(maskAndHide(text, exactPlaces([key], SECRET), key), expected));
    });
  });

  test("XM-4: a key shape reaching across a token is one [key] place, among shapes and tokens that do not", () => {
    const shape = ["sk", "ant", "Ab12Cd34Ef56"].join("-");
    const across = (at: number): string => `${shape.slice(0, at)}${TOKEN}${shape.slice(at)}`;
    // Shapes that start right at a token or end right at one do not reach across it.
    const text = `${TOKEN}${shape} ${TOKEN} ${across(9)} ${TOKEN}${TOKEN} ${shape}${TOKEN} ${across(12)}`;
    const places = recordPlaces(null)(text) ?? [];
    const keys = places.filter((place) => place.mark === K).map((place) => text.slice(place.start, place.end));
    assert.deepEqual(keys, [across(9), across(12)]);
  });

  test("XM-4: 200,000 key shapes before 20,000 tokens in a report's record", () => {
    const shape = ["sk", "ant", "Ab12Cd34"].join("-");
    scaling('XM-4', scale => {
      const text = `${`${shape} `.repeat(22_500 * scale)}${TOKEN.repeat(2_500 * scale)}`;
      return minimum(() => assert.equal(recordPlaces(null)(text)?.length, 2_500 * scale, 'the tokens only: no shape reaches across one'));
    });
  });
});
