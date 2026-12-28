/**
 * plan-view-held-key-02 (cross-model review PV-1): a plan view's text with the key values set now hidden
 * as a run's records show them, for the CLI's plan view and apply question (src/cli/human/changes-plan.ts,
 * src/cli/plan-commands.ts) and the app layer's plan summary (src/app/plan-view.ts planSummary). Moved
 * here from src/cli/human/changes-plan.ts as it was (fix-cli-held-key, HK-2, CK-1 to CK-3), so the app
 * layer can use it too; the CLI's text is the same, byte for byte.
 */

import { HIDDEN_KEY_MARKER, PRIVACY_TOKEN_PATTERN_SOURCE } from "../contracts/index.js";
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
 * cannot mask the text (recordPlaces never fails, so it does not happen today).
 */
export function viewText(text: string, currentKey: KnownKeys): string | null {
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

/** viewText for people (the CLI): hideKeys when it cannot mask, as shownRecordText falls back. */
export function shownViewText(text: string, currentKey: KnownKeys): string {
  return viewText(text, currentKey) ?? hideKeys(text, currentKey);
}
