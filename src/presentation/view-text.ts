/**
 * plan-view-held-key-02 (cross-model review PV-1): a plan view's text with the key values set now hidden
 * as a run's records show them, for the CLI's plan view and apply question (src/cli/human/changes-plan.ts,
 * src/cli/plan-commands.ts) and the app layer's plan summary (src/app/plan-view.ts planSummary). Moved
 * here from src/cli/human/changes-plan.ts as it was (fix-cli-held-key, HK-2, CK-1 to CK-3), so the app
 * layer can use it too; the CLI's text is the same, byte for byte.
 */

import { HIDDEN_KEY_MARKER, PRIVACY_TOKEN_FRAGMENT_PATTERN_SOURCE, PRIVACY_TOKEN_PATTERN_SOURCE } from "../contracts/index.js";
import type { KnownKeys } from "../app/input/security/index.js";
import { hideKeys, maskAndHide } from "../app/input/text-safety.js";
import type { RegisteredPlace } from "../app/input/text-safety.js";
import { recordPlaces } from "./report-core.js";

/**
 * A token another gateway issued, as a later gateway masks it again: that gateway takes the token's marker
 * (a `CODARYN_SECRET` fragment it did not issue) as a protected span, so the token reads
 * `[[<its own token>:<the first token's hex>]]` (src/privacy/index.ts; text-safety.ts calls it a held token).
 */
export const REMASKED_TOKEN = new RegExp(`\\[\\[(?:${PRIVACY_TOKEN_PATTERN_SOURCE}):([0-9a-f]{16})\\]\\]`, "g");

/**
 * plan-view-held-key-03 (re-review P2-1): viewText's answer for a text whose tokens are nested deeper than one
 * remasking (a stored remasked token, masked again by the view: the reading below takes one layer only). The
 * text is closed: the app gives no summary, the CLI shows NESTED_TOKEN_TEXT (or its catalog's words) and does
 * not fall back to hideKeys, which would leave the key's letters beside the token.
 */
export const NESTED_TOKEN: unique symbol = Symbol("view text: a token nested deeper than one remasking");

/** What the CLI shows for such a text in English (the catalog's `changes.unavailable.mask_failed`, kept equal by a test). */
export const NESTED_TOKEN_TEXT = "the text is not shown: it could not be masked";

const REMASKED_ONE = new RegExp(REMASKED_TOKEN.source);
const WHOLE_TOKENS = new RegExp(PRIVACY_TOKEN_PATTERN_SOURCE, "g");
const MARKER_FRAGMENT = new RegExp(PRIVACY_TOKEN_FRAGMENT_PATTERN_SOURCE, "i");

/**
 * Whether the text read with one layer of remasking taken off still holds a nesting: a remasked token (one
 * that stood inside another remasking), or a marker fragment outside the whole tokens (as the gateway finds
 * it, letter case aside).
 */
function nestingLeft(read: string): boolean {
  return REMASKED_ONE.test(read) || MARKER_FRAGMENT.test(read.replace(WHOLE_TOKENS, ""));
}

/** The tokens taken as tokens: a whole remasked token first (so its inner run token is no unit of its own), else a run token. */
const TOKEN_UNITS = new RegExp(`${REMASKED_TOKEN.source}|${PRIVACY_TOKEN_PATTERN_SOURCE}`, "g");
/** A remasking's tail right after a token, whatever its letter case or length: `:`, letters and digits, `]]`. */
const WRAPPER_TAIL = /:[0-9a-z]*\]\]/iy;

/**
 * plan-view-held-key-04 (re-review P3-1): whether the text as written holds a wrapper around a token that is a
 * remasking only in part (its tail in upper case or of another length, or only its `[[`): a token taken as a
 * token (TOKEN_UNITS) with `[[` right before it or a remasking's tail right after it, or a marker fragment left
 * outside those tokens (letter case aside). Seen before any token is taken out, as taking out the inner token
 * took the marker with it and left only the wrapper's brackets, colon and tail. Such a wrapper is not taken as
 * a token and is not read back: the text is closed (NESTED_TOKEN). Run tokens and one-layer remasked tokens
 * with no wrapper, and text with no marker, are as before.
 */
function wrapperLeft(text: string): boolean {
  const rest: string[] = [];
  let cursor = 0;
  for (const match of text.matchAll(TOKEN_UNITS)) {
    const start = match.index;
    const end = start + match[0].length;
    if (start >= 2 && text.slice(start - 2, start) === "[[") return true;
    WRAPPER_TAIL.lastIndex = end;
    if (WRAPPER_TAIL.test(text)) return true;
    rest.push(text.slice(cursor, start));
    cursor = end;
  }
  rest.push(text.slice(cursor));
  return MARKER_FRAGMENT.test(rest.join(""));
}

/** A remasked token's place in the text read for recordPlaces (`read*`) and in the text as written (`written*`). */
interface ReadToken {
  readonly readStart: number;
  readonly readEnd: number;
  readonly writtenStart: number;
  readonly writtenEnd: number;
  readonly written: string;
}

