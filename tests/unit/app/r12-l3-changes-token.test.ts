/**
 * Review R-12 L-3 (docs/reviews/r12-review-masked-plan-chain.md, "changes가 이미 가려진 기록 경로를
 * 다시 가려 토큰이 겹친다"), reproduction first: a recorded path is masked text from the run's
 * gateway, and `changes` masked it again with the gateway made now, which did not know the run's
 * tokens and masked the `CODARYN_SECRET` fragment inside each: `notes-[[CODARYN_SECRET:…]].md`
 * became `notes-[[[[CODARYN_SECRET:<new id>]]:…]].md`.
 *
 * The decision: a recorded path keeps its well-formed tokens as they are and only the visible text
 * between them is masked now; no value registered now is ever shown (a value that reaches into or
 * across a kept token makes the whole path masked again, as before); token-like text that is not a
 * well-formed token (a damaged or edited record) is masked like any other text, for viewing only.
 * Synthetic values only; none is key-shaped.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { readChanges } from "../../../src/app/changes.js";
import type { ChangedFileView, ChangesOutput } from "../../../src/app/index.js";
import { PRIVACY_TOKEN_FRAGMENT_PATTERN_SOURCE, PRIVACY_TOKEN_PATTERN_SOURCE, countPrivacyTokens } from "../../../src/contracts/index.js";
import type { ContentHash } from "../../../src/contracts/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";

const RUN_ID = "20261112T000000Z-00000000";
const ID_A = "0123456789abcdef";
const ID_B = "fedcba9876543210";
const token = (id: string): string => `[[CODARYN_SECRET:${id}]]`;
const A = token(ID_A);
const B = token(ID_B);
/** Plain words, split so that no line holds a whole value. */
const VALUE_ONE = "Sample" + "ValueForB";
const VALUE_TWO = "Other" + "WordsForC";
const SECRET_SETS: readonly (readonly string[])[] = [[], [VALUE_ONE], [VALUE_ONE, VALUE_TWO]];

