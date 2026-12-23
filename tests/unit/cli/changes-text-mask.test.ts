/**
 * changes-text-mask (models-text-mask's same pattern; N-23(h), N-27 (c)): the human lines of
 * `codaryn changes`, the init model table and the English progress lines hide a key shape split by
 * a control character, as the JSON of `changes` does.
 * - changes: the path and each line of the region had their control characters replaced ("?")
 *   before the whole text was masked, so a key shape split by a TAB, CR or ESC was no longer one key.
 *   Now the path and each line end with finalLine (key shapes hidden across control characters
 *   first). changes-lines-mask (PM choice (c)): the region is found on the file's own lines, and the
 *   lines shown come from the file's text with key shapes hidden across line breaks too, each line
 *   kept (format.ts hideKeysKeepingLines), so lines, places and "no difference" are the file's. A
 *   line after a key that starts with key characters keeps its place and its change; those leading
 *   characters show as [key] (they cannot be told from the rest of a key split by the line break).
 * - order (models review L1): the current key is hidden before key shapes, so a current key holding a
 *   character no key shape takes (`.`) is not cut into a hidden key shape and a visible rest.
 * - init: a listed id or name had its control characters replaced before the key was hidden.
 * - progress (the English lines, when no renderer is given): they had no key-shape step at all, only
 *   the run's gateway (registered values); a path was cleaned and cut before it was masked. Now a
 *   path is masked, then cut, and every line ends with the last step of every human line (finalLine).
 * Output without a key is written as before. Made values only: key shapes are put together from
 * parts; the app, the lister and the renderer input are stand-ins.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { ChangedFileView, ChangesOutput } from "../../../src/app/index.js";
import type { JournalEvent, MaskedText } from "../../../src/contracts/index.js";
import { runChanges } from "../../../src/cli/changes.js";
import { runInit } from "../../../src/cli/init.js";
import type { InitEnvironment } from "../../../src/cli/init.js";
import { englishProgressLines, writeProgressLines } from "../../../src/cli/progress.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const made = (length: number, step: number, start: number): string =>
  Array.from({ length }, (_, i) => ALPHABET[(i * step + start) % ALPHABET.length]).join("");
/** The made characters after the prefix of each shape: the part a piece of must never be printed. */
const SECRET = made(48, 13, 1);
/** A made value of the Anthropic key shape, put together so the source holds no key-shaped text. */
const KEY_SHAPE = ["sk", "ant", "api03", SECRET].join("-");
const OPENAI_SECRET = made(48, 11, 5);
/** A made value of the OpenAI project key shape, put together the same way. */
const OPENAI_SHAPE = ["sk", "proj", OPENAI_SECRET].join("-");
const CURRENT = ["synthetic", "changes", "text", made(10, 7, 2)].join("-");
/** A made current key of the Anthropic shape with a `.` inside: a key shape takes only the part before it. */
const DOTKEY = `${["sk", "ant", made(12, 5, 3)].join("-")}.${made(12, 3, 7)}`;
/** Control characters that stay inside one line of a file's text. */
const IN_LINE: readonly (readonly [string, string])[] = [["TAB", "\t"], ["CR", "\r"], ["ESC", "\u001b"]];
const SEPARATORS: readonly (readonly [string, string])[] = [...IN_LINE, ["LF", "\n"], ["CRLF", "\r\n"]];

const split = (value: string, separator: string): string => `${value.slice(0, 12)}${separator}${value.slice(12)}`;

/** Every 8-character piece of `value` found in `text`. */
function pieces(text: string, value: string): number {
  let found = 0;
  for (let i = 0; i + 8 <= value.length; i += 1) if (text.includes(value.slice(i, i + 8))) found += 1;
  return found;
}

const masked = (text: string): MaskedText => text as MaskedText;

function fileView(over: Partial<Omit<ChangedFileView, "path" | "before" | "after">> & { path?: string; before?: string | null; after?: string | null }): ChangedFileView {
  const { path, before, after, ...rest } = over;
  return {
    path: masked(path ?? "notes.md"),
    created: false,
    state: "as_run_left",
    before: before === undefined ? masked("a\nb\n") : before === null ? null : masked(before),
    after: after === undefined ? masked("a\nb\n") : after === null ? null : masked(after),
    unavailable: null,
    ...rest,
  };
}

