/** U-328: the changes plan's pure output closure, moved from cli/human/changes-plan.ts. */
import { HIDDEN_KEY_MARKER, PLAN_EXIT_CODES, RESULT_SCHEMA_VERSION, maskedParts, sameMaskedParts } from "../contracts/index.js";
import type { ChangesPlanOutput, ContentHash, MaskedParts, MaskedPlannedFile, MaskedText, PlanAppliedRecord, PrivacyGateway, StoredChangesPlan } from "../contracts/index.js";
import { keptLinesView, keyAroundToken } from "./input/format.js";
import { keyValuesOf } from "./input/security/index.js";
import type { KnownKeys } from "./input/security/index.js";
import { cleanText, gatewayPlaces, maskAndHide } from "./input/text-safety.js";
import type { RegisteredPlace } from "./input/text-safety.js";

/**
 * Where the plan run's masking took a value out of the summary. The stored summary holds only the
 * visible parts (MaskedParts: no token, no secret value), so the view joins them at this mark. PM: the
 * engine's own mark for these gaps (APPROVED_SUMMARY_GAP), so that the summary a person sees and the
 * text the run that carries the plan out is given are the same to the letter.
 */
export const SUMMARY_HIDDEN_MARKER = "[masked]";

/** The summary's visible parts as one text, SUMMARY_HIDDEN_MARKER where the plan run took a value out. */
export function changesPlanSummaryText(parts: MaskedParts): string {
  return parts.join(SUMMARY_HIDDEN_MARKER);
}

/**
 * fix-plan-summary-gaps (cross-model review PV-3): in changesPlanSummaryText(parts), the stretches where a
 * current key runs through a gap: the key's characters beside the gap and the gap. A current key that holds a
 * registered value was cut there by the plan run's masking, so its first and last characters stood on the two
 * sides of SUMMARY_HIDDEN_MARKER and matched no key whole. The gaps are known by where the parts join, never
 * by the letters SUMMARY_HIDDEN_MARKER in a part (a model or a person may have written them). Each key is
 * measured beside each gap as the kept lines measure it beside a token (keyAroundToken, HK-3): the key
 * without control and format characters, in the text without them, its public head and the 3- and
 * 6-character rules included; the characters left out inside a stretch go with it. Measured on the text as
 * the parts hold it (SG-1): a value registered now inside the key's side is still its characters here.
 */
function keysAtGaps(parts: MaskedParts, keys: readonly string[]): [number, number][] {
  const spans: [number, number][] = [];
  if (parts.length < 2 || keys.length === 0) return spans;
  const text = changesPlanSummaryText(parts);
  const gaps: (readonly [number, number])[] = [];
  let at = 0;
  for (const part of parts.slice(0, -1)) {
    at += part.length;
    gaps.push([at, at + SUMMARY_HIDDEN_MARKER.length]);
    at += SUMMARY_HIDDEN_MARKER.length;
  }
  const { joined, origin } = keptLinesView(text);
  // Where each code unit of `text` kept in the view stands in it (every unit of a gap is kept).
  const inView = new Int32Array(text.length).fill(-1);
  origin.forEach((index, unit) => {
    inView[index] = unit;
  });
  for (const key of keys) {
    const value = keptLinesView(key).joined;
    if (value.length === 0) continue;
    for (const [start, end] of gaps) {
      const from = inView[start] as number;
      const to = (inView[end - 1] as number) + 1;
      const around = keyAroundToken(joined, from, to, value);
      if (around !== null) spans.push([origin[from - around.before] as number, (origin[to + around.after - 1] as number) + 1]);
    }
  }
  return spans;
}

/**
 * fix-plan-summary-gaps (SG-1, SG-2): the registered places of the joined summary (`places`, gatewayPlaces)
 * with the stretches of keysAtGaps, as maskAndHide takes them: each run of them that overlap or touch is one
 * place, HIDDEN_KEY_MARKER when a stretch reaches past the registered places in the run (maskAndHide's rule
 * for a key), else the run's registered places as they are. maskAndHide then unites these with the current
 * keys and key shapes it finds in the same text, so every place is found in the text as the parts hold it and
 * shown once: a key shape right after a gap is not cut by a key's side (it reaches past the stretch and the
 * run is [key]), and a registered value or another current key that matches across a gap (a value holding the
 * letters SUMMARY_HIDDEN_MARKER, a key-like key's letters and digits taking the mark's) is hidden whole with
 * the stretch it meets. Without stretches the places are gatewayPlaces's.
 */
function placesWithKeysAtGaps(places: readonly RegisteredPlace[], spans: readonly (readonly [number, number])[]): RegisteredPlace[] {
  if (spans.length === 0) return [...places];
  const all = [...places.map((place) => ({ ...place, key: false })), ...spans.map(([start, end]) => ({ start, end, mark: HIDDEN_KEY_MARKER, key: true }))];
  all.sort((a, b) => a.start - b.start || b.end - a.end);
  const united: RegisteredPlace[] = [];
  for (let i = 0; i < all.length; ) {
    const run = [all[i] as (typeof all)[number]];
    let end = run[0]!.end;
    for (i += 1; i < all.length && (all[i] as (typeof all)[number]).start <= end; i += 1) {
      run.push(all[i] as (typeof all)[number]);
      end = Math.max(end, (all[i] as (typeof all)[number]).end);
    }
    // The registered places of the run united, touching ones too (as maskAndHide), in start order.
    const covers: { start: number; end: number }[] = [];
    for (const place of run) {
      if (place.key) continue;
      const last = covers[covers.length - 1];
      if (last !== undefined && place.start <= last.end) last.end = Math.max(last.end, place.end);
      else covers.push({ start: place.start, end: place.end });
    }
    const reaches = run.some((place) => place.key && !covers.some((cover) => cover.start <= place.start && cover.end >= place.end));
    if (reaches) united.push({ start: run[0]!.start, end, mark: HIDDEN_KEY_MARKER });
    else for (const place of run) if (!place.key) united.push({ start: place.start, end: place.end, mark: place.mark });
  }
  return united;
}

