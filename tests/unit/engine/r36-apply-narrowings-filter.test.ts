/**
 * R-36 L-2 (review L1): the apply engine records the apply task's policy narrowings in
 * `apply_started` as the run engine records them in `run_started` (DR-41,
 * dr41-narrowings-record.test.ts): only listed kinds with a positive whole count, the first entry
 * of each kind, in the contract's order (POLICY_NARROWING_KINDS); none, an empty list or nothing
 * recordable gives no field, as before (ApplyDeps.policyNarrowings, recordableNarrowings).
 * The engine is the real applyPlan with stand-ins around it; nothing is moved on disk.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { asRawText, planActionShown } from "../../../src/contracts/index.js";
import type {
  ApplyDeps,
  ApplyJournalEntry,
  ApplyJournalEntryRecord,
  InventoryChecker,
  InventoryManifest,
  MaskedPlanAction,
  MaskedText,
  PlanExecutor,
  PlanItemOutcome,
  PlanItemProblem,
  PolicyNarrowing,
  RawVerifierResult,
  ResolvedPlanAction,
  StoredPlanAction,
} from "../../../src/contracts/index.js";
import { applyPlan } from "../../../src/engine/index.js";
import { FakeClock, FakePolicy, FakeVerifiers, HASH_A, fakePrivacy } from "./fakes.js";

const MOVE: Extract<ResolvedPlanAction, { kind: "move" }> = { kind: "move", from: "a.jpg", to: "2026/a.jpg", sha256: HASH_A };

/** DR-28: the action as a plan run stores it, `shown` made with a gateway. */
function stored(action: Extract<ResolvedPlanAction, { kind: "move" }>): StoredPlanAction {
  const privacy = fakePrivacy();
  const mask = (text: string): MaskedText => {
    const masked = privacy.mask(text);
    if (!masked.ok) throw new Error("fixture cannot be masked");
    return masked.text;
  };
  const masked: MaskedPlanAction = { kind: "move", from: mask(action.from), to: mask(action.to), sha256: action.sha256 };
  return { ...action, shown: planActionShown(masked) } as StoredPlanAction;
}

class Journal {
  readonly events: ApplyJournalEntry[] = [];
  async append(event: ApplyJournalEntry): Promise<ApplyJournalEntryRecord> {
    this.events.push(event);
    return { seq: this.events.length, at: new Date(0).toISOString(), runId: "fake-apply", ...event };
  }
  async close(): Promise<void> {}
}

const executor: PlanExecutor = {
  async check(): Promise<PlanItemProblem | null> {
    return null;
  },
  async apply(action: ResolvedPlanAction, index: number): Promise<PlanItemOutcome> {
    return { ok: true, applied: { index, action, stored: null } };
  },
};

const inventory: InventoryChecker = {
  async capture(): Promise<InventoryManifest> {
    return { entries: [], limitReached: false };
  },
  async check(): Promise<RawVerifierResult> {
    return { id: "inventory", kind: "inventory", outcome: "pass", evidence: asRawText("checked"), checked: ["the inventory"], limits: [] };
  },
};

/** The `apply_started` record of a real applyPlan given `policyNarrowings` (absent when undefined). */
async function startedWith(policyNarrowings: unknown): Promise<Record<string, unknown>> {
  const journal = new Journal();
  const deps = {
    plan: { schemaVersion: 1, kind: "plan", runId: "20261112T000000Z-0000aaaa", actions: [stored(MOVE)] },
    planRunId: "20261112T000000Z-0000aaaa",
    digest: "d".repeat(64),
    approval: "cli-flag",
    runId: "20261112T000100Z-0000bbbb",
    taskId: "tidy",
    maxDurationMs: 60_000,
    verifierConfigs: [],
    ...(policyNarrowings === undefined ? {} : { policyNarrowings }),
    executor,
    policy: new FakePolicy(),
    planActions: ["move"],
    discardedRoot: "/work/.codaryn/discarded/20261112T000100Z-0000bbbb",
    privacy: fakePrivacy(),
    verifiers: new FakeVerifiers(),
    inventory,
    journal,
    clock: new FakeClock(),
    signal: new AbortController().signal,
    async markApplied() {
      return "marked" as const;
    },
  } as unknown as ApplyDeps;
  await applyPlan(deps);
  const started = journal.events.find((event) => event.type === "apply_started");
  assert.ok(started !== undefined, `no apply_started in ${JSON.stringify(journal.events.map((event) => event.type))}`);
  return started as unknown as Record<string, unknown>;
}

describe("R-36 L-2: apply_started records the apply task's policy narrowings", () => {
  test("listed kinds with positive counts are recorded as given", async () => {
    const narrowings: PolicyNarrowing[] = [
      { kind: "commands_dropped", count: 2 },
      { kind: "restore_path_tokens_off", count: 1 },
      { kind: "verifiers_dropped", count: 1 },
    ];
    assert.deepEqual((await startedWith(narrowings))["policyNarrowings"], narrowings);
  });

  test("none, an empty list, a value that is not a list, or nothing recordable: no field, as before", async () => {
    for (const given of [undefined, [], { kind: "verifiers_dropped", count: 1 }, [{ kind: "not_a_kind", count: 1 }, { kind: "verifiers_dropped", count: 0 }]]) {
      assert.equal(Object.hasOwn(await startedWith(given), "policyNarrowings"), false, JSON.stringify(given));
    }
  });

  test("only listed kinds with a positive whole count, the first of each kind, in the contract's order, kinds and counts only", async () => {
    const given = [
      { kind: "plan_actions_dropped", count: 1 },
      // Review L1 (r36 filter): a field beside kind and count is not recorded (kinds and counts only).
      { kind: "verifiers_dropped", count: 2, names: ["x"] },
      { kind: "commands_dropped", count: 0 },
      { kind: "not_a_kind", count: 3 },
      { kind: "commands_narrowed", count: 1.5 },
      { kind: "restore_path_tokens_off", count: -1 },
      null,
      "verifiers_dropped",
      { kind: "plan_actions_dropped", count: 4 },
      { kind: "verifiers_dropped", count: 5 },
      { kind: "commands_dropped", count: 3 },
    ];
    assert.deepEqual((await startedWith(given))["policyNarrowings"], [
      { kind: "commands_dropped", count: 3 },
      { kind: "plan_actions_dropped", count: 1 },
      { kind: "verifiers_dropped", count: 2 },
    ]);
  });
});
