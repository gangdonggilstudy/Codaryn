/**
 * final-shape-token for the run plan's summary stored in plan.json (propose_changes, made safe with
 * safeModelText before maskedParts splits out the tokens): a key shape with a registered value
 * inside used to be stored as `[key]` and the tail after the split, so the tail stayed in the plan.
 * Now the shape and the token are one `[key]`, stored as one part. A token apart from a key shape is
 * still split out. Made-up values; key-shaped text is assembled from parts.
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import { HIDDEN_KEY_MARKER } from "../../../src/contracts/index.js";
import type { PlanRecorder, Workspace } from "../../../src/contracts/index.js";
import { createToolRunner } from "../../../src/tools/index.js";
import { createWorkspace } from "../../../src/workspace/index.js";
import { FAKE_SECRET_A, createFakePrivacy } from "./doubles.js";

const never = new AbortController().signal;
const ANT = ["sk", "ant", "api03", ""].join("-");
const TAIL = "Tail77889900QqRrSsTt";

async function stored(summary: string): Promise<readonly string[] | null> {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "codaryn-u339-"));
  try {
    await fs.writeFile(path.join(base, "a.md"), "a", "utf8");
    const workspace: Workspace = await createWorkspace({ root: base });
    let parts: readonly string[] | null = null;
    const planRecorder: PlanRecorder = {
      savePlan: async () => "0".repeat(64),
      saveChangesPlan: async (plan) => {
        parts = [...plan.summary];
        return createHash("sha256").update(JSON.stringify(plan)).digest("hex");
      },
    };
    const runner = createToolRunner({ workspace, privacy: createFakePrivacy(), planRecorder });
    assert.ok(runner.executeWorkflowTool !== undefined);
    const outcome = await runner.executeWorkflowTool({ id: "c1", name: "propose_changes", args: { summary, files: [{ path: "a.md", change: "modify" }] } }, never);
    assert.equal(outcome.ok, true, JSON.stringify(outcome));
    return parts;
  } finally {
    await fs.rm(base, { recursive: true, force: true });
  }
}

test("RED: a key shape across a registered value is stored as one [key], not [key] and its tail", async () => {
  assert.deepEqual(await stored(`rewrite with ${ANT}Ab12${FAKE_SECRET_A}${TAIL} now`), [`rewrite with ${HIDDEN_KEY_MARKER} now`]);
});

test("stays: a registered value apart from a key shape is still split out", async () => {
  assert.deepEqual(await stored(`keep ${FAKE_SECRET_A} out, drop ${ANT}${"Zq9".repeat(12)}`), ["keep ", ` out, drop ${HIDDEN_KEY_MARKER}`]);
});
