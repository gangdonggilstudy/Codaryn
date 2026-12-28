/**
 * Layout rules shared by the human output (N-5, N-7): safe lines, paths, local times, command
 * arguments that can be copied, and the width of text in a terminal.
 */

import { PRIVACY_TOKEN_PATTERN_SOURCE } from "../../contracts/index.js";
import { KEY_MASK_SHAPE_SOURCE, keyValuesOf } from "./security/index.js";
import type { KnownKeys } from "./security/index.js";
import { PUBLIC_KEY_HEAD, REPLACEMENT, cleanText, hideKeys, safeToken } from "./text-safety.js";

/** Longest path shown in a human line, in characters (as progress.ts). */
export const MAX_SHOWN_PATH = 200;

/** A recorded path for one line: key shapes hidden, control characters replaced, long paths cut. */
export function shownPath(text: string): string {
  const clean = finalLine(text);
  return clean.length > MAX_SHOWN_PATH ? `${clean.slice(0, MAX_SHOWN_PATH)}...` : clean;
}

/** A code or id as recorded (status, reason, permission, run id), or "?" when it holds anything else. */
export const token = safeToken;

// SP-2, DR-32 (a): every key shape hidden in output, the loose one included.
const KEY_SHAPE = new RegExp(KEY_MASK_SHAPE_SOURCE, "g");
const HIDDEN_KEY = "[key]";

/** A character that `cleanText` replaces (controls, line and paragraph separators, bidi controls). */
function isUnsafe(char: string): boolean {
  return char !== REPLACEMENT && cleanText(char) === REPLACEMENT;
}

/** A Unicode format character (zero-width space and joiners, soft hyphen, BOM), as `hideKeys` skips for key shapes. */
const FORMAT_CHAR = /^\p{Cf}$/u;

/**
 * `text` with the characters `skip` names left out (`joined`; the unsafe ones by default), and for
 * each code unit of it the index in `text` of that code unit (`origin`). rest-xr XR-3: each unit of a
 * character outside the BMP has its own index, so a span ending in one ends after its second unit, not
 * between the two (a key ending in it left its low surrogate after "[key]"). Text in the BMP is as before.
 */
function visibleView(text: string, skip: (char: string) => boolean = isUnsafe): { readonly joined: string; readonly origin: readonly number[] } {
  const visible: string[] = [];
  const origin: number[] = [];
  let index = 0;
  for (const char of text) {
    if (!skip(char)) {
      visible.push(char);
      for (let unit = 0; unit < char.length; unit += 1) origin.push(index + unit);
    }
    index += char.length;
  }
  return { joined: visible.join(""), origin };
}

/** The span in `text` of `length` code units of its visible view from `at`, the characters left out inside it included. */
function spanOf(origin: readonly number[], at: number, length: number): [number, number] {
  const start = origin[at] as number;
  const last = origin[at + length - 1] as number;
  return [start, last + 1];
}

/** A character left out of the second view: an unsafe one or a format character. */
const isUnsafeOrFormat = (char: string): boolean => isUnsafe(char) || FORMAT_CHAR.test(char);

/** The two views a key shape is looked for in: controls left out (as before), and controls and format characters left out. */
const SHAPE_VIEWS: readonly ((char: string) => boolean)[] = [isUnsafe, isUnsafeOrFormat];

/**
 * changes-held-key (HK-3): `text` as the kept lines look at it, the unsafe characters (line feeds, CR and TAB
 * included) and the format characters left out, with each code unit's index in `text` (`origin`).
 */
export function keptLinesView(text: string): { readonly joined: string; readonly origin: readonly number[] } {
  return visibleView(text, isUnsafeOrFormat);
}

/** A run's token as its records hold it (the run's gateway wrote it). */
const RECORD_TOKEN = new RegExp(PRIVACY_TOKEN_PATTERN_SOURCE, "g");

/**
 * report-runs-spans: the fewest characters of a current key beside a token (before and after it together)
 * taken as the key running through it; fewer than SHORT_KEY_SIDES must mix two kinds of characters.
 * hideKeys's measures for a key's piece beside a cut (output-key-pieces): ordinary text beside a token is
 * often a short word or number that a key may also begin or end with. (Moved here from report-core.ts by
 * changes-held-key, so recordPlaces and the kept lines share them.)
 */
const MIN_KEY_SIDES = 3;
const SHORT_KEY_SIDES = 6;