/** `privacy` as gatewayPlaces takes it: only its masking is used. */
function maskOnlyGateway(privacy: Pick<PrivacyGateway, "mask">): PrivacyGateway {
  return {
    mask: (text) => privacy.mask(text),
    resolveToolArgs: () => ({ ok: false, code: "invalid_token", field: "" }),
    rebuildDocument: () => ({ ok: false, code: "invalid_token" }),
  };
}

/** loadAnyPlan's outcome for a `run` plan: the plan, its digest and applied.json (null while pending). */
export interface LoadedChangesPlan {
  readonly plan: StoredChangesPlan;
  readonly digest: ContentHash;
  readonly applied: PlanAppliedRecord | null;
}

export type ChangesPlanViewOutcome =
  | { readonly ok: true; readonly output: ChangesPlanOutput }
  | { readonly ok: false; readonly code: "plan_secrets_differ" | "internal_error" };

/**
 * ChangesPlanOutput for a loaded `run` plan.
 * - Each path is masked with `privacy` (the secrets registered now) and must leave exactly the visible
 *   parts the plan run stored (`shown`, DR-28); otherwise nothing is shown (`plan_secrets_differ`), as
 *   for a plan of mode apply. The files keep the plan's order.
 * - summary: the visible parts joined at SUMMARY_HIDDEN_MARKER, masked with `privacy` too. R-103 M-1:
 *   then made safe in the output itself, as the move plan's summary is (R-49 R49-M1, planSummary),
 *   so every output that carries it (--json, the app layer, the approval screen) has it: key shapes
 *   and `options.currentKey` hidden, control characters replaced, trimmed. Line feeds and tabs stay
 *   (cleanText's keepLineBreaks): it is stored with them (safeModelText) and shown with them to the
 *   later run as the approved plan's description. fix-plan-summary-gaps (PV-3, SG-1, SG-2): the registered
 *   values, a current key the plan run cut at a gap (with the gap), the current keys and the key shapes are
 *   found in the joined summary and shown in one pass, and all is found again after cleaning.
 * - A masking that fails: `internal_error`.
 * - status: `applied` once applied.json names the run that carried the plan out (appliedBy), else
 *   `pending`. recordsChanged: when the caller found a records-changed mark on the plan run.
 */
export function changesPlanOutput(
  loaded: LoadedChangesPlan,
  privacy: Pick<PrivacyGateway, "mask">,
  options: { readonly recordsChanged?: boolean; readonly currentKey?: KnownKeys } = {},
): ChangesPlanViewOutcome {
  const files: MaskedPlannedFile[] = [];
  for (const file of loaded.plan.files) {
    const masked = privacy.mask(file.path);
    if (!masked.ok) return { ok: false, code: "internal_error" };
    if (!sameMaskedParts(maskedParts(masked.text), file.shown)) return { ok: false, code: "plan_secrets_differ" };
    files.push(file.change === "create" ? { path: masked.text, change: "create", sha256: null } : { path: masked.text, change: "modify", sha256: file.sha256 });
  }
  // R-103 M-1: the same hiding as the move plan's summary (planSummary), line feeds and tabs kept.
  // fix-plan-summary-gaps (PV-3, SG-1, SG-2): in the joined summary as the parts hold it, the registered
  // places, the current keys cut at a gap (keysAtGaps, placesWithKeysAtGaps) and the current keys and key
  // shapes (maskAndHide) are found and shown in one pass; then the control characters are replaced and the
  // whole is masked once more, as cleaning can complete a registered value (rest-xr RX-1). Any pass that
  // cannot find its places in the text: nothing is shown.
  const currentKey = options.currentKey ?? null;
  const gate = gatewayPlaces(maskOnlyGateway(privacy));
  const text = changesPlanSummaryText(loaded.plan.summary);
  const registered = gate(text);
  if (registered === null) return { ok: false, code: "internal_error" };
  const places = placesWithKeysAtGaps(registered, keysAtGaps(loaded.plan.summary, keyValuesOf(currentKey)));
  // maskAndHide asks for the text's places once, then for each current key's own.
  let asked = false;
  const masked = maskAndHide(text, (given) => {
    if (!asked && given === text) {
      asked = true;
      return places;
    }
    return gate(given);
  }, currentKey);
  if (masked === null) return { ok: false, code: "internal_error" };
  const cleaned = maskAndHide(cleanText(masked, true), gate, currentKey);
  if (cleaned === null) return { ok: false, code: "internal_error" };
  const shownSummary = cleaned.trim() as MaskedText;
  const status = loaded.applied === null ? "pending" : "applied";
  return {
    ok: true,
    output: {
      schemaVersion: RESULT_SCHEMA_VERSION,
      kind: "plan",
      planKind: "changes",
      runId: loaded.plan.runId,
      status,
      exitCode: PLAN_EXIT_CODES[status],
      digest: loaded.digest,
      files,
      summary: shownSummary,
      appliedBy: loaded.applied === null ? null : { runId: loaded.applied.applyRunId, at: loaded.applied.at },
      ...(options.recordsChanged === true ? { recordsChanged: true as const } : {}),
    },
  };
}
