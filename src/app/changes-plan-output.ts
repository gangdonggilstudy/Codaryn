/** U-328: the changes plan's pure output closure, moved from cli/human/changes-plan.ts. */
import { HIDDEN_KEY_MARKER, PLAN_EXIT_CODES, RESULT_SCHEMA_VERSION, maskedParts, sameMaskedParts } from "../contracts/index.js";
import type { ChangesPlanOutput, ContentHash, MaskedParts, MaskedPlannedFile, MaskedText, PlanAppliedRecord, PrivacyGateway, StoredChangesPlan } from "../contracts/index.js";
import { keptLinesView, keyAroundToken } from "./input/format.js";
import { keyValuesOf } from "./input/security/index.js";
import type { KnownKeys } from "./input/security/index.js";
import { cleanText, gatewayPlaces, maskAndHide } from "./input/text-safety.js";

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
 * fix-plan-summary-gaps (cross-model review PV-3): `parts` (the summary's parts, each already masked and
 * its keys hidden) joined at SUMMARY_HIDDEN_MARKER, with each gap a current key runs through hidden together
 * with the key's characters beside it as one HIDDEN_KEY_MARKER. A current key that holds a registered value
 * was cut there by the plan run's masking, so its first and last characters stood on the two sides of
 * SUMMARY_HIDDEN_MARKER and matched no key whole. The gaps are known by where the parts join, never by the
 * letters SUMMARY_HIDDEN_MARKER in a part (a model or a person may have written them). Each key is measured
 * beside each gap as the kept lines measure it beside a token (keyAroundToken, HK-3): the key without control
 * and format characters, in the text without them, its public head and the 3- and 6-character rules
 * included; the characters left out inside the hidden stretch go with it. Stretches that overlap or touch
 * become one. The parts come masked, so what is already hidden (a key shape next to the gap above all) is
 * not cut: a key's side measured on the raw parts could take a shape's first letters and leave the rest
 * shown. Other gaps stay SUMMARY_HIDDEN_MARKER; parts whose gaps meet no current key are joined as they are.
 */
function joinHidingKeysAtGaps(parts: readonly string[], keys: readonly string[]): string {
  const text = parts.join(SUMMARY_HIDDEN_MARKER);
  if (parts.length < 2 || keys.length === 0) return text;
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
  const spans: [number, number][] = [];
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
  if (spans.length === 0) return text;
  spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let out = "";
  let cursor = 0;
  let open: [number, number] | null = null;
  for (const span of spans) {
    if (open !== null && span[0] <= open[1]) {
      open[1] = Math.max(open[1], span[1]);
      continue;
    }
    if (open !== null) {
      out += text.slice(cursor, open[0]) + HIDDEN_KEY_MARKER;
      cursor = open[1];
    }
    open = [span[0], span[1]];
  }
  if (open !== null) {
    out += text.slice(cursor, open[0]) + HIDDEN_KEY_MARKER;
    cursor = open[1];
  }
  return out + text.slice(cursor);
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
 *   later run as the approved plan's description. fix-plan-summary-gaps (PV-3): the registered values,
 *   the current keys and the key shapes are found in one pass, then a current key the plan run cut at a
 *   gap is hidden with the gap (joinHidingKeysAtGaps), and all is found again after cleaning.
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
  // fix-plan-summary-gaps (PV-3): each stored part's registered values, current keys and key shapes in one
  // pass (maskAndHide; no value, key or shape reaches across SUMMARY_HIDDEN_MARKER, so part by part is the
  // joined text's pass), then a current key cut at a gap is one [key] with it, then the control characters
  // replaced and the whole masked once more, as cleaning can complete a registered value (rest-xr RX-1).
  // Any pass that cannot mask: nothing is shown.
  const currentKey = options.currentKey ?? null;
  const places = gatewayPlaces(maskOnlyGateway(privacy));
  const shownParts: string[] = [];
  for (const part of loaded.plan.summary) {
    const masked = maskAndHide(part, places, currentKey);
    if (masked === null) return { ok: false, code: "internal_error" };
    shownParts.push(masked);
  }
  const cleaned = maskAndHide(cleanText(joinHidingKeysAtGaps(shownParts, keyValuesOf(currentKey)), true), places, currentKey);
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
