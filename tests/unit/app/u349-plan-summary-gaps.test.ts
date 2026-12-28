/**
 * fix-plan-summary-gaps (cross-model review review-plan-view-held-key-codex06-18, PV-3): a run plan's
 * summary is stored as its visible parts (the plan run's masking took each registered value out), and the
 * view joins them at SUMMARY_HIDDEN_MARKER (`[masked]`). A current key that is not registered but holds a
 * registered value was cut into two parts so; the view's text then held "first part + [masked] + last
 * part", which matched no current key whole, and `[masked]` is no token, so both parts stayed in the app's
 * plan view, `plan --json` and apply's question.
 * The view now knows each gap by where the parts join (not by the letters `[masked]` in the text) and,
 * beside each, measures each current key as the kept lines do (keyAroundToken, HK-3: the key without
 * control and format characters, in the text without them); a key's first and last characters there and
 * the gap become one `[key]`. Then the registered values, the current keys and the key shapes are found in
 * one pass (maskAndHide), the control characters are replaced (line feeds and tabs kept), and the cleaned
 * text is masked once more, as cleaning can complete a registered value. A failure in any step: nothing is
 * shown (`internal_error`). Summaries whose gaps meet no current key are as before.
 * Temporary folders, made-up values put together from parts; nothing is sent.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, test } from "node:test";

import { createCodarynApp } from "../../../src/app/index.js";
import { changesPlanOutput } from "../../../src/app/changes-plan-output.js";
import type { LoadedChangesPlan } from "../../../src/app/changes-plan-output.js";
import { PRIVACY_TOKEN_PATTERN_SOURCE, maskedParts } from "../../../src/contracts/index.js";
import type { ContentHash, MaskedParts, PrivacyGateway, StoredChangesPlan } from "../../../src/contracts/index.js";
import { changesApplyQuestion, changesApprovalText, renderChangesPlan } from "../../../src/cli/human/index.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { createPlanRecorder, loadAnyPlan } from "../../../src/store/index.js";
import { SECRET_ENV, appEnvironment, setupRun, taskForm } from "./support.js";

const MAIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "src", "cli", "main.js");
const PLAN_RUN = "20261101T120000Z-0a1b2c3d";
/** A made-up registered value of 8 characters (a `secretEnv` value has no shortest length). */
const VALUE = ["Rg5t", "Hy7u"].join("");
/** Made-up current keys of 16 to 19 characters, no key shape, not registered, each holding VALUE. */
const KEY = ["Ab3d", VALUE, "Ef6hJ9"].join("");
const KEY_FIRST = [VALUE, "Ef6hJ9Zq"].join("");
const KEY_LAST = ["Zq8wAb3d", VALUE].join("");
/** A made-up current key of 16 characters that holds no registered value. */
const OTHER = ["Pz8Q", "w2Lm", "5Rt7", "Yx4V"].join("");
const TOKEN = new RegExp(PRIVACY_TOKEN_PATTERN_SOURCE);

/** The parts the plan run stores for `summary` when VALUE is registered (its masking, then maskedParts). */
function storedParts(summary: string, secrets: readonly string[] = [VALUE]): MaskedParts {
  const masked = createPrivacyGateway({ secrets: [...secrets] }).mask(summary);
  assert.ok(masked.ok);
  return maskedParts(masked.text);
}

/** A loaded run plan with these summary parts and no files. */
function loadedWith(summary: MaskedParts): LoadedChangesPlan {
  const plan = { schemaVersion: 1, kind: "changes", runId: PLAN_RUN, summary, files: [] } as unknown as StoredChangesPlan;
  return { plan, digest: "a".repeat(64) as ContentHash, applied: null };
}

/** The view's summary of these parts, with VALUE registered now and `currentKey` set. */
function summaryOf(summary: MaskedParts, currentKey: string | readonly string[] | null, privacy: Pick<PrivacyGateway, "mask"> = createPrivacyGateway({ secrets: [VALUE] })): string {
  const outcome = changesPlanOutput(loadedWith(summary), privacy, { currentKey });
  assert.ok(outcome.ok, JSON.stringify(outcome));
  return outcome.output.summary;
}

