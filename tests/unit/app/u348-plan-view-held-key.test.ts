/**
 * plan-view-held-key (XO-1 follow-up, the app layer): planSummary (src/app/plan-view.ts) masked the stored
 * summary with the gateway and then hid the current keys apart (hideKeys). A current key that is not
 * registered but holds a registered value was then a token with the key's other letters on both sides,
 * since the masked text no longer holds the key; the same when the summary already holds the plan run's
 * token, which the gateway of the view masks again (`[[<view token>:<run hex>]]`). Now the summary is
 * judged in one pass on the text as written (maskAndHide with the gateway's places: the current key holding
 * a registered value is one `[key]`), cleaned, and masked once more by the same rule (a character the
 * cleaning puts in can write a registered value). A summary where no current key meets a registered value
 * reads as before, byte for byte. Made values only; temporary folders.
 */

import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { describe, test } from "node:test";

import { createCodarynApp } from "../../../src/app/index.js";
import type { AppEnvironment } from "../../../src/app/index.js";
import { planSummary } from "../../../src/app/plan-view.js";
import type { PlanViewEnvironment } from "../../../src/app/plan-view.js";
import { cleanText, hideKeys } from "../../../src/app/input/text-safety.js";
import { renderChangesPlan, shownViewText } from "../../../src/cli/human/changes-plan.js";
import { renderPlan, runPlan } from "../../../src/cli/plan-commands.js";
import { locateInWorkspace, relateRealPaths } from "../../../src/cli/security/index.js";
import type { ChangesPlanOutput, ContentHash, PlanOutput } from "../../../src/contracts/index.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { NESTED_TOKEN_TEXT } from "../../../src/presentation/view-text.js";
import { PLAN_TASK, SECRET_ENV, appEnvironment, setupRun, taskForm, taskRequest } from "./support.js";

/** A made registered value (secretEnv, any length). */
const VALUE = ["Mx3v", "Lq9w", "Z"].join("");
/** A made current key of 17 characters holding VALUE: not key-shaped, too short to be registered (20). */
const HELD = `R4t${VALUE}y8uRq`;
/** A made current key of 17 characters that holds no registered value. */
const PLAIN_KEY = ["Cur", "Plain", "Value", "1234"].join("");
/** A made registered value with a `?` where the summary has a control character (cleaning writes it). */
const QUESTION = ["Qx7", "?", "Lm9Pw2Zr"].join("");
const BEL = String.fromCharCode(7);
const TOKEN = /\[\[CODARYN_SECRET:[0-9a-f]{16}\]\]/;

/** A plan run through the app layer whose model proposes one move with `summary`, under `env`. */
async function planRunWith(summary: string, env: Record<string, string>) {
  const steps = [{ toolCalls: [{ name: "propose_plan", args: { summary, actions: [{ kind: "move", from: "a.txt", to: "sorted/a.txt" }] } }] }];
  const base = await setupRun({ "a.txt": "alpha\n" }, PLAN_TASK, steps);
  const app = createCodarynApp(await appEnvironment(base, { env }));
  const started = await app.startRun(taskRequest(base));
  assert.ok(started.ok, JSON.stringify(started));
  const ended = await started.handle.done;
  assert.ok(ended.ok, JSON.stringify(ended));
  assert.deepEqual([ended.result.status, ended.result.reason], ["needs-input", "plan_pending"]);
  return { base, runId: ended.result.runId };
}

/** The CLI's `codaryn plan --task <task.json> --run <runId> --json`, with the app's environment. */
async function cliPlan(base: string, environment: AppEnvironment, runId: string) {
  return runPlan({
    argv: ["plan", "--task", path.join(base, "task.json"), "--run", runId, "--json"],
    env: { ...environment.env },
    cwd: base,
    readFile: (file: string) => readFile(file, "utf8"),
    isDirectory: async (dir: string) => (await stat(dir).catch(() => null))?.isDirectory() ?? false,
    locateInWorkspace: (file: string, root: string) => locateInWorkspace(file, root),
    relatePaths: (target: string, root: string) => relateRealPaths(target, root),
    installDir: environment.installDir,
    clock: environment.clock,
    randomBytes: environment.randomBytes,
    loadEnvFile: () => {},
  });
}