/** `codaryn changes` as text and as JSON, for one changed file, with a stand-in app and `key` as the current key. */
async function changesOf(file: ChangedFileView, key = CURRENT): Promise<{ readonly text: string; readonly json: string }> {
  const output: ChangesOutput = { schemaVersion: 1, kind: "changes", runId: "run-1", exitCode: 0, masking: "current_secrets", files: [file] };
  const app = { changes: async () => ({ ok: true as const, output }) };
  const env = { ANTHROPIC_API_KEY: key };
  const text = await runChanges({ argv: ["changes", "--workspace", "w", "--run", "run-1"], env, app });
  const json = await runChanges({ argv: ["changes", "--workspace", "w", "--run", "run-1", "--json"], env, app });
  assert.ok("text" in text && "text" in json, JSON.stringify({ text, json }));
  return { text: text.text, json: json.text };
}

describe("changes (text): a key shape split by a control character is hidden, as in --json", () => {
  for (const [name, separator] of SEPARATORS) {
    test(`in a changed line, split by ${name}: no piece, [key] in its place; --json has none either`, async () => {
      const { text, json } = await changesOf(fileView({ after: `a\nline ${split(KEY_SHAPE, separator)} end\nb\n` }));
      assert.deepEqual({ text: pieces(text, SECRET), hidden: text.includes("[key]"), json: pieces(json, SECRET) }, { text: 0, hidden: true, json: 0 });
    });

    test(`in a file the run created, split by ${name}: no piece`, async () => {
      const { text } = await changesOf(fileView({ created: true, before: null, after: `first ${split(KEY_SHAPE, separator)}\n` }));
      assert.deepEqual({ text: pieces(text, SECRET), hidden: text.includes("[key]") }, { text: 0, hidden: true });
    });

    test(`in a removed line, split by ${name}: no piece`, async () => {
      const { text } = await changesOf(fileView({ before: `a\nold ${split(OPENAI_SHAPE, separator)}\nb\n`, after: "a\nb\n" }));
      assert.deepEqual({ text: pieces(text, OPENAI_SECRET), hidden: text.includes("[key]") }, { text: 0, hidden: true });
    });
  }

  for (const [name, separator] of SEPARATORS) {
    test(`in the path, split by ${name}: no piece, [key] in its place`, async () => {
      const { text, json } = await changesOf(fileView({ path: `dir/${split(KEY_SHAPE, separator)}.md` }));
      assert.deepEqual({ text: pieces(text, SECRET), hidden: text.includes("[key]"), json: pieces(json, SECRET) }, { text: 0, hidden: true, json: 0 });
    });
  }

  test("the current key split by TAB or a line break stays hidden", async () => {
    const { text } = await changesOf(fileView({ after: `a\n${split(CURRENT, "\t")}\n${split(CURRENT, "\n")}\nb\n` }));
    assert.equal(pieces(text, CURRENT), 0, text);
  });

  test("a key at a line's end keeps the next line and its change: lines and places are the file's", async () => {
    const { text } = await changesOf(fileView({ before: `KEY=${KEY_SHAPE}\nNEXT=0\n`, after: `KEY=${KEY_SHAPE}\nNEXT=1\n` }));
    // NEXT starts with key characters, so it cannot be told from the rest of a key split by the line break.
    assert.deepEqual(text.split("\n").slice(2), ["@@ -2,1 +2,1 @@", "- [key]=0", "+ [key]=1", ""]);
  });
});

describe("changes (text): the region is the file's, with or without a key in it", () => {
  test("a key changed in place is a changed line, shown hidden on both sides", async () => {
    const other = ["sk", "ant", "api03", made(48, 7, 3)].join("-");
    const { text } = await changesOf(fileView({ before: `a\nx = ${KEY_SHAPE}\n`, after: `a\nx = ${other}\n` }));
    assert.deepEqual(text.split("\n").slice(2), ["@@ -2,1 +2,1 @@", "- x = [key]", "+ x = [key]", ""]);
  });

  test("after a key split by a line break, a later change keeps the file's line numbers", async () => {
    const lines = (last: string): string => `a\nx ${split(KEY_SHAPE, "\n")} end\nplain\n${last}\n`;
    const { text } = await changesOf(fileView({ before: lines("c"), after: lines("C") }));
    assert.deepEqual(text.split("\n").slice(2), ["@@ -5,1 +5,1 @@", "- c", "+ C", ""]);
  });

  test("a key split by a line break in a changed region: one [key] per line, the lines kept", async () => {
    const { text } = await changesOf(fileView({ after: `a\nx ${split(KEY_SHAPE, "\r\n")} end\nb\n` }));
    assert.deepEqual(text.split("\n").slice(2), ["@@ -2,0 +2,2 @@", "+ x [key]", "+ [key] end", ""]);
  });

  test("a key split by a zero-width space and a line break in a changed region: no piece", async () => {
    const { text } = await changesOf(fileView({ after: `a\nx ${split(KEY_SHAPE, "​\n")} end\nb\n` }));
    assert.deepEqual({ pieces: pieces(text, SECRET), lines: text.split("\n").slice(2, 3) }, { pieces: 0, lines: ["@@ -2,0 +2,2 @@"] });
  });
});