/** Every path below is one the run recorded: masked text from the run's gateway. */
async function changesOf(recorded: readonly string[], secrets: readonly string[]): Promise<ChangedFileView[]> {
  const workspace = await mkdtemp(path.join(tmpdir(), "codaryn-r12-l3-"));
  try {
    const runDir = path.join(workspace, ".codaryn", "runs", RUN_ID);
    await mkdir(runDir, { recursive: true });
    await writeFile(path.join(runDir, "journal.jsonl"), "{}\n", "utf8");
    const outcome = await readChanges(workspace, RUN_ID, createPrivacyGateway({ secrets: [...secrets] }), {
      inspect: async () => "checked",
      readOriginals: async () =>
        recorded.map((entry) => ({ path: entry, created: true, before: null, after: "0".repeat(64) as ContentHash, original: null })),
    });
    assert.equal(outcome.ok, true, JSON.stringify(outcome));
    return [...(outcome as { output: ChangesOutput }).output.files];
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

/** What is left of a shown path once its well-formed tokens are taken out. */
function outsideTokens(shown: string): string {
  return shown.split(new RegExp(PRIVACY_TOKEN_PATTERN_SOURCE)).join("\u0000");
}

function assertNoValue(shown: string, secrets: readonly string[]): void {
  for (const value of secrets) assert.equal(shown.includes(value), false, `a value registered now is shown: ${shown}`);
}

describe("R-12 L-3: changes keeps the recorded tokens and masks only the text between them", () => {
  for (const secrets of SECRET_SETS) {
    test(`a well-formed recorded token at the start, middle or end is kept as it is (${secrets.length} value(s) registered now)`, async () => {
      const recorded = [`${A}-notes.md`, `notes-${A}.md`, `dir/${A}`, `${A}/${B}.md`, `${A}${B}`];
      const files = await changesOf(recorded, secrets);
      assert.deepEqual(
        files.map((file) => file.path),
        recorded,
        "a recorded path with tokens only between plain words is shown as recorded, no token inside a token",
      );
      for (const file of files) {
        assert.equal(file.path.includes("[[[["), false, file.path);
        assert.equal(file.unavailable, "masked_path", "a masked path is still never looked up in the workspace");
        assert.equal(file.state, "unknown");
      }
    });
  }

  test("a value registered now in the visible text is masked; the recorded token next to it stays", async () => {
    const [file] = await changesOf([`${VALUE_ONE}-${A}.md`], [VALUE_ONE, VALUE_TWO]);
    assert.ok(file !== undefined);
    assert.match(file.path, new RegExp(`^${PRIVACY_TOKEN_PATTERN_SOURCE}-\\[\\[CODARYN_SECRET:${ID_A}\\]\\]\\.md$`), file.path);
    assert.equal(countPrivacyTokens(file.path), 2);
    assert.equal(file.path.includes("[[[["), false);
    assertNoValue(file.path, [VALUE_ONE, VALUE_TWO]);
  });

  test("a value registered now that reaches into a kept token's id is never shown (the whole path is masked again)", async () => {
    const inId = ID_A.slice(0, 12);
    const [file] = await changesOf([`notes-${A}.md`], [inId]);
    assert.ok(file !== undefined);
    assertNoValue(file.path, [inId]);
  });

  test("a value registered now that crosses from the visible text into a kept token is never shown", async () => {
    const crossing = "notes-" + "[[CODA" + "RYN";
    const [file] = await changesOf([`notes-${A}.md`], [crossing]);
    assert.ok(file !== undefined);
    assertNoValue(file.path, [crossing]);
  });

  test("T-3 L-1: a value inside a token's fixed letters CODARYN_SECRET keeps the path; one touching [[ masks it all again", async () => {
    // Every token shows these letters, so keeping the path shows no new value (docs/cli-contract.md 18.6).
    const [kept] = await changesOf([`notes-${A}.md`], ["SECRET"]);
    assert.equal(kept?.path, `notes-${A}.md`);
    const [again] = await changesOf([`notes-${A}.md`], ["[["]);
    assert.ok(again !== undefined);
    assert.equal(again.path.includes(A), false, `a value touching the token's [[ masks the whole path again: ${again.path}`);
  });

  test("T-3 I-1, DR-42 (a): a key-like value split by a joiner in the visible text is masked; the recorded token stays", async () => {
    // Synthetic and assembled from pieces (a digit and both cases, 16 letters and digits); not a real key's shape.
    const keyLike = ["Zq7W", "m3Pk", "9Rt2", "Lx5N"].join("");
    const [head, tail] = [keyLike.slice(0, 8), keyLike.slice(8)];
    const [file] = await changesOf([`${A}-${head}\u034F${tail}.md`], [keyLike]);
    assert.ok(file !== undefined);
    assert.equal(file.path.startsWith(`${A}-`), true, file.path);
    assert.equal(countPrivacyTokens(file.path), 2, file.path);
    for (const piece of [keyLike, head, tail]) assert.equal(file.path.includes(piece), false, `a piece of the value is shown: ${file.path}`);
  });

  test("T-3 I-1, DR-40 (a): a long value split by separators in the visible text is masked; the recorded token stays", async () => {
    // 21 letters, no digit (so not key-like): only the split-form rule finds it, across a zero-width space and a space.
    const words = "Plain" + "Words" + "Across" + "Lines";
    const [file] = await changesOf([`${A}-PlainWords\u200BAcross Lines.md`], [words]);
    assert.ok(file !== undefined);
    assert.equal(file.path.startsWith(`${A}-`), true, file.path);
    assert.equal(countPrivacyTokens(file.path), 2, file.path);
    for (const piece of ["PlainWords", "Across", "Lines"]) assert.equal(file.path.includes(piece), false, `a piece of the value is shown: ${file.path}`);
  });

  test("token-like text that is not a well-formed token (a damaged or edited record) is masked, for viewing only", async () => {
    const forged = [
      "notes-[[CODARYN_SECRET:XYZ]].md",
      "notes-[[codaryn_secret:0123456789abcdef]].md",
      "notes-[[CODARYN_SECRET:0123]].md",
      "CODARYN_SECRET-bare.md",
      `${A}-[[CODARYN_SECRET:NOT-HEX]]`,
    ];
    for (const secrets of SECRET_SETS) {
      const files = await changesOf(forged, secrets);
      assert.equal(files.length, forged.length);
      for (const file of files) {
        assert.equal(
          new RegExp(PRIVACY_TOKEN_FRAGMENT_PATTERN_SOURCE, "i").test(outsideTokens(file.path)),
          false,
          `a token-like fragment is shown outside a well-formed token: ${file.path}`,
        );
        assert.equal(file.unavailable, "masked_path");
        assert.equal(file.before, null);
        assert.equal(file.after, null);
        assertNoValue(file.path, secrets);
      }
      assert.equal(files[4]?.path.startsWith(`${A}-`), true, "the well-formed token before the forged one is kept");
    }
  });

  test("a recorded path without a token is masked as before", async () => {
    const files = await changesOf(["plain.md", `${VALUE_ONE}.md`], [VALUE_ONE]);
    assert.equal(files[0]?.path, "plain.md");
    assert.match(files[1]?.path ?? "", new RegExp(`^${PRIVACY_TOKEN_PATTERN_SOURCE}\\.md$`));
    assertNoValue(files[1]?.path ?? "", [VALUE_ONE]);
  });
});