/** The summary the app's plan() and the CLI's plan --json give for the plan run, under the view's `env`. */
async function shownSummaries(base: string, runId: string, env: Record<string, string>) {
  const environment = await appEnvironment(base, { env });
  const app = await createCodarynApp(environment).plan({ settings: taskForm(base), runId });
  assert.ok(app.ok, JSON.stringify(app));
  const cli = await cliPlan(base, environment, runId);
  assert.ok("output" in cli, JSON.stringify(cli));
  return { app: (app.output as unknown as { summary?: string }).summary, cli: (cli.output as unknown as { summary?: string }).summary };
}

describe("plan-view-held-key: a current key holding a registered value is one [key] in the plan's summary", () => {
  test("RED: the summary already holds the plan run's token for the value (masked again by the view): app plan() and plan --json", async () => {
    const env = { [SECRET_ENV]: VALUE, ANTHROPIC_API_KEY: HELD };
    const { base, runId } = await planRunWith(`sort ${HELD} first`, env);
    const shown = await shownSummaries(base, runId, env);
    assert.equal(shown.app, "sort [key] first", JSON.stringify(shown));
    assert.equal(shown.cli, "sort [key] first", JSON.stringify(shown));
  });

  test("RED (PV-1): the value registered at the plan run only, gone at the view (the run's token remasked): app plan() and plan --json", async () => {
    const { base, runId } = await planRunWith(`sort ${HELD} first`, { [SECRET_ENV]: VALUE, ANTHROPIC_API_KEY: HELD });
    const shown = await shownSummaries(base, runId, { [SECRET_ENV]: "another-made-value-88", ANTHROPIC_API_KEY: HELD });
    assert.equal(shown.app, "sort [key] first", JSON.stringify(shown));
    assert.equal(shown.cli, "sort [key] first", JSON.stringify(shown));
  });

  test("RED: the value registered only now, written in the stored summary: app plan() and plan --json", async () => {
    const { base, runId } = await planRunWith(`sort ${HELD} first`, { [SECRET_ENV]: "another-made-value-77", ANTHROPIC_API_KEY: HELD });
    const shown = await shownSummaries(base, runId, { [SECRET_ENV]: VALUE, ANTHROPIC_API_KEY: HELD });
    assert.equal(shown.app, "sort [key] first", JSON.stringify(shown));
    assert.equal(shown.cli, "sort [key] first", JSON.stringify(shown));
  });
});

const RUN = "20261101T120000Z-0a1b2c3d";
const DIGEST = "a".repeat(64) as ContentHash;

/** planSummary of a journal whose propose_plan call carries `summary`, with `privacy` and the current keys in `env`. */
function summaryOf(summary: string, env: Record<string, string>, privacy: ReturnType<typeof createPrivacyGateway>) {
  const records = [
    { runId: RUN, type: "model_response", toolCalls: [{ id: "c1", name: "propose_plan", argsJson: JSON.stringify({ summary, actions: [] }) }] },
    { runId: RUN, type: "tool_result", result: { tool: "propose_plan", ok: true, callId: "c1", content: JSON.stringify({ digest: DIGEST }) } },
  ];
  const io = { env, readJournal: async () => records.map((record) => JSON.stringify(record)).join("\n") } as unknown as PlanViewEnvironment;
  return planSummary(io, "/unused", RUN, DIGEST, privacy);
}

describe("plan-view-held-key-02 (review PV-1): a stored token the view's gateway does not know, a current key around it", () => {
  test("RED: the run's token with the key's ends around it, the value not registered now (no secret, another secret)", async () => {
    const stored = `sort R4t[[CODARYN_SECRET:0123456789abcdef]]y8uRq first`;
    for (const secrets of [[], ["another-made-value-88"]]) {
      const shown = await summaryOf(stored, { ANTHROPIC_API_KEY: HELD }, createPrivacyGateway({ secrets }));
      assert.equal(shown, "sort [key] first", JSON.stringify(secrets));
    }
  });
});

/** A run id and a digest of the right forms, for views made here. */
const VIEW_RUN = "20261101T120000Z-0a1b2c3d";
const VIEW_DIGEST = "b".repeat(64);
/** A token nested two remaskings deep (what a view's gateway makes of a stored remasked token), with a current key's ends around it. */
const NESTED = "R4t[[[[[[CODARYN_SECRET:1111111111111111]]:2222222222222222]]:3333333333333333]]y8uRq";
const FIXED = createMessageCatalog("en").format("changes.unavailable.mask_failed");

