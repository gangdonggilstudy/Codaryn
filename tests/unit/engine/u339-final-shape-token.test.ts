/**
 * final-shape-token (codex-worker-4's report-runs finding) in what the engine records: the final
 * message, a plan run's planSummary and the permission question's subject are made with
 * safeModelText (mask, then key shapes). A registered value inside a key shape became its token
 * first and the key-shape search stopped there, so `[key][token]tail` (or the key around the token)
 * was recorded. Now the shape runs across the token and both become one `[key]`; the 2,000-point cut
 * of the final message still never splits a marker or a token. Made-up values; key-shaped text is
 * assembled from parts.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { HIDDEN_KEY_MARKER, MAX_FINAL_MESSAGE_CHARS } from "../../../src/contracts/index.js";
import type { EffectiveWorkflowToolCall, PolicyDecision, RawWorkflowToolOutcome, ToolCall } from "../../../src/contracts/index.js";
import { runTask } from "../../../src/engine/index.js";
import { FAKE_SECRET, FAKE_TOKEN, FakePolicy, FakeTools, HASH_A, finalAnswer, harness, response } from "./fakes.js";

const K = HIDDEN_KEY_MARKER;
const ANT = ["sk", "ant", "api03", ""].join("-");
const TAIL = "Tail77889900QqRrSsTt";
/** A key shape with the registered value inside it. */
const ACROSS = `${ANT}Ab12${FAKE_SECRET}${TAIL}`;

async function finalOf(text: string) {
  return (await runTask(harness({ steps: [() => finalAnswer(text)] }).deps)).finalMessage;
}

describe("final-shape-token: the final message", () => {
  test("RED: a key shape across the run's token is one [key]; no tail, no token is left", async () => {
    const final = await finalOf(`done: ${ACROSS} end`);
    assert.deepEqual(final, { text: `done: ${K} end`, truncated: false });
  });

  test("RED: the key around a token is hidden even when the part before it is too short for a shape", async () => {
    const final = await finalOf(`done: ${ANT}${FAKE_SECRET}${TAIL} end`);
    assert.equal(final?.text, `done: ${K} end`);
  });

  test("the cut: the tail that used to reach the 2,000th point is gone, and a [key] across the cut is not split", async () => {
    // Before: 1,950 + [key] + token + tail put the cut inside the tail, so part of it was kept.
    const before = await finalOf(`${"a".repeat(1950)}${ACROSS} end`);
    assert.deepEqual(before, { text: `${"a".repeat(1950)}${K} end`, truncated: false });
    const straddle = await finalOf(`${"a".repeat(MAX_FINAL_MESSAGE_CHARS - 3)}${ACROSS} end`);
    assert.deepEqual(straddle, { text: "a".repeat(MAX_FINAL_MESSAGE_CHARS - 3), truncated: true }, "the cut moves before the marker");
  });

  test("stays: a token apart from a key shape, and a token alone", async () => {
    const final = await finalOf(`The password is ${FAKE_SECRET} and the key is ${ANT}${"Zq9".repeat(12)}.`);
    assert.equal(final?.text, `The password is ${FAKE_TOKEN} and the key is ${K}.`);
    assert.equal((await finalOf(`only ${FAKE_SECRET} here`))?.text, `only ${FAKE_TOKEN} here`);
  });
});

class PlanTools extends FakeTools {
  async executeWorkflowTool(call: EffectiveWorkflowToolCall): Promise<RawWorkflowToolOutcome> {
    if (call.name !== "propose_plan") return { ok: false, code: "invalid_args", message: "not a plan" as never };
    return { ok: true, payload: { digest: HASH_A, actions: call.args.actions.map((action) => ({ ...action, sha256: HASH_A })) } };
  }
}

describe("final-shape-token: the plan summary and the question's subject", () => {
  test("RED: planSummary with a key shape across the token is one [key]", async () => {
    const propose: ToolCall = { id: "p1", name: "propose_plan", args: { summary: `move with ${ACROSS} now`, actions: [{ kind: "move", from: "a.jpg", to: "2026/a.jpg" }] } };
    const h = harness({
      steps: [() => response([propose]), () => finalAnswer()],
      task: {
        tools: ["read_file", "search_files", "write_file", "run_command", "inspect_files", "propose_plan"],
        plan: "apply",
        policy: { commands: [], network: "deny", destructive: "deny", restorePathTokens: true, planActions: ["move", "discard"] },
      },
      tools: new PlanTools(),
    });
    const result = await runTask(h.deps);
    assert.equal(result.reason, "plan_pending");
    assert.equal(result.planSummary, `move with ${K} now`);
  });

  test("RED: the permission question's subject with a key shape across the token is one [key]", async () => {
    const mark: PolicyDecision = { allowed: false, permission: "command", code: "confirmation_required", confirm: true };
    let checks = 0;
    const policy = new FakePolicy({ effective: () => (checks++ === 0 ? mark : { allowed: true }) });
    const command: ToolCall = { id: "c1", name: "run_command", args: { executable: `/opt/${ACROSS}/tool`, args: ["test"] } };
    const h = harness({ steps: [() => response([command]), () => finalAnswer()], policy });
    h.deps = { ...h.deps, confirm: async () => ({ decision: "deny" }) };
    await runTask(h.deps);
    assert.equal(h.journal.ofType("confirmation_requested")[0]?.subject, `/opt/${K}/tool`);
  });
});