describe("changes and init (text): the current key is hidden before key shapes (models review L1)", () => {
  test("a current key with a `.` in a path: no piece", async () => {
    const { text } = await changesOf(fileView({ path: `dir/${DOTKEY}.md` }), DOTKEY);
    assert.deepEqual({ pieces: pieces(text, DOTKEY), hidden: text.includes("[key]") }, { pieces: 0, hidden: true });
  });

  test("a current key with a `.` in a changed line: no piece", async () => {
    const { text } = await changesOf(fileView({ after: `a\ntoken ${DOTKEY} end\nb\n` }), DOTKEY);
    assert.deepEqual({ pieces: pieces(text, DOTKEY), hidden: text.includes("[key]") }, { pieces: 0, hidden: true });
  });

  test("a current key with a `.`, split by a line break in a changed region: no piece", async () => {
    const { text } = await changesOf(fileView({ after: `a\ntoken ${split(DOTKEY, "\n")} end\nb\n` }), DOTKEY);
    assert.deepEqual({ pieces: pieces(text, DOTKEY), hidden: text.includes("[key]") }, { pieces: 0, hidden: true });
  });

  test("a current key with a `.` in a listed name of the init table: no piece", async () => {
    const table = await initModelTable(`Name ${DOTKEY}`, "model-a", DOTKEY);
    assert.deepEqual({ pieces: pieces(table, DOTKEY), hidden: table.includes("[key]") }, { pieces: 0, hidden: true });
  });

  test("a current key with a `.` in a listed id of the init table: no piece", async () => {
    const table = await initModelTable("Name", `id-${DOTKEY}`, DOTKEY);
    assert.deepEqual({ pieces: pieces(table, DOTKEY), hidden: table.includes("[key]") }, { pieces: 0, hidden: true });
  });
});

describe("changes (text): an output without keys is written as before", () => {
  test("the region, its counts and places, and the replaced control characters are the same", async () => {
    const { text } = await changesOf(fileView({ path: "dir/a\tb.md", before: "a\nb\tc\nd\n", after: "a\nb\tX\u001b\nd\r\nnew\n" }));
    assert.equal(
      text,
      [
        "changes of run run-1, masked with the secrets registered now (not the run's own masking)",
        "== dir/a?b.md: changed by the run; as the run left it",
        "@@ -2,2 +2,3 @@",
        "- b?c",
        "- d",
        "+ b?X?",
        "+ d",
        "+ new",
        "",
      ].join("\n"),
    );
  });

  test("a line ending change alone still shows no difference", async () => {
    const { text } = await changesOf(fileView({ before: "a\nb\n", after: "a\r\nb\r\n" }));
    assert.equal(text.split("\n")[2], "   no difference to the original");
  });
});

/**
 * The model question of `codaryn init` in a terminal (create, provider 1, model 1, language), with a
 * stand-in lister that lists one model, `id` named `displayName`, and `key` as the key; nothing is
 * written to disk.
 */
async function initModelTable(displayName: string, id = "model-a", key = CURRENT): Promise<string> {
  const answers = ["y", "1", "1", "en"];
  const asked: string[] = [];
  const io: InitEnvironment = {
    argv: ["init", "--config", "D:/synthetic-changes-text/config.json"],
    env: { ANTHROPIC_API_KEY: key },
    cwd: "D:/synthetic-changes-text",
    platform: "win32",
    defaultConfig: null,
    messages: createMessageCatalog("en"),
    readFile: async () => {
      throw new Error("unexpected synthetic read");
    },
    isDirectory: async () => true,
    locateInWorkspace: async () => "outside",
    exists: async () => false,
    makeDirectory: async () => {},
    writeNewFile: async () => {},
    ask: async (question) => {
      asked.push(question);
      return answers.shift() ?? null;
    },
    tell: () => {},
    listModels: async () => ({ ok: true, models: [{ id, displayName, createdAt: null, maxInputTokens: null, maxOutputTokens: null }] }),
  };
  await runInit(io);
  // The provider question is a numbered list too ("  1  anthropic"); the model question comes after it.
  const table = asked.filter((question) => question.startsWith("  1  ")).at(-1);
  assert.ok(table !== undefined && !table.startsWith("  1  anthropic"), JSON.stringify(asked));
  return table;
}