describe("plan-view-held-key-03 (review P2-1): a token nested past one remasking is closed", () => {
  test("stays: the model wrote another run's token around the key's ends: one remasking at the view, one [key]", async () => {
    const env = { [SECRET_ENV]: VALUE, ANTHROPIC_API_KEY: HELD };
    const { base, runId } = await planRunWith("sort R4t[[CODARYN_SECRET:0123456789abcdef]]y8uRq first", env);
    assert.deepEqual(await shownSummaries(base, runId, env), { app: "sort [key] first", cli: "sort [key] first" });
  });

  test("RED: the model copied another view's remasked token around the key's ends: no summary in app plan() and plan --json, no key letters in plan's text", async () => {
    const env = { [SECRET_ENV]: VALUE, ANTHROPIC_API_KEY: HELD };
    const { base, runId } = await planRunWith("sort R4t[[[[CODARYN_SECRET:fedcba9876543210]]:0123456789abcdef]]y8uRq first", env);
    const shown = await shownSummaries(base, runId, env);
    assert.deepEqual(shown, { app: undefined, cli: undefined });
    const environment = await appEnvironment(base, { env });
    const text = await runPlan({
      argv: ["plan", "--task", path.join(base, "task.json"), "--run", runId],
      env: { ...environment.env },
      cwd: base,
      readFile: (file: string) => readFile(file, "utf8"),
      isDirectory: async (dir: string) => (await stat(dir).catch(() => null))?.isDirectory() ?? false,
      locateInWorkspace: (file: string, root: string) => locateInWorkspace(file, root),
      relatePaths: (target: string, root: string) => relateRealPaths(target, root),
      installDir: environment.installDir,
      clock: environment.clock,
      randomBytes: environment.randomBytes,
      loadEnvFile: () => {},
    });
    const printed = JSON.stringify(text);
    assert.equal(/R4t|y8uRq/.test(printed), false, printed);
  });

  test("RED: planSummary of a journal holding a remasked token around the key's ends, its value not registered now: no summary", async () => {
    const stored = "sort R4t[[[[CODARYN_SECRET:fedcba9876543210]]:0123456789abcdef]]y8uRq first";
    for (const secrets of [[], ["another-made-value-88"]]) {
      assert.equal(await summaryOf(stored, { ANTHROPIC_API_KEY: HELD }, createPrivacyGateway({ secrets })), null, JSON.stringify(secrets));
    }
  });

  test("RED: the CLI's plan texts (a run plan's summary, a plan's action path and summary) show the fixed text for a nested token", async () => {
    const changes = renderChangesPlan(
      { schemaVersion: 1, kind: "plan", planKind: "changes", runId: VIEW_RUN, status: "pending", exitCode: 3, digest: VIEW_DIGEST, files: [{ path: `docs/${NESTED}.md`, change: "create", sha256: null }], summary: `write ${NESTED} now`, appliedBy: null } as unknown as ChangesPlanOutput,
      HELD,
    );
    const moves = renderPlan(
      { schemaVersion: 1, kind: "plan", runId: VIEW_RUN, status: "pending", exitCode: 3, digest: VIEW_DIGEST, actions: [{ kind: "move", from: `a/${NESTED}`, to: "b.txt", sha256: null }], inventoryLimitReached: false, appliedBy: null, summary: `sort ${NESTED} first` } as unknown as PlanOutput,
      HELD,
      createMessageCatalog("en"),
    );
    for (const text of [changes, moves]) {
      assert.equal(/R4t|y8uRq/.test(text), false, text);
      assert.ok(text.includes(FIXED), text);
    }
  });

  test("stays: one remasking, the run's token as written, and no token read as before (the fixed text is the catalog's English)", () => {
    assert.equal(shownViewText("sort R4t[[[[CODARYN_SECRET:fedcba9876543210]]:0123456789abcdef]]y8uRq first", HELD), "sort [key] first");
    assert.equal(shownViewText("sort R4t[[CODARYN_SECRET:0123456789abcdef]]y8uRq first", HELD), "sort [key] first");
    assert.equal(shownViewText(`sort ${HELD} first`, HELD), "sort [key] first");
    assert.equal(shownViewText("plain words", HELD), "plain words");
    assert.equal(NESTED_TOKEN_TEXT, FIXED, "the CLI's English words without a catalog are the catalog's");
  });
});