/** Whether `text` shows 4 or more characters of `key` together. */
function showsPiece(text: string, key: string): boolean {
  for (let at = 0; at + 4 <= key.length; at += 1) if (text.includes(key.slice(at, at + 4))) return true;
  return false;
}

describe("a current key holding a registered value, cut in two by the plan run (PV-3)", () => {
  test("its first and last characters and the gap are one [key]", () => {
    const parts = storedParts(`Keep ${KEY} out of it`);
    assert.deepEqual(parts, ["Keep Ab3d", "Ef6hJ9 out of it"], "the plan run stored two parts");
    assert.equal(summaryOf(parts, KEY), "Keep [key] out of it");
  });

  test("the registered value at the key's start or end: the other side and the gap are one [key]", () => {
    assert.equal(summaryOf(storedParts(`Keep ${KEY_FIRST} out`), KEY_FIRST), "Keep [key] out");
    assert.equal(summaryOf(storedParts(`Keep ${KEY_LAST} out`), KEY_LAST), "Keep [key] out");
  });

  test("a tab or a zero-width space between the key's characters and the gap goes into the [key] too", () => {
    assert.equal(summaryOf(["Keep Ab3d\t", "Ef6h​J9 out"], KEY), "Keep [key] out");
  });

  test("a key shape right after the gap whose first letter ends the key: the shape is not cut, nothing of it shows", () => {
    const key = ["Zq8wAb3d", VALUE, "s"].join("");
    const shape = ["sk", "ant", "Lm4nQw7eRt9yUi2oPa5sDf8g"].join("-");
    const shown = summaryOf(["Keep Zq8wAb3d", `${shape} out`], key);
    assert.equal(shown, "Keep [key] out");
    assert.equal(shown.includes("ant-"), false, shown);
  });

  test("among several current keys and several gaps, only the gap the key meets becomes [key]", () => {
    const parts = storedParts(`One ${VALUE} two ${KEY} three`);
    assert.equal(parts.length, 3);
    assert.equal(summaryOf(parts, [KEY_LAST, KEY]), "One [masked] two [key] three");
  });

  test("the app's plan view, `plan --json` and apply's question show it as [key]", async () => {
    const base = await setupRun({}, {}, []);
    await storeRunPlan(base, `Keep ${KEY} out of it`);
    const env = { [SECRET_ENV]: VALUE, ANTHROPIC_API_KEY: KEY };

    const app = createCodarynApp(await appEnvironment(base, { env }));
    const viewed = await app.plan({ settings: taskForm(base), runId: PLAN_RUN });
    assert.ok(viewed.ok, JSON.stringify(viewed));
    assert.equal((viewed.output as unknown as { summary: string }).summary, "Keep [key] out of it", "app");

    const shown = cliPlanJson(base, env);
    assert.equal(shown["summary"], "Keep [key] out of it", "plan --json");

    const question = await applyQuestion(base, KEY);
    assert.ok(question.includes("Keep [key] out of it"), question);
    assert.equal(showsPiece(question, KEY), false, question);
  });
});

