/** IR4-D1: only a definite ESRCH lets a failed PID probe imply absence. Synthetic PIDs only. */
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { acquireLock, inspectLock, lockHolderAlive, releaseLock } from "../../../src/store/index.js";
import type { LockInfo } from "../../../src/store/index.js";

const HOLDER_PID = 4_000_001;
const RECLAIMER_PID = 4_000_003;
const STARTED = "2026-11-12T05:00:00.000Z";
const holder: LockInfo = { pid: HOLDER_PID, runId: "ir4-holder", startedAt: STARTED, processStartedAt: STARTED };
const clock = { now: () => Date.UTC(2026, 10, 12, 6) };
// These boundaries are deliberately unknown: no /proc, PowerShell or actual PID information.
const unknownIdentity = { processIdentity: async () => null, processStartTime: async () => null };
const errno = (code: string) => Object.assign(new Error("synthetic PID query failure"), { code });

const cases: readonly { name: string; error?: unknown; held: boolean }[] = [
  { name: "successful probe", held: true },
  { name: "ESRCH", error: errno("ESRCH"), held: false },
  { name: "EPERM", error: errno("EPERM"), held: true },
  { name: "EINVAL", error: errno("EINVAL"), held: true },
  { name: "unknown error code", error: errno("IR4_UNKNOWN"), held: true },
  { name: "error without a code", error: new Error("synthetic uncoded failure"), held: true },
  { name: "non-Error failure", error: "synthetic non-Error failure", held: true },
  { name: "undefined failure", error: undefined, held: true },
];

function mockProbe(t: TestContext, scenario: (typeof cases)[number]) {
  const calls: Parameters<typeof process.kill>[] = [];
  t.mock.method(process, "kill", (...args: Parameters<typeof process.kill>) => {
    calls.push(args);
    if ("error" in scenario) throw scenario.error;
    return true;
  });
  return () => {
    assert.ok(calls.length > 0);
    for (const args of calls) assert.deepEqual(args, [HOLDER_PID, 0], "only the synthetic PID was probed, with signal zero");
  };
}

async function fixture(t: TestContext) {
  const temporaryRoot = await realpath(tmpdir());
  const root = await mkdtemp(join(temporaryRoot, "codaryn-ir4-2-"));
  t.after(async () => {
    await releaseLock({ workspaceRoot: root, runId: "ir4-next" });
    assert.equal(dirname(root), temporaryRoot, "cleanup remains inside the allocated temporary root");
    await rm(root, { recursive: true, force: true });
  });
  await mkdir(join(root, ".codaryn"));
  const lockFile = join(root, ".codaryn/lock.json");
  const original = JSON.stringify(holder) + "\n";
  await writeFile(lockFile, original);
  return { root, lockFile, original };
}

for (const scenario of cases) {
  test(`IR4-2: ${scenario.name} has the expected default liveness decision`, async (t) => {
    const verifyProbe = mockProbe(t, scenario);
    // No isProcessAlive injection: exercise the product's actual process.kill error boundary.
    assert.equal(await lockHolderAlive(holder, unknownIdentity), scenario.held);
    verifyProbe();
  });

  test(`IR4-2: ${scenario.name} agrees in inspection and acquisition`, async (t) => {
    const f = await fixture(t);
    const verifyProbe = mockProbe(t, scenario);
    const inspection = await inspectLock(f.root, unknownIdentity);
    assert.equal(await readFile(f.lockFile, "utf8"), f.original, "inspection is read-only");
    const acquired = await acquireLock({ workspaceRoot: f.root, runId: "ir4-next", clock, ...unknownIdentity });
    assert.deepEqual({ state: inspection.state, acquired: acquired.ok }, {
      state: scenario.held ? "held" : "stale", acquired: !scenario.held,
    });
    if (scenario.held) {
      assert.ok(!acquired.ok);
      assert.equal(acquired.code, "workspace_locked");
      assert.deepEqual(acquired.holder, holder);
      assert.equal(await readFile(f.lockFile, "utf8"), f.original, "an uncertain/live holder is never replaced");
    } else {
      assert.ok(acquired.ok);
      assert.equal(acquired.lock.runId, "ir4-next");
      assert.equal(acquired.lock.pid, process.pid);
    }
    verifyProbe();
  });
}

test("IR4-2: an unknown PID probe preserves a live reclaim owner and its dead holder's lock", async (t) => {
  const f = await fixture(t);
  const reclaimFile = join(f.root, ".codaryn/lock.json.reclaim");
  const reclaim = JSON.stringify({ ...holder, pid: RECLAIMER_PID, runId: "ir4-reclaimer", reclaim: "synthetic-owner" }) + "\n";
  await writeFile(reclaimFile, reclaim);
  const calls: Parameters<typeof process.kill>[] = [];
  t.mock.method(process, "kill", (...args: Parameters<typeof process.kill>) => {
    calls.push(args);
    throw errno(args[0] === HOLDER_PID ? "ESRCH" : "EINVAL");
  });
  const inspection = await inspectLock(f.root, unknownIdentity);
  const acquired = await acquireLock({ workspaceRoot: f.root, runId: "ir4-next", clock, retryForMs: 0, ...unknownIdentity });
  assert.deepEqual({ state: inspection.state, acquired: acquired.ok }, { state: "reclaim_left", acquired: false });
  assert.ok(!acquired.ok);
  assert.equal(acquired.code, "workspace_locked");
  assert.equal(await readFile(f.lockFile, "utf8"), f.original);
  assert.equal(await readFile(reclaimFile, "utf8"), reclaim, "uncertain reclaim owner is not cleared");
  assert.ok(calls.some(([pid]) => pid === RECLAIMER_PID));
  assert.ok(calls.every(([pid, signal]) => [HOLDER_PID, RECLAIMER_PID].includes(pid) && signal === 0));
});