/** A wrapper that is a remasking only in part (its tail in upper case), an intact run token inside, a current key's ends around it. */
const PARTIAL = "R4t[[[[CODARYN_SECRET:0123456789abcdef]]:FEDCBA9876543210]]y8uRq";

describe("plan-view-held-key-04 (re-review P3-1): a wrapper that matches only in part is closed too", () => {
  test("RED: planSummary of a stored summary with such a wrapper (masked again by the view), its value not registered now: no summary", async () => {
    for (const secrets of [[], ["another-made-value-88"]]) {
      assert.equal(await summaryOf(`sort ${PARTIAL} first`, { ANTHROPIC_API_KEY: HELD }, createPrivacyGateway({ secrets })), null, JSON.stringify(secrets));
    }
  });

  test("RED: the CLI given such texts directly (no whole remasked token): the fixed text, no key letters", () => {
    const texts = [
      `sort ${PARTIAL} first`,
      "sort R4t[[[[CODARYN_SECRET:0123456789abcdef]]y8uRq first",
      "sort R4t[[CODARYN_SECRET:0123456789abcdef]]:ab12]]y8uRq first",
      "sort R4t[[CODARYN_SECRET:0123456789ABCDEF]]y8uRq first",
    ];
    for (const text of texts) assert.equal(shownViewText(text, HELD), FIXED, text);
    const moves = renderPlan(
      { schemaVersion: 1, kind: "plan", runId: VIEW_RUN, status: "pending", exitCode: 3, digest: VIEW_DIGEST, actions: [{ kind: "move", from: `a/${PARTIAL}`, to: "b.txt", sha256: null }], inventoryLimitReached: false, appliedBy: null, summary: `sort ${PARTIAL} first` } as unknown as PlanOutput,
      HELD,
      createMessageCatalog("en"),
    );
    assert.equal(/R4t|y8uRq/.test(moves), false, moves);
    assert.ok(moves.includes(FIXED), moves);
  });

  test("stays: run tokens side by side, a token beside other words, and a one-layer remasking with no wrapper", () => {
    assert.equal(shownViewText("a [[CODARYN_SECRET:0123456789abcdef]][[CODARYN_SECRET:fedcba9876543210]] b", HELD), "a [[CODARYN_SECRET:0123456789abcdef]][[CODARYN_SECRET:fedcba9876543210]] b");
    assert.equal(shownViewText("see [[CODARYN_SECRET:0123456789abcdef]]: done", HELD), "see [[CODARYN_SECRET:0123456789abcdef]]: done");
    assert.equal(shownViewText("x [[[[CODARYN_SECRET:fedcba9876543210]]:0123456789abcdef]] y", HELD), "x [[[[CODARYN_SECRET:fedcba9876543210]]:0123456789abcdef]] y");
  });
});

describe("plan-view-held-key: cleaning, and summaries where nothing meets", () => {
  test("RED: a control character the cleaning makes `?` completes a registered value: it is masked, not shown", async () => {
    const privacy = createPrivacyGateway({ secrets: [QUESTION] });
    const shown = await summaryOf(`move Qx7${BEL}Lm9Pw2Zr now`, { ANTHROPIC_API_KEY: PLAIN_KEY }, privacy);
    assert.ok(shown !== null);
    assert.equal(shown.includes(QUESTION), false, shown);
    assert.match(shown, TOKEN);
  });

  test("stays: no current key meets a registered value: the summary as before, byte for byte", async () => {
    const env = { ANTHROPIC_API_KEY: PLAIN_KEY };
    const shape = ["sk", "ant", "api03", "FAKE".repeat(20)].join("-");
    const summaries = [
      `sort ${PLAIN_KEY} and ${VALUE} here${BEL} done`,
      "plain words only",
      `  ${shape} then ${VALUE}  `,
      `tab\there and ${VALUE}`,
      `held token [[CODARYN_SECRET:0123456789abcdef]] then ${PLAIN_KEY}`,
      `${HELD.slice(0, 8)} ${VALUE} ${HELD.slice(-4)}`,
    ];
    for (const summary of summaries) {
      const privacy = createPrivacyGateway({ secrets: [VALUE] });
      const masked = privacy.mask(summary);
      assert.ok(masked.ok);
      const before = cleanText(hideKeys(masked.text, [PLAIN_KEY])).trim();
      assert.equal(await summaryOf(summary, env, privacy), before, JSON.stringify(summary));
    }
  });
});