describe("everything found in the joined text at once (cross-model review SG-1, SG-2)", () => {
  /** A made-up value registered only when the plan was made, and one registered only now. */
  const OLD = ["Rg", "5t"].join("");
  const NEW = ["Qx", "7w"].join("");

  test("SG-1: a value registered now inside the key's part before the gap: the key, the value and the gap are one [key]", () => {
    const key = ["Ab", NEW, "3d", OLD, "Ef6hJ9"].join("");
    const parts = storedParts(`Keep ${key} out`, [OLD]);
    assert.deepEqual(parts, [`Keep Ab${NEW}3d`, "Ef6hJ9 out"]);
    assert.equal(summaryOf(parts, key, createPrivacyGateway({ secrets: [NEW] })), "Keep [key] out");
    assert.equal(summaryOf(parts, key, createPrivacyGateway({ secrets: [NEW, OLD] })), "Keep [key] out");
  });

  test("SG-2: a value registered now holding the letters [masked] across the gap and past the key: none of it shows", () => {
    const key = ["Zq8ab", OLD, "cdEf6hJ"].join("");
    const parts = storedParts(`Keep ${key}XYZW more`, [OLD]);
    assert.deepEqual(parts, ["Keep Zq8ab", "cdEf6hJXYZW more"]);
    const across = ["ab", "[masked]", "cdEf6hJXYZW"].join("");
    const shown = summaryOf(parts, key, createPrivacyGateway({ secrets: [across] }));
    assert.equal(shown, "Keep [key] more");
  });

  test("SG-2: a key-like current key whose letters and digits run through the gap's `masked`, beside another key's gap: one [key]", () => {
    const first = ["Kt5rPz8Q", OLD, "Yx4V"].join("");
    const second = ["Pz8Q", "masked", "Yx4V7Lm2"].join("-");
    // The second key's letters and digits match "Pz8Q" + the gap's "masked" + "Yx4V7Lm2" (the hyphen is skipped),
    // while its sides as written do not stand at the gap: only the first key's gap measure meets the gap.
    const parts = storedParts(`see ${first}-7Lm2 end`, [OLD]);
    assert.deepEqual(parts, ["see Kt5rPz8Q", "Yx4V-7Lm2 end"]);
    assert.equal(summaryOf(parts, [first, second], createPrivacyGateway({ secrets: [OLD] })), "see [key] end");
  });
});

describe("the gap is where the parts join, not the letters [masked] in a part", () => {
  test("a part holding [masked] as text, no gap: the key's sides are not taken for a gap", () => {
    assert.equal(summaryOf(["Keep Ab3d[masked]Ef6hJ9 out"], KEY), "Keep Ab3d[masked]Ef6hJ9 out");
  });

  test("[masked] as text beside the key and a real gap elsewhere: only the real gap stays [masked]", () => {
    assert.equal(summaryOf(["Keep Ab3d[masked]Ef6hJ9 and x", " y"], KEY), "Keep Ab3d[masked]Ef6hJ9 and x[masked] y");
  });
});

describe("summaries whose gaps meet no current key stay as they were", () => {
  test("a gap the key does not meet, too few of its characters beside a gap, no current key", () => {
    assert.equal(summaryOf(["Use the ", " value"], KEY), "Use the [masked] value");
    assert.equal(summaryOf(["see Ab", "x"], KEY), "see Ab[masked]x");
    assert.equal(summaryOf(storedParts(`Keep ${KEY} out`), null), "Keep Ab3d[masked]Ef6hJ9 out");
  });

  test("no gap: a whole current key hidden, other text as it is, line feeds and tabs kept", () => {
    assert.equal(summaryOf([`Keep ${OTHER} out`], OTHER), "Keep [key] out");
    assert.equal(summaryOf(["  first line\n\tsecond\u0007 line  "], KEY), "first line\n\tsecond? line");
    assert.equal(summaryOf(["a\n\tb", "c"], KEY), "a\n\tb[masked]c");
  });

  test("a value registered now that is whole in a part becomes its token, as before", () => {
    const privacy = createPrivacyGateway({ secrets: [VALUE] });
    const masked = privacy.mask(`see ${VALUE} here`);
    assert.ok(masked.ok);
    assert.equal(summaryOf([`see ${VALUE} here`], KEY, privacy), masked.text);
  });
});

describe("registered values and current keys in one pass; the cleaned summary is masked again; a failure shows nothing", () => {
  test("a whole current key holding a value registered now (no gap): one [key], not its sides around a token", () => {
    assert.equal(summaryOf([`Keep ${KEY} out`], KEY), "Keep [key] out");
  });

  test("cleaning completes a registered value (a control character stood for its `?`): it becomes a token", () => {
    const value = ["made", "up", "value-0042"].join("?");
    const shown = summaryOf(["see made\u0007up\u0007value-0042 now"], null, createPrivacyGateway({ secrets: [value] }));
    assert.equal(shown.includes(value), false, shown);
    assert.match(shown, TOKEN);
  });

  test("a mask that fails on the cleaned text: internal_error", () => {
    const privacy: Pick<PrivacyGateway, "mask"> = { mask: (text) => (text.includes("?") ? { ok: false, code: "masking_failed" } : createPrivacyGateway({ secrets: [] }).mask(text)) };
    assert.deepEqual(changesPlanOutput(loadedWith(["go\u0007now"]), privacy, { currentKey: KEY }), { ok: false, code: "internal_error" });
  });
});

