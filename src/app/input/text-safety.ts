/**
 * Text that the CLI prints for people (progress lines, the report). Recorded text can hold
 * anything a model or a file name put there, so control characters that could drive a terminal
 * or reorder a line are replaced before printing, and key-shaped text is hidden.
 */

import { HIDDEN_KEY_MARKER, KEY_SEPARATOR_PATTERN_SOURCE, compactKeyText, keyLettersAndDigits, keyLikeSkeleton, safeModelText } from "../../contracts/index.js";
import type { MaskedText } from "../../contracts/index.js";
import { KEY_MASK_SHAPE_SOURCE, keyValuesOf } from "./security/index.js";
import type { KnownKeys } from "./security/index.js";

/** Shown in place of a replaced character. */
export const REPLACEMENT = "?";

function isUnsafeCodePoint(cp: number, keepLineBreaks: boolean): boolean {
  if (keepLineBreaks && (cp === 0x0a || cp === 0x09)) return false;
  if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) return true;
  // Line and paragraph separators, and bidirectional controls (they can reorder what is shown).
  if (cp === 0x2028 || cp === 0x2029 || cp === 0x061c || cp === 0x200e || cp === 0x200f) return true;
  return (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069);
}

/**
 * Replaces control characters. With `keepLineBreaks` LF and TAB stay (for code blocks); CR is
 * always replaced, so a line cannot overwrite itself.
 */
export function cleanText(text: string, keepLineBreaks = false): string {
  let out = "";
  for (const char of text) {
    out += isUnsafeCodePoint(char.codePointAt(0) as number, keepLineBreaks) ? REPLACEMENT : char;
  }
  return out;
}

/** A short identifier as recorded (ids, codes), or "?" when it holds anything else. */
export function safeToken(value: unknown): string {
  return typeof value === "string" && /^[A-Za-z0-9._:/-]{1,128}$/.test(value) ? value : REPLACEMENT;
}

/**
 * Hides anything with the shape of an Anthropic key, and the current key value, in printed text.
 * Defence in depth: the records are masked, but commands allowed during a run could have
 * written into them.
 */
/**
 * N-27 (c), review R-7 L-2: `hideKeys` applied to every string of a value before it is written as
 * JSON. In JSON text a control character becomes `\uXXXX`, so the check must see the strings
 * themselves, not the JSON.
 */
export function hideKeysInStrings<T>(value: T, currentKey: KnownKeys): T {
  const walk = (item: unknown): unknown => {
    if (typeof item === "string") return hideKeys(item, currentKey);
    if (Array.isArray(item)) return item.map(walk);
    if (typeof item === "object" && item !== null) {
      // output-key-pieces: a `text` beside `truncated: true` (EngineResult.finalMessage) ends where a cut stopped it.
      const cutAtEnd = (item as { readonly truncated?: unknown }).truncated === true;
      return Object.fromEntries(
        Object.entries(item).map(([name, child]) => [name, cutAtEnd && name === "text" && typeof child === "string" ? hideKeys(child, currentKey, { atEnd: true }) : walk(child)]),
      );
    }
    return item;
  };
  return walk(value) as T;
}

/** `text` without the code points `skip` names, and for each kept UTF-16 unit its index in `text`. */
function strippedOf(text: string, skip: (cp: number, char: string) => boolean): { readonly stripped: string; readonly kept: readonly number[] } {
  const kept: number[] = [];
  let stripped = "";
  for (let index = 0; index < text.length; ) {
    const cp = text.codePointAt(index) as number;
    const size = cp > 0xffff ? 2 : 1;
    const char = text.slice(index, index + size);
    if (!skip(cp, char)) {
      for (let k = 0; k < size; k += 1) kept.push(index + k);
      stripped += char;
    }
    index += size;
  }
  return { stripped, kept };
}

/**
 * output-key-pieces (D6, privacy.md 5 and 13): the shortest piece of a current key hidden where a cut
 * left it. A shorter piece stays: it tells little of the key, and ordinary text would match it more often.
 */
const MIN_KEY_PIECE = 3;
/**
 * output-key-pieces: a piece shorter than this must mix two kinds of characters (lower case, upper
 * case, digits, others) to be hidden. Ordinary text cut before a mark often ends in a short word
 * ("the", "test") or number that a key may also begin or end with; a random key's piece seldom is one
 * kind only. Measured on this repository's own lines (output-key-pieces-codex1-01).
 */
