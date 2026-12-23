/**
 * verifier-mask-fix (finding 1 of verifier-id-mask-codex1-01): a verifier id is text a person writes
 * (task, config, profile, task type definition), so a registered value in it is masked like the
 * other recorded text (docs/privacy.md 5: everything the engine records passes the gate; journal and
 * result.json hold masked text only). The run records it masked in verifier_result, repair_started
 * and EngineResult.verifiers; the apply run in verifier_result and ApplyResult.verifiers. A plain id
 * stays byte for byte, and the same failure under a masked id keeps its signature (one token per
 * value within a run), so repeated_failure still ends the loop.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { asRawText, planActionShown } from "../../../src/contracts/index.js";
import type {
  ApplyDeps,
  ApplyJournalEntry,
  ApplyJournalEntryRecord,
  InventoryCheckInput,
  InventoryChecker,
  InventoryManifest,
  MaskedPlanAction,
  MaskedText,
  PlanExecutor,
  PlanItemOutcome,
  PlanItemProblem,
  PrivacyGateway,
  RawVerifierResult,
  ResolvedPlanAction,
  StoredPlanAction,
  VerifierConfig,
} from "../../../src/contracts/index.js";
import { APPLY_FIXED_TEXTS, applyPlan, runTask } from "../../../src/engine/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { FAKE_SECRET, FAKE_TOKEN, FakeClock, FakePolicy, FakeVerifiers, HASH_A, HASH_B, fakePrivacy, finalAnswer, harness } from "./fakes.js";

const SECRET_ID = `v-${FAKE_SECRET}`;
const MASKED_ID = `v-${FAKE_TOKEN}`;
const rule = (id: string): VerifierConfig => ({ id, kind: "file_rules", rules: [{ type: "exists", path: "a.txt" }] });

describe("a run masks a verifier id that holds a registered value", () => {
  test("verifier_result, repair_started and the result hold the masked id, never the value", async () => {
    const h = harness({
      steps: [() => finalAnswer("first"), () => finalAnswer("second")],
      task: { verifiers: [rule(SECRET_ID)], limits: { maxRepairAttempts: 2 } },
      verifiers: new FakeVerifiers({ [SECRET_ID]: ["fail", "pass"] }),
    });
    const result = await runTask(h.deps);
    assert.deepEqual([result.status, result.reason], ["done", "verified"]);
    assert.deepEqual(h.journal.ofType("verifier_result").map((event) => event.result.id), [MASKED_ID, MASKED_ID]);
    assert.deepEqual(h.journal.ofType("repair_started").map((event) => event.failedVerifiers), [[MASKED_ID]]);
    assert.deepEqual(result.verifiers.map((verifier) => verifier.id), [MASKED_ID]);
    assert.equal(JSON.stringify(h.journal.events).includes(FAKE_SECRET), false);
    assert.equal(JSON.stringify(result).includes(FAKE_SECRET), false);
    assert.equal(JSON.stringify(h.model.requests).includes(FAKE_SECRET), false);
  });

  test("the same failure under a masked id keeps its signature: repeated_failure still ends the loop", async () => {
    const h = harness({
      privacy: createPrivacyGateway({ secrets: [FAKE_SECRET] }),
      steps: [() => finalAnswer("one"), () => finalAnswer("two"), () => finalAnswer("three")],
      task: { verifiers: [rule(SECRET_ID)], limits: { maxRepairAttempts: 5, maxSameFailures: 2 } },
      verifiers: new FakeVerifiers({ [SECRET_ID]: ["fail", "fail", "fail"] }, { [SECRET_ID]: "a.txt is missing" }),
    });
    const result = await runTask(h.deps);
    assert.deepEqual([result.status, result.reason], ["failed", "repeated_failure"]);
    assert.equal(result.usage.repairAttempts, 1);
    const ids = h.journal.ofType("verifier_result").map((event) => event.result.id);
    assert.equal(ids.length, 2);
    assert.equal(ids[0], ids[1], "one token for the value within the run");
    assert.match(ids[0] ?? "", /^v-\[\[CODARYN_SECRET:[0-9a-f]{16}\]\]$/);
    assert.equal(JSON.stringify(h.journal.events).includes(FAKE_SECRET), false);
  });

  test("a plain verifier id is recorded byte for byte", async () => {
    const h = harness({
      steps: [() => finalAnswer("first"), () => finalAnswer("second")],
      task: { verifiers: [rule("plain-check.1")], limits: { maxRepairAttempts: 1 } },
      verifiers: new FakeVerifiers({ "plain-check.1": ["fail", "pass"] }),
    });
    const result = await runTask(h.deps);
    assert.deepEqual(h.journal.ofType("verifier_result").map((event) => event.result.id), ["plain-check.1", "plain-check.1"]);
    assert.deepEqual(h.journal.ofType("repair_started").map((event) => event.failedVerifiers), [["plain-check.1"]]);
    assert.deepEqual(result.verifiers.map((verifier) => verifier.id), ["plain-check.1"]);
  });

  test("a verifier id that cannot be masked ends the run as masking failed and records no result", async () => {
    const h = harness({
      privacy: fakePrivacy({ failWhen: (text) => text === SECRET_ID }),
      steps: [() => finalAnswer("first")],
      task: { verifiers: [rule(SECRET_ID)] },
      verifiers: new FakeVerifiers({ [SECRET_ID]: ["pass"] }),
    });
    const result = await runTask(h.deps);
    assert.deepEqual([result.status, result.reason], ["failed", "model_error"]);
    assert.deepEqual(h.journal.ofType("verifier_result"), []);
    assert.equal(JSON.stringify(h.journal.events).includes(FAKE_SECRET), false);
    assert.equal(JSON.stringify(result).includes(FAKE_SECRET), false);
  });
});

// ---------------------------------------------------------------------------------------------
// The apply run (a trimmed copy of tests/unit/engine/g-apply.test.ts's setup).

const MOVE: ResolvedPlanAction = { kind: "move", from: "a.jpg", to: "2026/a.jpg", sha256: HASH_A };
const DISCARD: ResolvedPlanAction = { kind: "discard", path: "b.tmp", sha256: HASH_B };

function stored(action: ResolvedPlanAction): StoredPlanAction {
  const privacy = fakePrivacy();
  const mask = (text: string): MaskedText => {
    const masked = privacy.mask(text);
    if (!masked.ok) throw new Error("fixture cannot be masked");
    return masked.text;
  };
  const masked: MaskedPlanAction =
    action.kind === "move"
      ? { kind: "move", from: mask(action.from), to: mask(action.to), sha256: action.sha256 }
      : { kind: "discard", path: mask(action.path), sha256: action.sha256 };
  return { ...action, shown: planActionShown(masked) } as StoredPlanAction;
}

class ApplyJournal {
  readonly events: ApplyJournalEntry[] = [];
  async append(event: ApplyJournalEntry): Promise<ApplyJournalEntryRecord> {
    this.events.push(event);
    return { seq: this.events.length, at: new Date(0).toISOString(), runId: "fake-apply", ...event };
  }
  async close(): Promise<void> {}
  verifierIds(): string[] {
    return this.events.flatMap((event) => (event.type === "verifier_result" ? [event.result.id] : []));
  }
}

class Executor implements PlanExecutor {
  async check(): Promise<PlanItemProblem | null> {
    return null;
  }
  async apply(action: ResolvedPlanAction, index: number): Promise<PlanItemOutcome> {
    return { ok: true, applied: { index, action, stored: action.kind === "discard" ? String(index) : null } };
  }
}

class Inventory implements InventoryChecker {
  async capture(): Promise<InventoryManifest> {
    return { entries: [], limitReached: false };
  }
  async check(input: InventoryCheckInput): Promise<RawVerifierResult> {
    return {
      id: "inventory",
      kind: "inventory",
      outcome: "pass",
      evidence: asRawText(`checked ${input.applied.length} actions`),
      checked: ["the inventory"],
      limits: [],
    };
  }
}

function applyDeps(privacy: PrivacyGateway, verifierId: string, journal: ApplyJournal): ApplyDeps {
  return {
    plan: { schemaVersion: 1, kind: "plan", runId: "20261112T000000Z-0000aaaa", actions: [stored(MOVE), stored(DISCARD)] },
    planRunId: "20261112T000000Z-0000aaaa",
    digest: "d".repeat(64),
    approval: "cli-flag",
    runId: "20261112T000100Z-0000bbbb",
    taskId: "tidy",
    maxDurationMs: 60_000,
    verifierConfigs: [{ id: verifierId, kind: "file_rules", rules: [{ type: "exists", path: "2026/a.jpg" }] }],
    policy: new FakePolicy(),
    planActions: ["move", "discard"],
    discardedRoot: "/work/.codaryn/discarded/20261112T000100Z-0000bbbb",
    privacy,
    async markApplied() {
      return "marked";
    },
    executor: new Executor(),
    inventory: new Inventory(),
    verifiers: new FakeVerifiers(),
    journal,
    clock: new FakeClock(),
    signal: new AbortController().signal,
  };
}

describe("an apply run masks a verifier id that holds a registered value", () => {
  test("verifier_result and ApplyResult.verifiers hold the masked id, never the value", async () => {
    const journal = new ApplyJournal();
    const result = await applyPlan(applyDeps(fakePrivacy(), SECRET_ID, journal));
    assert.equal(result.status, "done");
    assert.deepEqual(journal.verifierIds(), ["inventory", MASKED_ID]);
    assert.deepEqual(result.verifiers.map((verifier) => verifier.id), ["inventory", MASKED_ID]);
    assert.equal(JSON.stringify(journal.events).includes(FAKE_SECRET), false);
    assert.equal(JSON.stringify(result).includes(FAKE_SECRET), false);
  });

  test("a plain verifier id is recorded byte for byte", async () => {
    const journal = new ApplyJournal();
    const result = await applyPlan(applyDeps(fakePrivacy(), "plain-check.1", journal));
    assert.deepEqual(journal.verifierIds(), ["inventory", "plain-check.1"]);
    assert.deepEqual(result.verifiers.map((verifier) => verifier.id), ["inventory", "plain-check.1"]);
  });

  test("a verifier id that cannot be masked becomes the inconclusive fallback under a fixed id", async () => {
    const journal = new ApplyJournal();
    const result = await applyPlan(applyDeps(fakePrivacy({ failWhen: (text) => text === SECRET_ID }), SECRET_ID, journal));
    const last = result.verifiers.at(-1);
    assert.equal(last?.outcome, "inconclusive");
    assert.ok(APPLY_FIXED_TEXTS.includes(last?.id ?? ""), `a fixed text, not ${String(last?.id)}`);
    assert.equal(JSON.stringify(journal.events).includes(FAKE_SECRET), false);
    assert.equal(JSON.stringify(result).includes(FAKE_SECRET), false);
  });
});

test("the real gateway masks a verifier id in the run as the fake does (no value in the records)", async () => {
  const h = harness({
    privacy: createPrivacyGateway({ secrets: [FAKE_SECRET] }),
    steps: [() => finalAnswer("first")],
    task: { verifiers: [rule(SECRET_ID)] },
    verifiers: new FakeVerifiers({ [SECRET_ID]: ["pass"] }),
  });
  const result = await runTask(h.deps);
  assert.equal(result.status, "done");
  assert.equal(JSON.stringify(h.journal.events).includes(FAKE_SECRET), false);
  assert.equal(JSON.stringify(result).includes(FAKE_SECRET), false);
});
