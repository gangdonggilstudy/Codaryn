/**
 * Text that the CLI prints for people (progress lines, the report). Recorded text can hold
 * anything a model or a file name put there, so control characters that could drive a terminal
 * or reorder a line are replaced before printing, and key-shaped text is hidden.
 */

import { HIDDEN_KEY_MARKER, KEY_SEPARATOR_PATTERN_SOURCE, compactKeyText, keyLettersAndDigits, keyLikeSkeleton, safeModelText } from "../../contracts/index.js";
import { PRIVACY_TOKEN_PATTERN_SOURCE } from "../../contracts/index.js";
import type { MaskedText, PrivacyGateway } from "../../contracts/index.js";
import { KEY_MASK_SHAPE_SOURCE, keyValuesOf } from "./security/index.js";
import type { KnownKeys } from "./security/index.js";
import { keptLinesView } from "./format.js";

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
      return Object.fromEntries(
        Object.entries(item).map(([name, child]) => [name, isCutFinalMessage(name, child) ? cutFinalMessage(child, (text) => hideKeys(text, currentKey, { atEnd: true }), walk) : walk(child)]),
      );
    }
    return item;
  };
  return walk(value) as T;
}

/**
 * output-key-pieces: a final message marked cut (EngineResult.finalMessage: `{ text, truncated: true }`)
 * ends where the engine's cut stopped it, so its end is looked at for a key's first characters.
 * key-pieces-tail (review L-3): only the field named `finalMessage`, not any text beside `truncated`
 * (evidence and a run_command result say `truncated` of a cut in the middle or of a stream).
 */
function isCutFinalMessage(name: string, child: unknown): child is { readonly text: string; readonly truncated: true } {
  if (name !== "finalMessage" || typeof child !== "object" || child === null) return false;
  const message = child as { readonly text?: unknown; readonly truncated?: unknown };
  return message.truncated === true && typeof message.text === "string";
}

/** The final message with its text shown by `atEnd` and its other fields by `walk`. */
function cutFinalMessage(message: object, atEnd: (text: string) => string, walk: (item: unknown) => unknown): unknown {
  return Object.fromEntries(Object.entries(message).map(([name, child]) => [name, name === "text" && typeof child === "string" ? atEnd(child) : walk(child)]));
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
export const PUBLIC_KEY_HEAD = /^sk-(?:ant-(?:[a-z]{2,8}[0-9]{2}-)?|proj-|svcacct-|admin-)?/;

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
  /**
   * mask-fp-cost (PM, output-key-pieces review L-2): `false` for a text shown as written (the GUI file
   * view, a listed name), which no cut and no key-shape step made: neither the shape step's form nor a
   * key's piece next to a cut mark is looked for there (`…` is the person's own text, and a match would
   * make the file read-only). Whole keys and key shapes are hidden as before.
   */
  readonly pieces?: false;
}

/**
 * mask-fp-cost (output-key-pieces review L-4): at most this many keys' shape forms are kept, the oldest
 * dropped first, so a long-lived process (the GUI host) does not keep every key value it has seen.
 */
const MAX_SHAPED_FORMS = 8;
const shapedForms = new Map<string, string | null>();

/**
 * output-key-pieces: what a key-shape step (the engine's safeModelText, as in the final message and the
 * plan summary) leaves of `key`, such as `[key].Zq9` for a key whose first characters have a key shape;
 * null when it leaves the key as it is or hides all of it. xmodel-mask-lows XM-2: null too when it leaves
 * nothing (a key of invisible characters only): an empty form would be found at the same place for ever.
 */