const SHORT_KEY_PIECE = 6;

/**
 * output-key-pieces: the public head of a key format (contracts/config.ts ANTHROPIC_KEY_FORMAT and
 * OPENAI_PREFIXED shapes: `sk-ant-` and its `api03-` style part, `sk-proj-`, `sk-svcacct-`, `sk-admin-`,
 * or the plain `sk-`). Every key of that format begins so, and text names the formats as `sk-ant-…`, so a
 * key's first characters are a piece only past its head.
 */
const PUBLIC_KEY_HEAD = /^sk-(?:ant-(?:[a-z]{2,8}[0-9]{2}-)?|proj-|svcacct-|admin-)?/;

function mixesKinds(piece: string): boolean {
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((kind) => kind.test(piece)).length;
  return piece.length >= SHORT_KEY_PIECE || kinds >= 2;
}

/**
 * output-key-pieces: the marks a cut leaves in a text. A current key the engine does not know (not
 * registered) can be cut there, so the piece next to a mark is no longer the whole key. `after`: a
 * piece can also start right after the mark.
 * - the evidence's omission note (src/engine/feedback.ts cutMiddle): a head's end before it, a tail's start after it;
 * - the evidence's capture note (src/engine/feedback.ts EVIDENCE_CAPTURE_NOTE): an end before it;
 * - `…`: a Markdown evidence item cut (src/contracts/verify.ts cutEvidenceText);
 * - `..."`: a verifier's cut JSON literal (src/verify describeText and shownName).
 */