function keySides(piece: string): boolean {
  if (piece.length < MIN_KEY_SIDES) return false;
  return piece.length >= SHORT_KEY_SIDES || [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((kind) => kind.test(piece)).length >= 2;
}

/** For each code unit of `pattern`, the length of its longest proper start that also ends there (Knuth–Morris–Pratt). */
function failureTable(pattern: string): Int32Array {
  const fail = new Int32Array(pattern.length);
  for (let i = 1, k = 0; i < pattern.length; i += 1) {
    while (k > 0 && pattern.charCodeAt(i) !== pattern.charCodeAt(k)) k = fail[k - 1] as number;
    if (pattern.charCodeAt(i) === pattern.charCodeAt(k)) k += 1;
    fail[i] = k;
  }
  return fail;
}

/** The most code units of `pattern` from its start that `text` ends with (Knuth–Morris–Pratt: time in the two lengths, not their product). */
function startEndingText(pattern: string, text: string): number {
  const fail = failureTable(pattern);
  let k = 0;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    while (k > 0 && (k === pattern.length || pattern.charCodeAt(k) !== unit)) k = fail[k - 1] as number;
    if (k < pattern.length && pattern.charCodeAt(k) === unit) k += 1;
  }
  return k;
}

/** `text` with its code units in the reverse order. */
function reversedUnits(text: string): string {
  const units: string[] = [];
  for (let i = text.length - 1; i >= 0; i -= 1) units.push(text.charAt(i));
  return units.join("");
}

/**
 * report-runs-spans (recordPlaces's rule, moved here by changes-held-key): how far the current key `key` runs
 * through a token at [start, end) of `view`: the most of its first characters standing right before the
 * token (counted only past the key's public head, PUBLIC_KEY_HEAD; report-runs-fix, review L-1) and the most
 * of its last right after it, fewer than the whole key together. Null when those are too few (keySides).
 * changes-held-key review CH-2: the two are found by Knuth–Morris–Pratt over the at most M − 1 code units on
 * each side (M the key's length), the end on the reversed key and text, so one token and one key take time in
 * M, not M²; recordPlaces and the kept lines take time in T·N·M for T tokens and N current keys. Same answers
 * as the earlier loop, which tried every length from the longest down.
 */
export function keyAroundToken(view: string, start: number, end: number, key: string): { readonly before: number; readonly after: number } | null {
  const head = PUBLIC_KEY_HEAD.exec(key)?.[0].length ?? 0;
  const found = startEndingText(key, view.slice(Math.max(0, start - (key.length - 1)), start));
  const before = found > head ? found : 0;
  const room = Math.min(key.length - 1 - before, view.length - end);
  const after = room > 0 ? startEndingText(reversedUnits(key), reversedUnits(view.slice(end, end + room))) : 0;
  return keySides(key.slice(Math.min(head, before), before) + key.slice(key.length - after)) ? { before, after } : null;
}

/**
 * N-23(h): key-shaped text hidden before control characters are replaced. The key pattern is
 * looked for in the text with the unsafe characters left out, so a control character inside a key
 * cannot split it into two harmless-looking parts, and also with the format characters left out (as
 * `hideKeys` looks for key shapes; human-lines-key, changes-mask-review L1), so a zero-width space cannot
 * either. Both views are needed (human-lines-fix, review L-1): leaving a format character out can glue a
 * key to the word before it and take away the word start an OpenAI shape needs (`\b`), which the first
 * view keeps. The spans of both, taken in the text, are joined where they overlap, and each becomes
 * "[key]", the characters left out inside included. `hideKeys` runs afterwards as before.
 */