describe("init (model table): a key shape split by a control character is hidden", () => {
  for (const [name, separator] of SEPARATORS) {
    test(`in a listed name, split by ${name}: no piece, [key] in its place`, async () => {
      const table = await initModelTable(`Name ${split(KEY_SHAPE, separator)}`);
      assert.deepEqual({ pieces: pieces(table, SECRET), hidden: table.includes("[key]") }, { pieces: 0, hidden: true });
    });

    test(`in a listed id, split by ${name}: no piece, [key] in its place`, async () => {
      const table = await initModelTable("Name", `id-${split(KEY_SHAPE, separator)}`);
      assert.deepEqual({ pieces: pieces(table, SECRET), hidden: table.includes("[key]") }, { pieces: 0, hidden: true });
    });
  }

  test("the current key in a listed name, split by TAB, stays hidden", async () => {
    const table = await initModelTable(`Name ${split(CURRENT, "\t")}`);
    assert.equal(pieces(table, CURRENT), 0, table);
  });

  test("without a key the row is written as before: control characters replaced, other text kept", async () => {
    const table = await initModelTable("Name\twith\nlines é 한", "model-\u001bb");
    assert.equal(table.split("\n")[0], "  1  model-?b  Name?with?lines é 한");
  });
});

/** The English progress lines of one record (no renderer), masked by a gateway with nothing registered. */
function englishLines(event: JournalEvent): string {
  const out: string[] = [];
  writeProgressLines(event, (text) => masked(text), (line) => out.push(line), englishProgressLines());
  return out.join("");
}

const fileChanged = (path: string): JournalEvent => ({ type: "file_changed", created: true, path: masked(path) }) as unknown as JournalEvent;

describe("progress (English lines): key shapes are hidden, across control characters, before a path is cut", () => {
  test("a key shape in a path that no control character splits: no piece", () => {
    const line = englishLines(fileChanged(`dir/${KEY_SHAPE}.md`));
    assert.deepEqual({ pieces: pieces(line, SECRET), hidden: line.includes("[key]") }, { pieces: 0, hidden: true });
  });

  for (const [name, separator] of SEPARATORS) {
    test(`a key shape in a path, split by ${name}: no piece`, () => {
      const line = englishLines(fileChanged(`dir/${split(KEY_SHAPE, separator)}.md`));
      assert.deepEqual({ pieces: pieces(line, SECRET), hidden: line.includes("[key]") }, { pieces: 0, hidden: true });
    });
  }

  test("a key shape split by TAB in a permission question's subject: no piece", () => {
    const event = { type: "confirmation_requested", tool: "run_command", id: "q1", subject: masked(`bin/${split(KEY_SHAPE, "\t")}`), argumentCount: 1 } as unknown as JournalEvent;
    const line = englishLines(event);
    assert.deepEqual({ pieces: pieces(line, SECRET), hidden: line.includes("[key]") }, { pieces: 0, hidden: true });
  });

  // The key shape starts a path segment (an OpenAI shape needs a word start) and the cut at 200
  // characters falls `keep` characters into it.
  for (const keep of [20, 27, 40]) {
    test(`a path cut ${keep} characters into an OpenAI key shape: masked first, so no piece`, () => {
      const line = englishLines(fileChanged(`${"d".repeat(199 - keep)}/${OPENAI_SHAPE}.md`));
      assert.deepEqual({ pieces: pieces(line, OPENAI_SECRET), hidden: line.includes("[key]") }, { pieces: 0, hidden: true });
    });
  }

  test("a key shape a short-token field lets through (the task id): no piece", () => {
    const line = englishLines({ type: "run_started", taskId: KEY_SHAPE, provider: "scripted" } as unknown as JournalEvent);
    assert.deepEqual({ pieces: pieces(line, SECRET), hidden: line.includes("[key]") }, { pieces: 0, hidden: true });
  });

  test("without a key a path is written as before: control characters replaced, cut at 200 characters", () => {
    const path = `dir/a\tb\u001bc-${"x".repeat(250)}`;
    assert.equal(englishLines(fileChanged(path)), `codaryn: created dir/a?b?c-${"x".repeat(190)}...\n`);
  });

  test("a renderer's line is written as before", () => {
    const out: string[] = [];
    writeProgressLines(fileChanged("p"), (text) => masked(text), (line) => out.push(line), () => ["created p [key] é 한", "turn 2"]);
    assert.deepEqual(out, ["codaryn: created p [key] é 한\n", "codaryn: turn 2\n"]);
  });
});