/**
 * Where a place's `start` or `end` in the read text falls in the text as written. A place that begins or ends
 * inside a read token takes the whole token (it never does: recordPlaces' places begin and end at a token's
 * edges or in the text between tokens). `tokens` are in order; binary search for the last one at or before `at`.
 */
function writtenAt(tokens: readonly ReadToken[], at: number, side: "start" | "end"): number {
  let low = 0;
  let high = tokens.length - 1;
  let found = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    if ((tokens[middle] as ReadToken).readStart <= at) {
      found = middle;
      low = middle + 1;
    } else high = middle - 1;
  }
  if (found < 0) return at;
  const token = tokens[found] as ReadToken;
  if (at === token.readStart) return token.writtenStart;
  if (at < token.readEnd) return side === "start" ? token.writtenStart : token.writtenEnd;
  return at + (token.writtenEnd - token.readEnd);
}

/**
 * fix-cli-held-key (cross-model review HK-2; re-review CK-1 to CK-3): a plan view's text (an action's or a
 * file's path, the summary) with the key values set now hidden as a run's records show them (report-core.ts
 * shownRecordText: a current key whose ends stand right around a token is one `[key]`). The view masks the
 * stored plan again with the secrets registered now, so a token the plan run wrote (in a plan of moves, the
 * summary read from its journal) is remasked (REMASKED_TOKEN), and recordPlaces knows a run's token only. So,
 * in one pass:
 * - the text is read with each remasked token as the run's token it stands for, and recordPlaces finds the
 *   places on that reading;
 * - each place is taken back to the text as written by its position (not by its token's text, so a run token
 *   of the same hex elsewhere, or one hex under two view tokens, changes nothing: CK-1);
 * - a remasked token's place shows the token as written, or `[key]` when recordPlaces gave `[key]` or the
 *   written token holds a current key itself (its inner token's hex, CK-2);
 * - maskAndHide joins those places with the key values and key shapes found on the text as written.
 * A text without a remasked token is maskAndHide's with recordPlaces (shownRecordText's). Null when maskAndHide
 * cannot mask the text (recordPlaces never fails, so it does not happen today). NESTED_TOKEN when the reading
 * still holds a nesting (nestingLeft: re-review P2-1), or when the text as written holds a wrapper that is a
 * remasking only in part (wrapperLeft: re-review P3-1, with or without a whole remasked token); one remasking,
 * the run's token as written and text without a remasked token are as before, byte for byte.
 */
export function viewText(text: string, currentKey: KnownKeys): string | null | typeof NESTED_TOKEN {
  if (wrapperLeft(text)) return NESTED_TOKEN;
  const remasked = [...text.matchAll(REMASKED_TOKEN)];
  const recordPlacesNow = recordPlaces(currentKey);
  if (remasked.length === 0) return maskAndHide(text, recordPlacesNow, currentKey);
  const tokens: ReadToken[] = [];
  const pieces: string[] = [];
  let cursor = 0;
  let readLength = 0;
  for (const match of remasked) {
    const writtenStart = match.index;
    const written = match[0];
    const runToken = `[[CODARYN_SECRET:${match[1] as string}]]`;
    pieces.push(text.slice(cursor, writtenStart), runToken);
    readLength += writtenStart - cursor;
    tokens.push({ readStart: readLength, readEnd: readLength + runToken.length, writtenStart, writtenEnd: writtenStart + written.length, written });
    readLength += runToken.length;
    cursor = writtenStart + written.length;
  }
  pieces.push(text.slice(cursor));
  const read = pieces.join("");
  if (nestingLeft(read)) return NESTED_TOKEN;
  const tokenAt = new Map(tokens.map((token) => [token.readStart, token]));
  const places: RegisteredPlace[] = (recordPlacesNow(read) ?? []).map((place) => {
    const token = tokenAt.get(place.start);
    if (token !== undefined && place.end === token.readEnd) {
      const mark = place.mark === HIDDEN_KEY_MARKER || hideKeys(token.written, currentKey) !== token.written ? HIDDEN_KEY_MARKER : token.written;
      return { start: token.writtenStart, end: token.writtenEnd, mark };
    }
    return { start: writtenAt(tokens, place.start, "start"), end: writtenAt(tokens, place.end, "end"), mark: place.mark };
  });
  // maskAndHide asks for the places of the text and, for a key holding a registered value, of each key value.
  const registered = (other: string): readonly RegisteredPlace[] | null => (other === text ? places : recordPlacesNow(other));
  return maskAndHide(text, registered, currentKey);
}

/**
 * viewText for people (the CLI): hideKeys when it cannot mask, as shownRecordText falls back; `nested` (the
 * caller's catalog words, NESTED_TOKEN_TEXT unless given) for a text a nested token closed, never hideKeys.
 */
export function shownViewText(text: string, currentKey: KnownKeys, nested: string = NESTED_TOKEN_TEXT): string {
  const shown = viewText(text, currentKey);
  if (shown === NESTED_TOKEN) return nested;
  return shown ?? hideKeys(text, currentKey);
}