/** A run plan with `summary` (stored as the plan run stores it, VALUE registered) and its plan run's records, in base/work. */
async function storeRunPlan(base: string, summary: string): Promise<void> {
  const work = path.join(base, "work");
  const digest = await createPlanRecorder({ workspaceRoot: work, runId: PLAN_RUN }).saveChangesPlan!({
    summary: storedParts(summary),
    files: [{ path: "notes/new.md", change: "create", sha256: null, shown: maskedParts("notes/new.md") }],
  });
  const dir = path.join(work, ".codaryn", "runs", PLAN_RUN);
  await mkdir(dir, { recursive: true });
  const usage = { modelTurns: 1, toolCalls: 1, inputTokens: null, outputTokens: null, durationMs: 1 };
  const started = { seq: 1, at: "2026-11-01T12:00:01.000Z", runId: PLAN_RUN, type: "run_started", schemaVersion: 1, taskId: "app-task", workflow: "write", provider: "scripted", limits: { maxModelTurns: 2, maxToolCalls: 2, maxTotalTokens: null, maxDurationMs: 1000 } };
  const finished = { seq: 2, at: "2026-11-01T12:00:02.000Z", runId: PLAN_RUN, type: "run_finished", status: "needs-input", reason: "plan_pending", usage: { ...usage, repairAttempts: 0 } };
  await writeFile(path.join(dir, "journal.jsonl"), `${JSON.stringify(started)}\n${JSON.stringify(finished)}\n`);
  const result = {
    schemaVersion: 1, kind: "run", runId: PLAN_RUN, taskId: "app-task", status: "needs-input", reason: "plan_pending", exitCode: 3, provider: "scripted",
    verifiers: [], changes: [], usage, journalPath: `.codaryn/runs/${PLAN_RUN}/journal.jsonl`, notices: [], plan: { digest, actions: 1, kind: "changes" },
  };
  await writeFile(path.join(dir, "result.json"), `${JSON.stringify(result)}\n`);
}

/** The built CLI's `plan --json` for the run plan, with `env` and the default config place in the test's folder. */
function cliPlanJson(base: string, made: Record<string, string>): Record<string, unknown> {
  const env: Record<string, string> = { ...made, CODARYN_LANG: "en", APPDATA: base, XDG_CONFIG_HOME: base, TEMP: base, TMP: base };
  for (const name of ["PATH", "Path", "SystemRoot", "SYSTEMROOT"]) {
    const value = process.env[name];
    if (value !== undefined) env[name] = value;
  }
  const shown = spawnSync(process.execPath, [MAIN, "plan", "--task", path.join(base, "task.json"), "--run", PLAN_RUN, "--json"], { cwd: base, env, encoding: "utf8" });
  return JSON.parse(shown.stdout) as Record<string, unknown>;
}

/**
 * The question apply asks before it carries the stored run plan out, put together as the CLI does
 * (src/cli/plan-commands.ts, `approve`) from the view apply makes (changesView: changesPlanOutput with the
 * secrets registered now and the key values set now). The CLI asks it only in a terminal.
 */
async function applyQuestion(base: string, currentKey: string): Promise<string> {
  const loaded = await loadAnyPlan({ workspaceRoot: path.join(base, "work"), runId: PLAN_RUN });
  assert.ok(loaded.ok && loaded.plan.kind === "changes", JSON.stringify(loaded));
  const view = changesPlanOutput({ plan: loaded.plan, digest: loaded.digest, applied: loaded.applied }, createPrivacyGateway({ secrets: [VALUE] }), { currentKey });
  assert.ok(view.ok, JSON.stringify(view));
  const messages = createMessageCatalog("en");
  return [renderChangesPlan(view.output, currentKey, messages).trimEnd(), changesApprovalText(view.output, { commandsAllowed: false }, messages).trimEnd(), changesApplyQuestion(messages)].join("\n");
}
