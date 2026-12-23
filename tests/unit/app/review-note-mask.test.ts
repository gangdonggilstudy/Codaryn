/**
 * note-numbers-mask D1 (cut-before-mask sweep; privacy.md: the note is masked with the registered
 * values before it is stored, cli-contract `review`): the review note is masked first and its control
 * characters replaced after. Before, cleanText turned a TAB or LF into "?" first, so a registered value
 * written with its TAB or LF, or one the note split with a TAB, was no longer found and reached
 * review.json as it was. A note without registered values is stored as before. Made values only (none
 * key-shaped); scripted model; temporary folders (support.ts).
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, test } from "node:test";
import { createCodarynApp } from "../../../src/app/index.js";
import { PRIVACY_TOKEN_PATTERN_SOURCE } from "../../../src/contracts/index.js";
import { FAKE_SECRET, SECRET_ENV, WRITE_NOTES, appEnvironment, runDir, setupRun, taskForm, taskRequest } from "./support.js";

const TAB_VALUE = ["fake-note-value-with", "tab-0042"].join("\t");
const LF_VALUE = ["fake-note-line-one", "fake-note-line-two"].join("\n");
const SPLIT_VALUE = "fake-secret-note-value-0042";
/** note-remask (review note-numbers-review-codex4-01 L1): a registered value with a `?` in it. */
const QMARK_VALUE = ["fake", "note-value-0042-long"].join("?");
const VALUES = { NOTE_TAB: TAB_VALUE, NOTE_LF: LF_VALUE, NOTE_SPLIT: SPLIT_VALUE, NOTE_QMARK: QMARK_VALUE };
const TOKENS = new RegExp(PRIVACY_TOKEN_PATTERN_SOURCE, "g");

/** Every 8-character piece of `value` (TAB and LF left out of it) found in `text`. */
function pieces(text: string, value: string): number {
  let found = 0;
  for (const part of value.split(/[\t\n]/)) for (let i = 0; i + 8 <= part.length; i += 1) if (text.includes(part.slice(i, i + 8))) found += 1;
  return found;
}

/** A run awaiting review with the values registered, then a review with `note`; the stored note. */
async function storedNote(note: string): Promise<string> {
  const base = await setupRun({}, { workflowRef: "analyze", privacy: { secretEnv: [SECRET_ENV, ...Object.keys(VALUES)] } }, [WRITE_NOTES, { text: "done" }]);
  const app = createCodarynApp(await appEnvironment(base, { env: { [SECRET_ENV]: FAKE_SECRET, ...VALUES } }));
  const started = await app.startRun(taskRequest(base));
  assert.ok(started.ok, JSON.stringify(started));
  const ended = await started.handle.done;
  assert.ok(ended.ok && ended.result.reason === "awaiting_review", JSON.stringify(ended));
  const reviewed = await app.review({ settings: taskForm(base), runId: started.handle.runId, decision: "accept", note });
  assert.ok(reviewed.ok, JSON.stringify(reviewed));
  const stored = JSON.parse(await readFile(path.join(runDir(base, started.handle.runId), "review.json"), "utf8")) as { readonly note: string };
  return stored.note;
}

describe("review note: registered values are masked before control characters are replaced", () => {
  test("a value written with its TAB, one with its LF and one split by a TAB: three tokens, no piece", async () => {
    const split = `${SPLIT_VALUE.slice(0, 17)}\t${SPLIT_VALUE.slice(17)}`;
    const note = await storedNote(`checked: ${TAB_VALUE} / ${LF_VALUE} / ${split}`);
    assert.deepEqual(
      { tokens: (note.match(TOKENS) ?? []).length, tab: pieces(note, TAB_VALUE), lf: pieces(note, LF_VALUE), split: pieces(note, SPLIT_VALUE) },
      { tokens: 3, tab: 0, lf: 0, split: 0 },
      note,
    );
    assert.equal(note.startsWith("checked: "), true, note);
    assert.equal(/[\u0000-\u001f]/.test(note), false, note);
  });

  test("a control character where a registered value has a ?: the cleaned note is masked again, a token, no piece", async () => {
    // Masking first finds nothing (a TAB is not the value's `?`); cleaning then turns the TAB into
    // "?" and writes the registered value itself, so the cleaned note is masked once more.
    const note = await storedNote(`checked: ${QMARK_VALUE.replace("?", "\t")} done`);
    assert.deepEqual(
      { tokens: (note.match(TOKENS) ?? []).length, whole: note.includes(QMARK_VALUE), pieces: pieces(note, QMARK_VALUE.split("?")[1] as string) },
      { tokens: 1, whole: false, pieces: 0 },
      note,
    );
    assert.match(note, new RegExp(`^checked: ${PRIVACY_TOKEN_PATTERN_SOURCE} done$`), note);
  });

  test("a control character outside a value is still replaced by ?, beside the token", async () => {
    const note = await storedNote(`totals\tchecked, ${FAKE_SECRET}\n`);
    assert.match(note, new RegExp(`^totals\\?checked, ${PRIVACY_TOKEN_PATTERN_SOURCE}\\?$`), note);
  });

  test("a note without registered values is stored as before (cleanText's ?)", async () => {
    const note = await storedNote("Name\twith\nlines é ‮ end");
    assert.equal(note, "Name?with?lines é ? end");
  });
});