function shapedForm(key: string): string | null {
  let form = shapedForms.get(key);
  if (form === undefined) {
    const shaped = safeModelText(key, (text) => ({ ok: true, text: text as MaskedText }));
    form = shaped === null || shaped.length === 0 || shaped === key || shaped === HIDDEN_KEY_MARKER ? null : shaped;
    if (shapedForms.size >= MAX_SHAPED_FORMS) {
      const oldest = shapedForms.keys().next();
      if (oldest.done !== true) shapedForms.delete(oldest.value);
    }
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
      // xmodel-mask-lows XM-1: each next look starts one past the last find, so a find that starts inside
      // the one before (a form that ends as it begins) is taken too; the spans are united where they are used.
      for (let at = text.indexOf(shaped); at !== -1; at = text.indexOf(shaped, at + 1)) spans.push([at, at + shaped.length]);
    }
    for (const form of shaped === null ? [key] : [key, shaped]) {
      const head = PUBLIC_KEY_HEAD.exec(form)?.[0].length ?? 0;
      for (const end of ends) {
        // key-pieces-tail (review L-4): the piece's last character first, before a slice is made.
        for (let length = Math.min(form.length - 1, end); length >= head + MIN_KEY_PIECE; length -= 1) {
          if (text.charCodeAt(end - 1) === form.charCodeAt(length - 1) && text.startsWith(form.slice(0, length), end - length) && mixesKinds(form.slice(head, length))) {
            spans.push([end - length, end]);
            break;
          }
        }
      }
      for (const start of starts) {
        for (let length = Math.min(form.length - 1, text.length - start); length >= MIN_KEY_PIECE; length -= 1) {
          if (text.charCodeAt(start) === form.charCodeAt(form.length - length) && text.startsWith(form.slice(form.length - length), start) && mixesKinds(form.slice(form.length - length))) {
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
 * shape-two-views: every word start (`\b`) a hiding shape asks for comes right before `sk-`
 * (API_KEY_MASK_PATTERN_SOURCES; the OpenAI shapes and the first Anthropic refusal shape).
 */
const SHAPE_START = "sk-";
/** A UTF-16 unit that is a word character for `\b` (the shapes are matched without the `u` flag). */
const WORD_UNIT = /^[A-Za-z0-9_]$/;
/**
 * shape-two-views: every hiding shape with its word start taken as met, matched only where it is put
 * (sticky): the shapes' `\b` all stand right before SHAPE_START, and these matches start there.
 */
const SHAPE_AT = new RegExp(KEY_MASK_SHAPE_SOURCE.replaceAll("\\b", ""), "y");

/**
 * shape-two-views (after cross-model review XR-1): in the shape view (`stripped`, with each kept unit's
 * index in the text in `kept`), the shapes that start where characters were left out between a word
 * character and SHAPE_START, each given to `add` (start and length in `stripped`). Leaving those characters
 * out glued a shape to the word before it, so its word start was gone (`x<U+200B>sk-proj-…`, a word, a tab
 * and a key); at such a place the shape is matched as if a word start were there. Only its start is taken
 * so: its body is read on in the shape view, so a key split inside by such a character is found too, and
 * so is a project key whose body itself holds a word character, such a character and SHAPE_START
 * (cross-model review SV-1: a boundary put at each such place split that key, and neither view found it).
 * A place inside a shape found here is not looked at again: a shape starting there would end with it (the
 * shapes' bodies run to the end of the same characters), and the look stays linear in the text.
 */
function gluedShapes(stripped: string, kept: readonly number[], add: (start: number, length: number) => void): void {
  for (let at = 1; at < stripped.length; at += 1) {
    if ((kept[at] as number) - (kept[at - 1] as number) <= 1 || !WORD_UNIT.test(stripped.charAt(at - 1)) || !stripped.startsWith(SHAPE_START, at)) continue;
    SHAPE_AT.lastIndex = at;
    const match = SHAPE_AT.exec(stripped);
    if (match === null) continue;
    add(at, match[0].length);
    at += match[0].length - 1;
  }
}

/**
 * Key shapes and the current key values hidden as `[key]` (see above). output-key-pieces (D6): also
 * what an earlier cut or key-shape step left of a current key: the shape step's form (`[key].Zq9`),
 * and a key's first or last MIN_KEY_PIECE or more characters next to a cut mark (CUT_MARKS) or at the
 * end when `cut.atEnd` says the text was cut there. The records stay as they are; only what is shown changes.
 */
export function hideKeys(text: string, currentKey: KnownKeys, cut: KeyCutMarks = {}): string {
  const spans = keySpans(text, currentKey, cut);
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

/** The places hideKeys hides in `text` (start and end, unsorted, may overlap). */
function keySpans(text: string, currentKey: KnownKeys, cut: KeyCutMarks): [number, number][] {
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
  // shape-two-views: and the shapes that start where characters were left out between a word and `sk-`
  // (gluedShapes), where leaving them out glued the shape to the word. None where there is no such place.
  gluedShapes(forShapes.stripped, forShapes.kept, addShape);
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
  // xmodel-mask-lows XM-1: each next look starts one past the last find, so two finds of one value that
  // share characters (a value that ends as it begins) are both hidden; hideKeys and maskAndHide unite them.
  // XM-2: a value that is empty in a form (blank, control and format characters only) is not looked for in
  // that form, as the refusal check skips it (contracts createKeyValueCheck); keyLikeSkeleton refuses an
  // empty skeleton (fewer than MIN_KEY_SKELETON_LENGTH letters and digits).
  for (const key of keys) {
    const joined = compactKeyText(key);
    if (joined.length > 0) {
      for (let at = forValues.stripped.indexOf(joined); at !== -1; at = forValues.stripped.indexOf(joined, at + 1)) addValue(at, joined.length);
    }
    const skeleton = keyLettersAndDigits(key);
    if (!keyLikeSkeleton(skeleton)) continue;
    for (let at = forSkeletons.stripped.indexOf(skeleton); at !== -1; at = forSkeletons.stripped.indexOf(skeleton, at + 1)) addSkeleton(at, skeleton.length);
  }
  // key-pieces-tail (review L-4, X-2): no spread of an array of unknown size into a call.
  if (cut.pieces !== false) for (const span of keyPieceSpans(text, keys, cut)) spans.push(span);
  return spans;
}

/** shared-mask-spans: a registered value's place in a text, and what stands for it there (a token, `[secret]`). */
export interface RegisteredPlace {
  readonly start: number;
  readonly end: number;
  readonly mark: string;
}

/** shared-mask-spans: the registered values' places in a text, in order; null when it cannot be masked. */
export type RegisteredPlaces = (text: string) => readonly RegisteredPlace[] | null;

const TOKENS = new RegExp(PRIVACY_TOKEN_PATTERN_SOURCE, "g");
/**
 * A token a text already holds: a whole token, or one from another gateway (a run's, in its records)
 * whose marker this gateway masked, which then reads `[[<this gateway's token>:<the other's hex>]]`.
 */
const HELD_TOKENS = new RegExp(`\\[\\[(?:${PRIVACY_TOKEN_PATTERN_SOURCE}|CODARYN_SECRET):[0-9a-f]{16}\\]\\]`, "g");

/**
 * shared-mask-spans: the places the gateway masks in a text. The gateway gives its masked text only, so
 * the text is lined up with it: the text between tokens is the text as written, and each token stands
 * for the shortest stretch that, masked alone, gives that token (within one gateway a matched string
 * always gets the same token; a token already in the text stands for itself). Null when the gateway
 * cannot mask the text or the two cannot be lined up.
 */
export function gatewayPlaces(privacy: PrivacyGateway): RegisteredPlaces {
  const maskOf = (text: string): string | null => {
    try {
      const masked = privacy.mask(text);
      return masked.ok ? masked.text : null;
    } catch {
      return null;
    }
  };
  return (text) => {
    const masked = maskOf(text);
    if (masked === null) return null;
    if (masked === text && !masked.includes("[[")) return [];
    const tokens = [...masked.matchAll(TOKENS)];
    const places: RegisteredPlace[] = [];
    let at = 0;
    let cursor = 0;
    for (let i = 0; i < tokens.length; i += 1) {
      const match = tokens[i] as RegExpMatchArray & { index: number };
      const token = match[0];
      const before = masked.slice(cursor, match.index);
      if (!text.startsWith(before, at)) return null;
      at += before.length;
      cursor = match.index + token.length;
      const nextToken = tokens[i + 1] as (RegExpMatchArray & { index: number }) | undefined;
      const after = masked.slice(cursor, nextToken === undefined ? masked.length : nextToken.index);
      let end = -1;
      if (nextToken === undefined) {
        const last = text.length - after.length;
        if (last > at && text.endsWith(after) && maskOf(text.slice(at, last)) === token) end = last;
      } else {
        end = tokenEnd(text, at, token, maskOf);
        if (end >= 0 && !text.startsWith(after, end)) end = -1;
      }
      if (end < 0) return null;
      places.push({ start: at, end, mark: token });
      at = end;
    }
    return text.slice(at) === masked.slice(cursor) ? places : null;
  };
}

/**
 * mask-fp-cost (shared-mask-spans review): where the stretch `token` stands for ends, when it starts at
 * `at`: the shortest window from `at` whose masked form begins with `token`. Shorter windows hold only part
 * of the matched string, longer ones begin with the same token, so the window is doubled until it does and
 * then halved back. Its cost follows the stretch, not the text: trying each place the next raw text appears
 * took a mask of a growing slice each time and reached the end of the text when nothing matched. -1 when
 * no window does (or the gateway cannot mask).
 */
function tokenEnd(text: string, at: number, token: string, maskOf: (text: string) => string | null): number {
  const room = text.length - at;
  const begins = (width: number): boolean | null => {
    const masked = maskOf(text.slice(at, at + width));
    return masked === null ? null : masked.startsWith(token);
  };
  let low = 0;
  let high = 1;
  for (;;) {
    const width = Math.min(high, room);
    const found = begins(width);
    if (found === null) return -1;
    if (found) {
      high = width;
      break;
    }
    if (width >= room) return -1;
    low = width;
    high = width * 2;
  }
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    const found = begins(middle);
    if (found === null) return -1;
    if (found) high = middle;
    else low = middle;
  }
  return at + high;
}

/**
 * shared-mask-spans: the places of `values` of `minLength` or more characters, each standing as `mark`
 * (the models output's scrub: exact, `[secret]`). Overlapping values are united by maskAndHide.
 * xmodel-mask-lows XM-1: two finds of one value that share characters are both places (one look per
 * character, as the privacy gateway looks), so the second is not left shown past the first's mark.
 */
export function exactPlaces(values: readonly string[], mark: string, minLength = 8): RegisteredPlaces {
  return (text) => {
    const places: RegisteredPlace[] = [];
    for (const value of values) {
      if (value.length < minLength) continue;
      for (let at = text.indexOf(value); at !== -1; at = text.indexOf(value, at + 1)) places.push({ start: at, end: at + value.length, mark });
    }
    return places.sort((a, b) => a.start - b.start);
  };
}

/** Stands for a registered place when a key holding a registered value is looked for (not a character text holds). */
const PLACE_MARK = "￿";

/** `places` sorted and united where they overlap or touch (marks dropped). */
function unitedPlaces(places: readonly RegisteredPlace[]): RegisteredPlace[] {
  const sorted = [...places].sort((a, b) => a.start - b.start);
  const out: RegisteredPlace[] = [];
  for (const place of sorted) {
    const last = out[out.length - 1];
    if (last !== undefined && place.start <= last.end) out[out.length - 1] = { start: last.start, end: Math.max(last.end, place.end), mark: "" };
    else out.push({ start: place.start, end: place.end, mark: "" });
  }
  return out;
}

/** `text` with each registered place as PLACE_MARK, and for each of its characters the text's start and end. */
function placesView(text: string, places: readonly RegisteredPlace[]): { readonly view: string; readonly starts: number[]; readonly ends: number[] } {
  let view = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let at = 0;
  for (const place of unitedPlaces(places)) {
    if (place.start < at) continue;
    for (; at < place.start; at += 1) {
      view += text[at];
      starts.push(at);
      ends.push(at + 1);
    }
    view += PLACE_MARK;
    starts.push(place.start);
    ends.push(place.end);
    at = place.end;
  }
  for (; at < text.length; at += 1) {
    view += text[at];
    starts.push(at);
    ends.push(at + 1);
  }
  return { view, starts, ends };
}

/**
 * shared-mask-spans (reviews models-mask-order L1, display-mask-fix Low-1, Low-3, Low-4): `text` for an
 * output or a screen, masked in one pass over the text as written. The registered values' places (from
 * `registered`), the current key values and the key shapes (as hideKeys finds them, `cut` included), and
 * each current key that holds a registered value as `registered` leaves it (on the text with each
 * registered place as one mark, so a token the text already holds counts, as in a record) are united;
 * each run of places that overlap or touch becomes one mark: `[key]` when a key's place reaches past the
 * registered places in it, else the registered marks (a key registered itself stays its token, as before).
 * Masked in steps, a token or `[key]` of one step broke the next step's match and the rest of a value
 * showed. Without a key and a registered value meeting, the text is as hideKeys of the masked text shows
 * it. Null when `registered` cannot mask the text.
 */
export function maskAndHide(text: string, registered: RegisteredPlaces, currentKey: KnownKeys, cut: KeyCutMarks = {}): string | null {
  const places = registered(text);
  if (places === null) return null;
  const keyPlaces = keySpans(text, currentKey, cut);
  const held = keyValuesOf(currentKey).map((key) => ({ key, inner: registered(key) }));
  if (held.some(({ inner }) => inner === null)) return null;
  // A token the text already holds (a record's, from the run's gateway) is a registered place too when
  // a key is looked for, also when this gateway masked the marker inside it (HELD_TOKENS).
  const viewPlaces = [...places, ...[...text.matchAll(HELD_TOKENS)].map((match) => ({ start: match.index, end: match.index + match[0].length, mark: "" }))];
  if (viewPlaces.length > 0) {
    const { view, starts, ends } = placesView(text, viewPlaces);
    // Held keys use the same skipped characters as record token-side matching.
    const kept = keptLinesView(view);
    for (const { key, inner } of held) {
      if (inner === null || inner.length === 0) continue;
      const form = keptLinesView(placesView(key, inner).view).joined;
      if (form.split(PLACE_MARK).join("").length === 0) continue;
      // xmodel-mask-lows XM-1: finds that share characters are all taken (the groups below unite them).
      for (let at = kept.joined.indexOf(form); at !== -1; at = kept.joined.indexOf(form, at + 1)) {
        keyPlaces.push([starts[kept.origin[at] as number] as number, ends[kept.origin[at + form.length - 1] as number] as number]);
      }
    }
  }
  if (keyPlaces.length === 0 && places.length === 0) return text;
  const all = [...places.map((place) => ({ ...place, key: false })), ...keyPlaces.map(([start, end]) => ({ start, end, mark: HIDDEN_KEY_MARKER, key: true }))];
  all.sort((a, b) => a.start - b.start || b.end - a.end);
  let out = "";
  let cursor = 0;
  for (let i = 0; i < all.length; ) {
    const first = all[i] as (typeof all)[number];
    let end = first.end;
    const group = [first];
    for (i += 1; i < all.length && (all[i] as (typeof all)[number]).start <= end; i += 1) {
      const next = all[i] as (typeof all)[number];
      group.push(next);
      end = Math.max(end, next.end);
    }
    out += text.slice(cursor, first.start);
    const inner = group.filter((place) => !place.key);
    // xmodel-mask-lows XM-3: whether the registered places cover a key's place, with the places united
    // once (in start order, touching ones too) and a cursor that only moves forward, as the key places
    // come in start order too. Looking through every registered place for each key place took time
    // growing with the square of a run of registered current keys side by side. Same answers: a start is
    // covered as far as the united place it falls in reaches.
    const united: { start: number; end: number }[] = [];
    for (const place of inner) {
      const last = united[united.length - 1];
      if (last !== undefined && place.start <= last.end) last.end = Math.max(last.end, place.end);
      else united.push({ start: place.start, end: place.end });
    }
    let next = 0;
    const covered = (start: number, stop: number): boolean => {
      while (next < united.length && (united[next] as { end: number }).end <= start) next += 1;
      const around = united[next];
      return stop <= start || (around !== undefined && around.start <= start && around.end >= stop);
    };
    if (inner.length > 0 && group.every((place) => !place.key || covered(place.start, place.end))) {
      let reach = -1;
      for (const place of inner) {
        if (place.start >= reach) out += place.mark;
        reach = Math.max(reach, place.end);
      }
    } else {
      out += HIDDEN_KEY_MARKER;
    }
    cursor = end;
  }
  return out + text.slice(cursor);
}

/**
 * key-pieces-tail (cli-lows L2): `text` with the registered places only, no key pass: places that overlap
 * are one mark (the first's), places that touch keep one each, as scrub wrote two whole values side by
 * side. Overlapping values left the part of one the other did not cover when replaced one by one.
 * Null when `registered` cannot mask the text.
 */
export function markRegistered(text: string, registered: RegisteredPlaces): string | null {
  const places = registered(text);
  if (places === null) return null;
  if (places.length === 0) return text;
  const sorted = [...places].sort((a, b) => a.start - b.start || b.end - a.end);
  let out = "";
  let cursor = 0;
  for (const place of sorted) {
    if (place.start < cursor) {
      cursor = Math.max(cursor, place.end);
      continue;
    }
    out += `${text.slice(cursor, place.start)}${place.mark}`;
    cursor = place.end;
  }
  return out + text.slice(cursor);
}

/** shared-mask-spans: maskAndHide on every string of a value (field names kept), as hideKeysInStrings; null when one cannot be masked. */
export function maskAndHideInStrings<T>(value: T, registered: RegisteredPlaces, currentKey: KnownKeys): T | null {
  let failed = false;
  const one = (text: string, cut: KeyCutMarks): string => {
    const shown = maskAndHide(text, registered, currentKey, cut);
    if (shown === null) failed = true;
    return shown ?? "";
  };
  const walk = (item: unknown): unknown => {
    if (typeof item === "string") return one(item, {});
    if (Array.isArray(item)) return item.map(walk);
    if (typeof item === "object" && item !== null) {
      return Object.fromEntries(Object.entries(item).map(([name, child]) => [name, isCutFinalMessage(name, child) ? cutFinalMessage(child, (text) => one(text, { atEnd: true }), walk) : walk(child)]));
    }
    return item;
  };
  const out = walk(value) as T;
  return failed ? null : out;
}