export function hideKeysAcrossControls(text: string): string {
  const spans: [number, number][] = [];
  for (const skip of SHAPE_VIEWS) {
    const { joined, origin } = visibleView(text, skip);
    for (const match of joined.matchAll(KEY_SHAPE)) spans.push(spanOf(origin, match.index, match[0].length));
  }
  if (spans.length === 0) return text;
  // Overlapping spans (the same key found in both views) become one; spans that only touch stay apart, as before.
  const merged: [number, number][] = [];
  for (const [start, end] of spans.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    const last = merged.at(-1);
    if (last !== undefined && start < last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  let out = "";
  let at = 0;
  for (const [start, end] of merged) {
    out += text.slice(at, start) + HIDDEN_KEY;
    at = end;
  }
  return out + text.slice(at);
}

/** A hidden span whose lines stay: each piece between its line feeds (CR LF kept as one) becomes "[key]". */
function hiddenKeepingLines(span: string): string {
  return span
    .split(/(\r?\n)/)
    .map((piece, index) => (index % 2 === 1 || piece.length === 0 ? piece : HIDDEN_KEY))
    .join("");
}

/**
 * changes-lines-mask: hideKeysAcrossControls for a text of several lines whose lines must stay (the
 * shown region of `codaryn changes`). Each current key value (`currentKey`, as `hideKeys` takes it)
 * is looked for in the text with the unsafe characters, line feeds included, and the format
 * characters left out (as `hideKeys` looks for key shapes), so a key split by a line break is found.
 * rest-xr XR-1: key shapes are looked for in both views hideKeysAcrossControls uses (SHAPE_VIEWS), line
 * feeds left out in each: leaving a format character out can glue a key to the word before it and take
 * away the word start an OpenAI shape needs (`\b`), which the view keeping format characters has; there
 * each shown line was too short a piece for the last step and the key showed. changes-held-key (HK-3):
 * a current key a record's token runs through (its registered value stands as the token) is found in the
 * same view by recordPlaces's measures (keyAroundToken), so a line break, TAB or format character between
 * the key's characters and the token cannot leave them shown; the token goes with it. All spans are hidden
 * together, so a key shape cannot take part of a current key and leave the rest (a `.` in it). Each
 * hidden span keeps its line feeds, and each piece between them becomes "[key]": the text keeps its
 * lines. A text with neither is given back as it is.
 */
export function hideKeysKeepingLines(text: string, currentKey: KnownKeys = null): string {
  const { joined, origin } = visibleView(text, isUnsafeOrFormat);
  const spans: [number, number][] = [];
  const tokens = [...joined.matchAll(RECORD_TOKEN)];
  for (const key of keyValuesOf(currentKey)) {
    const value = [...key].filter((char) => !isUnsafeOrFormat(char)).join("");
    if (value.length === 0) continue;
    // xmodel-mask-lows XM-1: each next look starts one past the last find, so two finds that share
    // characters (a value that ends as it begins) are both hidden; they are merged below.
    for (let at = joined.indexOf(value); at !== -1; at = joined.indexOf(value, at + 1)) spans.push(spanOf(origin, at, value.length));
    for (const token of tokens) {
      const around = keyAroundToken(joined, token.index, token.index + token[0].length, value);
      if (around !== null) spans.push(spanOf(origin, token.index - around.before, around.before + token[0].length + around.after));
    }
  }
  // Without a format character in the text the two views are the same, so the spans are as before.
  for (const skip of SHAPE_VIEWS) {
    const view = skip === isUnsafeOrFormat ? { joined, origin } : visibleView(text, skip);
    for (const match of view.joined.matchAll(KEY_SHAPE)) spans.push(spanOf(view.origin, match.index, match[0].length));
  }
  if (spans.length === 0) return text;
  // Overlapping or touching spans (a key shape inside a current key) become one.
  const merged: [number, number][] = [];
  for (const [start, end] of spans.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    const last = merged.at(-1);
    if (last !== undefined && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  let out = "";
  let at = 0;
  for (const [start, end] of merged) {
    out += text.slice(at, start) + hiddenKeepingLines(text.slice(start, end));
    at = end;
  }
  return out + text.slice(at);
}

/**
 * The last step for every line written for people: no key-shaped text (looked for first, across
 * control characters) and no control characters (a line cannot overwrite another or reorder itself).
 */
export function finalLine(text: string): string {
  return hideKeys(cleanText(hideKeysAcrossControls(text)), null);
}

/** `YYYY-MM-DD HH:MM:SS` in the local time zone (ux-design 6절: people read local time). */
export function formatLocalTime(ms: number): string {
  const date = new Date(ms);
  if (!Number.isFinite(date.getTime())) return "?";
  const pad = (n: number): string => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

const PLAIN_ARG = /^[A-Za-z0-9_\-.\/\\:~+@,=]+$/;
/** Characters double quotes keep literal in PowerShell, cmd and POSIX shells alike. */
const QUOTABLE_ARG = /^[^"`$%!\u0000-\u001f\u007f-\u009f]+$/u;

/**
 * A command line argument a person can copy into PowerShell, cmd or a POSIX shell: as it is when
 * it holds only plain characters, in double quotes when it has spaces or other characters that
 * double quotes keep literal in all three, and null when it cannot be written safely that way
 * (the caller then shows a placeholder).
 */
export function shellArg(value: string): string | null {
  if (value.length === 0 || cleanText(value) !== value) return null;
  if (PLAIN_ARG.test(value)) return value;
  return QUOTABLE_ARG.test(value) && !value.endsWith("\\") ? `"${value}"` : null;
}

/**
 * U-125: code point ranges, inclusive, of characters a terminal draws two columns wide: the East
 * Asian wide and fullwidth blocks (Hangul, kana, CJK ideographs and their symbols, fullwidth forms)
 * and the common emoji blocks. No dependency: a fixed table, as the Unicode East Asian Width data
 * gives them (`W` and `F`) for the blocks a Korean, Japanese or Chinese text uses.
 */
const WIDE_RANGES: readonly (readonly [number, number])[] = [
  [0x1100, 0x115f], // Hangul Jamo: initial consonants
  [0x2e80, 0x303e], // CJK radicals, Kangxi radicals, ideographic description, CJK symbols and punctuation
  [0x3040, 0xa4cf], // kana, Bopomofo, Hangul compatibility Jamo, Kanbun, CJK strokes, enclosed CJK, CJK ideographs, Yi
  [0xa960, 0xa97f], // Hangul Jamo Extended-A: initial consonants
  [0xac00, 0xd7a3], // Hangul syllables
  [0xf900, 0xfaff], // CJK compatibility ideographs
  [0xfe10, 0xfe19], // vertical forms
  [0xfe30, 0xfe6f], // CJK compatibility forms, small form variants
  [0xff00, 0xff60], // fullwidth forms
  [0xffe0, 0xffe6], // fullwidth signs
  [0x1f300, 0x1f64f], // emoji: symbols and pictographs, emoticons
  [0x1f900, 0x1f9ff], // emoji: supplemental symbols and pictographs
  [0x20000, 0x3fffd], // CJK ideographs, extensions B and later
];

/**
 * U-125: code point ranges, inclusive, of characters that take no column: combining marks (drawn on
 * the character before them), the Hangul Jamo vowels and final consonants that join an initial into
 * one syllable, the kana voiced sound marks, zero-width spaces and joiners, and variation selectors.
 * Looked up before WIDE_RANGES, so a mark inside a wide block still takes none.
 */
const ZERO_WIDTH_RANGES: readonly (readonly [number, number])[] = [
  [0x0300, 0x036f], // combining diacritical marks
  [0x1160, 0x11ff], // Hangul Jamo: vowels and final consonants (conjoining)
  [0x1ab0, 0x1aff], // combining diacritical marks extended
  [0x1dc0, 0x1dff], // combining diacritical marks supplement
  [0x200b, 0x200d], // zero width space, non-joiner, joiner
  [0x2060, 0x2060], // word joiner
  [0x20d0, 0x20ff], // combining diacritical marks for symbols
  [0x3099, 0x309a], // combining kana voiced and semi-voiced sound marks
  [0xd7b0, 0xd7ff], // Hangul Jamo Extended-B: vowels and final consonants (conjoining)
  [0xfe00, 0xfe0f], // variation selectors
  [0xfe20, 0xfe2f], // combining half marks
  [0xfeff, 0xfeff], // zero width no-break space
  [0xe0100, 0xe01ef], // variation selectors supplement
];

function inRanges(cp: number, ranges: readonly (readonly [number, number])[]): boolean {
  return ranges.some(([low, high]) => cp >= low && cp <= high);
}

/**
 * Columns the text takes in a terminal (U-125: the one width every table and fold of the human
 * output uses): a character in ZERO_WIDTH_RANGES counts 0, one in WIDE_RANGES (Hangul, CJK) 2,
 * any other 1. For ASCII text it is the length.
 */
export function displayWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    const cp = char.codePointAt(0) as number;
    width += inRanges(cp, ZERO_WIDTH_RANGES) ? 0 : inRanges(cp, WIDE_RANGES) ? 2 : 1;
  }
  return width;
}

/** U-125: spaces up to `width` columns, then `text` (a right-aligned cell); never cut. */
export function padStart(text: string, width: number): string {
  return " ".repeat(Math.max(0, width - displayWidth(text))) + text;
}

/** `text` followed by spaces up to `width` columns (displayWidth); never cut. */
export function padEnd(text: string, width: number): string {
  return text + " ".repeat(Math.max(0, width - displayWidth(text)));
}

/** U-14 (R-49 R49-L2): before every row of text a model wrote, so no row of it can pass for the tool's own line. */
export const MODEL_TEXT_PREFIX = "  | ";
/** The widest row of quoted model text, prefix included, in terminal columns (folded here, not by the terminal). */
export const MODEL_TEXT_COLUMNS = 76;
/** R-52 R52-L1: the width taken for a terminal that does not tell its width. */
export const MODEL_TEXT_FALLBACK_COLUMNS = 40;
/** The narrowest row folded for: the prefix and a few characters (a narrower terminal folds anyway). */
const MODEL_TEXT_MIN_COLUMNS = 8;

/**
 * R-52 R52-L1: the narrowest terminal the person's output goes to (stdout or stderr, whichever is a
 * terminal), MODEL_TEXT_FALLBACK_COLUMNS for a terminal that does not tell its width, or null when
 * neither is a terminal (a file or a pipe: nothing folds it here).
 */
export function terminalColumns(): number | null {
  const widths: number[] = [];
  for (const stream of [process.stdout, process.stderr]) {
    if (stream?.isTTY !== true) continue;
    const columns: unknown = stream.columns;
    widths.push(typeof columns === "number" && Number.isSafeInteger(columns) && columns > 0 ? columns : MODEL_TEXT_FALLBACK_COLUMNS);
  }
  return widths.length === 0 ? null : Math.min(...widths);
}

/** The widest row for a terminal `columns` wide: one column less (a row that fills the last column may fold), at most MODEL_TEXT_COLUMNS. */
function modelTextWidth(columns: number | null): number {
  if (columns === null || !Number.isFinite(columns)) return MODEL_TEXT_COLUMNS;
  return Math.max(MODEL_TEXT_MIN_COLUMNS, Math.min(MODEL_TEXT_COLUMNS, Math.floor(columns) - 1));
}

/** Every line break a terminal may honour: CR LF, LF, CR, VT, FF, NEL, and the line and paragraph separators. */
const MODEL_LINE_BREAK = /\r\n|[\n\r\v\f\u0085\u2028\u2029]/;
/** Characters that show nothing: zero-width spaces and joiners, the soft hyphen, the word joiner, the BOM, the Mongolian vowel separator. Shown as REPLACEMENT. */
const INVISIBLE = /[\u00ad\u180e\u200b-\u200d\u2060\ufeff]/g;
/** A run of white space of any kind (Unicode spaces, tabs). */
const WHITE_SPACE = /[\s\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]+/g;

/**
 * U-14 (R-49 R49-L2), DR-47: text a model wrote (a plan's summary, the agent's last message) as rows
 * for people. It is the model's own words, so every row starts with MODEL_TEXT_PREFIX. Runs of
 * white space become one space and invisible characters show as REPLACEMENT, so padding cannot place words at the
 * start of a terminal row; the text is folded here (at a space when there is one), so the terminal
 * does not fold it: R-52 R52-L1, for a terminal `columns` wide (by default the terminal's,
 * terminalColumns) one column narrower, at most MODEL_TEXT_COLUMNS, and MODEL_TEXT_COLUMNS when the
 * output is not a terminal. Key shapes and control characters are replaced as in every line for
 * people. At most `maxRows` rows; the rest are counted in a last "(+N)" row. No rows when nothing is
 * left to show.
 */
export function quoteModelText(text: string, maxRows: number, columns: number | null = terminalColumns()): string[] {
  const room = modelTextWidth(columns) - displayWidth(MODEL_TEXT_PREFIX);
  const rows: string[] = [];
  // R-52 R52-M2: key shapes over the whole text first, so a key split by LF, TAB or CRLF (which split
  // it into rows below) is still found; hideKeys skips control and format characters.
  for (const raw of hideKeys(text, null).split(MODEL_LINE_BREAK)) {
    // White space first (a tab is a space here, not a control character to mark), then the last step
    // of every line. R-52 R52-M1: an invisible character shows as REPLACEMENT; removing it could put a
    // value back together that was masked apart (a short registered value split by a zero-width space).
    const line = finalLine(raw.replace(INVISIBLE, REPLACEMENT).replace(WHITE_SPACE, " ")).trim();
    if (line.length === 0) continue;
    let row = "";
    let width = 0;
    for (const word of line.split(" ")) {
      const wordWidth = displayWidth(word);
      if (row.length > 0 && width + 1 + wordWidth <= room) {
        row += ` ${word}`;
        width += 1 + wordWidth;
        continue;
      }
      if (row.length > 0) rows.push(row);
      row = "";
      width = 0;
      // A word wider than a row is cut into rows.
      for (const char of word) {
        const charWidth = displayWidth(char);
        if (width + charWidth > room) {
          rows.push(row);
          row = "";
          width = 0;
        }
        row += char;
        width += charWidth;
      }
    }
    if (row.length > 0) rows.push(row);
  }
  const shown = rows.slice(0, Math.max(0, maxRows)).map((row) => `${MODEL_TEXT_PREFIX}${row}`);
  return rows.length > shown.length ? [...shown, `  … (+${rows.length - shown.length})`] : shown;
}