const CUT_MARKS: readonly { readonly pattern: RegExp; readonly after: boolean }[] = [
  { pattern: /\n\[\.\.\. \d+ bytes omitted \.\.\.\]\n/g, after: true },
  { pattern: /\n\[\.\.\. output past the capture limit omitted \.\.\.\]/g, after: false },
  { pattern: /…/g, after: false },
  { pattern: /\.\.\."/g, after: false },
];

/**
 * output-key-pieces: what hideKeys knows of how `text` was cut. `atEnd`: it ends where a cut stopped
 * it (a final message marked `truncated`), so its end may be a key's first characters. Ordinary text
 * may end as a key begins, so the end is looked at only when it is marked so.
 */
export interface KeyCutMarks {
  readonly atEnd?: boolean;
}

const shapedForms = new Map<string, string | null>();

/**
 * output-key-pieces: what a key-shape step (the engine's safeModelText, as in the final message and the
 * plan summary) leaves of `key`, such as `[key].Zq9` for a key whose first characters have a key shape;
 * null when it leaves the key as it is or hides all of it.
 */
function shapedForm(key: string): string | null {
  let form = shapedForms.get(key);
  if (form === undefined) {
    const shaped = safeModelText(key, (text) => ({ ok: true, text: text as MaskedText }));
    form = shaped === null || shaped === key || shaped === HIDDEN_KEY_MARKER ? null : shaped;
    shapedForms.set(key, form);
  }
  return form;
}

/**
 * output-key-pieces: spans of what a cut or a key-shape step left of each current key in `text`: the
 * shape step's form anywhere, and a key's first (MIN_KEY_PIECE or more) characters right before a cut
 * mark or at a marked end, or its last characters right after a mark. Each also for the shape step's form.
 */
function keyPieceSpans(text: string, keys: readonly string[], cut: KeyCutMarks): [number, number][] {
  const spans: [number, number][] = [];
  if (keys.length === 0) return spans;
  const ends: number[] = [];
  const starts: number[] = [];
  for (const { pattern, after } of CUT_MARKS) {
    for (const match of text.matchAll(pattern)) {
      ends.push(match.index);
      if (after) starts.push(match.index + match[0].length);
    }
  }
  if (cut.atEnd === true) ends.push(text.length);
  for (const key of keys) {
    const shaped = shapedForm(key);
    if (shaped !== null) {
      for (let at = text.indexOf(shaped); at !== -1; at = text.indexOf(shaped, at + shaped.length)) spans.push([at, at + shaped.length]);
    }
    for (const form of shaped === null ? [key] : [key, shaped]) {
      const head = PUBLIC_KEY_HEAD.exec(form)?.[0].length ?? 0;
      for (const end of ends) {
        for (let length = Math.min(form.length - 1, end); length >= head + MIN_KEY_PIECE; length -= 1) {
          if (text.startsWith(form.slice(0, length), end - length) && mixesKinds(form.slice(head, length))) {
            spans.push([end - length, end]);
            break;
          }
        }
      }
      for (const start of starts) {
        for (let length = Math.min(form.length - 1, text.length - start); length >= MIN_KEY_PIECE; length -= 1) {
          if (text.startsWith(form.slice(form.length - length), start) && mixesKinds(form.slice(form.length - length))) {
            spans.push([start, start + length]);
            break;
          }
        }
      }
    }
  }
  return spans;
}

/** DR-40 (a): Unicode format characters (zero-width space and joiners, soft hyphen, BOM): invisible. */
const FORMAT_CHAR = /^\p{Cf}$/u;
/** DR-40 (a): every character that can split a key (the contract's KEY_SEPARATOR_PATTERN_SOURCE: white space, Cc, Cf). */
const SPLITTER_CHAR = new RegExp(`^${KEY_SEPARATOR_PATTERN_SOURCE}$`, "u");

/**
 * Key shapes and the current key values hidden as `[key]` (see above). output-key-pieces (D6): also
 * what an earlier cut or key-shape step left of a current key: the shape step's form (`[key].Zq9`),
 * and a key's first or last MIN_KEY_PIECE or more characters next to a cut mark (CUT_MARKS) or at the
 * end when `cut.atEnd` says the text was cut there. The records stay as they are; only what is shown changes.
 */
export function hideKeys(text: string, currentKey: KnownKeys, cut: KeyCutMarks = {}): string {
  const spans: [number, number][] = [];
  const adder =
    (kept: readonly number[]) =>
    (start: number, length: number): void => {
      const from = kept[start];
      const to = kept[start + length - 1];
      if (from !== undefined && to !== undefined) spans.push([from, to + 1]);
    };
  // N-23 (review R-2 L-5), DR-40 (a): key shapes with control and format characters skipped, so a
  // key broken by one (`sk-ant-AB<BEL>CDEF...`, a zero-width space, a soft hyphen) is still found.
  // Visible whitespace stays: removing it would glue a key to the word before it and lose the
  // shape's word start. The span covers the skipped characters too.
  const forShapes = strippedOf(text, (cp, char) => isUnsafeCodePoint(cp, false) || FORMAT_CHAR.test(char));
  const addShape = adder(forShapes.kept);
  // SP-2, DR-32 (a): every hiding shape (the loose one too).
  for (const match of forShapes.stripped.matchAll(new RegExp(KEY_MASK_SHAPE_SOURCE, "g"))) addShape(match.index, match[0].length);
  // Every given key value (every key variable that is set), with every key-splitting character
  // skipped as well (DR-40 (a): a registered value split by a line break or a space is still found).
  const forValues = strippedOf(text, (cp, char) => isUnsafeCodePoint(cp, false) || SPLITTER_CHAR.test(char));
  const addValue = adder(forValues.kept);
  // DR-42 (a): and with every character but ASCII letters and digits skipped (a value split by a
  // variation selector, a combining grapheme joiner, a Hangul filler, a middle dot...), as the
  // refusal check compares them. DR-43 (c), R-32 L-1: only for a key-like value (keyLikeSkeleton),
  // so a phrase kept in a key variable does not hide a sentence with the same words.
  const forSkeletons = strippedOf(text, (cp) => !(cp < 0x80 && /[A-Za-z0-9]/.test(String.fromCharCode(cp))));
  const addSkeleton = adder(forSkeletons.kept);
  const keys = keyValuesOf(currentKey);
  for (const key of keys) {
    const joined = compactKeyText(key);
    for (let at = forValues.stripped.indexOf(joined); at !== -1; at = forValues.stripped.indexOf(joined, at + joined.length)) addValue(at, joined.length);
    const skeleton = keyLettersAndDigits(key);
    if (!keyLikeSkeleton(skeleton)) continue;
    for (let at = forSkeletons.stripped.indexOf(skeleton); at !== -1; at = forSkeletons.stripped.indexOf(skeleton, at + skeleton.length)) addSkeleton(at, skeleton.length);
  }
  spans.push(...keyPieceSpans(text, keys, cut));
  if (spans.length === 0) return text;
  spans.sort((a, b) => a[0] - b[0]);
  let out = "";
  let cursor = 0;
  for (const [start, end] of spans) {
    if (end <= cursor) continue;
    if (start >= cursor) out += `${text.slice(cursor, start)}[key]`;
    cursor = end;
  }
  return out + text.slice(cursor);
}
