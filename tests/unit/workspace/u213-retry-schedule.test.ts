/**
 * U-213 (ne-verify's measurement of read refusals after U-189, report-read-refusals.md, its P5): a
 * guarded read, listing or inspect_files that saw the folders on its path change tries again twice
 * at once, then after waits of 50, 200 and 500 ms (six tries in all). A burst of changes of about a
 * second (npm install, a checkout) is then usually over before the last try; changes that never stop
 * are io_error still. A listing, inspect_files, and a search's listing with all its reads start no
 * try after the first 2 s or more after they began; the run's signal ends a wait at once. The tools'
 * error texts do not change. A fake clock for the schedule; real workspaces for the rest.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import type { TestContext } from "node:test";

import type { EffectiveWorkflowToolCall } from "../../../src/contracts/index.js";
import { createToolRunner } from "../../../src/tools/index.js";
import { nodeFileLayer } from "../../../src/workspace/file-layer.js";
import type { FileLayer } from "../../../src/workspace/file-layer.js";
import { GUARD_ATTEMPTS, GUARD_PAUSES_MS, GUARD_TIME_LIMIT_MS, retried, retryDeadline } from "../../../src/workspace/guard.js";
import type { RetryClock } from "../../../src/workspace/guard.js";
import { createWorkspace } from "../../../src/workspace/index.js";
import { createWorkspaceWithFileLayer } from "../../../src/workspace/workspace.js";
import { createFakePrivacy } from "../tools/doubles.js";

/** A clock whose time moves only by the test's tries and by the waits retried asks for. */
function fakeClock(onSleep?: () => void): RetryClock & { time: number; slept: number[] } {
  const clock = {
    time: 0,
    slept: [] as number[],
    now: () => clock.time,
    sleep: async (ms: number) => {
      clock.slept.push(ms);
      clock.time += ms;
      onSleep?.();
    },
  };
  return clock;
}

/** An attempt that answers `changed` for its first `changes` tries, each taking `takes` ms, then "read". */
function attempts(clock: { time: number }, changes: number, takes = 1): { tries: () => number; attempt: () => Promise<"read" | "changed"> } {
  let tries = 0;
  return {
    tries: () => tries,
    attempt: async () => {
      tries += 1;
      clock.time += takes;
      return tries <= changes ? "changed" : "read";
    },
  };
}

test("U-213: six tries, twice at once, then waits of 50, 200 and 500 ms; a 2 s limit for listings, inspect_files and a search", () => {
  assert.equal(GUARD_ATTEMPTS, 6);
  assert.deepEqual(GUARD_PAUSES_MS, [0, 0, 50, 200, 500]);
  assert.equal(GUARD_PAUSES_MS.length, GUARD_ATTEMPTS - 1, "a wait before each try after the first");
  assert.equal(GUARD_TIME_LIMIT_MS, 2_000);
});

test("U-213: a change seen once or twice is tried again at once; no wait slows such a read", async () => {
  for (const changes of [0, 1, 2]) {
    const clock = fakeClock();
    const run = attempts(clock, changes);
    assert.equal(await retried(run.attempt, { clock }), "read");
    assert.equal(run.tries(), changes + 1);
    assert.deepEqual(clock.slept, [], `${changes} changes: no wait`);
  }
});

test("U-213: after three changed tries it waits, so a burst that ends is read; one that never ends is changed after six", async () => {
  const burst = fakeClock();
  const ending = attempts(burst, 4);
  assert.equal(await retried(ending.attempt, { clock: burst }), "read");
  assert.deepEqual([ending.tries(), burst.slept], [5, [50, 200]]);
  const churn = fakeClock();
  const never = attempts(churn, Infinity);
  assert.equal(await retried(never.attempt, { clock: churn }), "changed");
  assert.deepEqual([never.tries(), churn.slept], [6, [50, 200, 500]]);
});

test("U-213: no try starts at or after the time limit (slow tries of a large tree); a single read has none of its own", async () => {
  // Tries of 900 ms within 2 s: the third ends at 2.7 s, so the fourth is not started.
  const slow = fakeClock();
  const big = attempts(slow, Infinity, 900);
  assert.equal(await retried(big.attempt, { clock: slow, until: retryDeadline(slow) }), "changed");
  assert.deepEqual([big.tries(), slow.slept], [3, []]);
  // Tries of 400 ms: the fifth ends at 2.25 s, so the sixth is not started.
  const medium = fakeClock();
  const tree = attempts(medium, Infinity, 400);
  assert.equal(await retried(tree.attempt, { clock: medium, until: retryDeadline(medium) }), "changed");
  assert.deepEqual([tree.tries(), medium.slept], [5, [50, 200]]);
  // Without a limit (a read alone): all six.
  const alone = fakeClock();
  const read = attempts(alone, Infinity, 900);
  assert.equal(await retried(read.attempt, { clock: alone }), "changed");
  assert.equal(read.tries(), 6);
});

test("U-213 (Codex V-16): a wait that ends late, at or after the time limit, starts no try more", async () => {
  // Codex's reproduction: three changed tries at once, then the 50 ms wait ends at 2,000 or 2,001 ms.
  for (const late of [2_000, 2_001]) {
    const clock = fakeClock(() => {
      clock.time = late;
    });
    const run = attempts(clock, 3, 0);
    assert.equal(await retried(run.attempt, { clock, until: retryDeadline(clock) }), "changed", `wait ended at ${late} ms`);
    assert.deepEqual([run.tries(), clock.slept], [3, [50]], `wait ended at ${late} ms: no fourth try`);
  }
  // A wait that ends just before the limit still lets the next try start.
  const inTime = fakeClock(() => {
    inTime.time = 1_999;
  });
  const early = attempts(inTime, 3, 0);
  assert.equal(await retried(early.attempt, { clock: inTime, until: retryDeadline(inTime) }), "read");
  assert.equal(early.tries(), 4);
  // A single read has no limit: a late wait does not end it.
  const alone = fakeClock(() => {
    alone.time += 5_000;
  });
  const read = attempts(alone, 3, 0);
  assert.equal(await retried(read.attempt, { clock: alone }), "read");
  assert.equal(read.tries(), 4);
});

test("U-213: the run's signal ends the tries: aborted during a wait, or already aborted, no try more starts", async () => {
  const controller = new AbortController();
  const clock = fakeClock(() => controller.abort());
  const run = attempts(clock, Infinity);
  assert.equal(await retried(run.attempt, { clock, signal: controller.signal }), "changed");
  assert.deepEqual([run.tries(), clock.slept], [3, [50]], "the first wait was cut and nothing more was tried");
  const early = fakeClock();
  const once = attempts(early, Infinity);
  assert.equal(await retried(once.attempt, { clock: early, signal: AbortSignal.abort() }), "changed");
  assert.deepEqual([once.tries(), early.slept], [1, []]);
});

test("U-213: a real wait ends as soon as the signal is aborted", async (t) => {
  // Keep retried's default clock and real AbortSignal; control only the host scheduler's callbacks.
  // An abort scheduled at 400 ms does not prove that the 50 and 200 ms callbacks ran before it.
  const controller = new AbortController();
  const nativeSetTimeout = globalThis.setTimeout;
  const nativeClearTimeout = globalThis.clearTimeout;
  type Timer = ReturnType<typeof setTimeout>;
  const pending = new Set<Timer>();
  const cleared: Timer[] = [];
  const scheduled: { ms: number | undefined; timer: Timer; fire: () => void }[] = [];
  let registered = (): void => {};
  const nextRegistration = (): Promise<void> => new Promise((resolve) => { registered = resolve; });
  let callbacks = 0;
  let tries = 0;
  const addListener = t.mock.method(controller.signal, "addEventListener");
  const removeListener = t.mock.method(controller.signal, "removeEventListener");
  const setTimer = t.mock.method(globalThis, "setTimeout", (callback: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
    const timer = {} as Timer;
    pending.add(timer);
    scheduled.push({ ms, timer, fire: () => {
      assert.ok(pending.has(timer), "only a pending timer may fire");
      callbacks += 1;
      callback(...args);
    } });
    registered();
    return timer;
  });
  const clearTimer = t.mock.method(globalThis, "clearTimeout", (timer: Parameters<typeof clearTimeout>[0]) => {
    assert.ok(pending.delete(timer as Timer), "the wait clears its registered timer exactly once");
    cleared.push(timer as Timer);
  });
  let watchdog: Timer | undefined;
  const stalled = new Promise<never>((_, reject) => {
    watchdog = nativeSetTimeout(() => reject(new Error("abort did not settle the registered wait (watchdog)")), 5_000);
  });
  try {
    await Promise.race([(async () => {
      const first = nextRegistration();
      const outcome = retried(async () => { tries += 1; return "changed" as const; }, { signal: controller.signal });
      await first;
      assert.deepEqual([tries, scheduled.map((wait) => wait.ms)], [3, [50]], "the two immediate retries register no timer");
      const second = nextRegistration();
      scheduled[0]!.fire();
      await second;
      assert.deepEqual([tries, scheduled.map((wait) => wait.ms)], [4, [50, 200]]);
      const last = nextRegistration();
      scheduled[1]!.fire();
      await last;
      assert.deepEqual([tries, scheduled.map((wait) => wait.ms)], [5, [50, 200, 500]]);
      assert.deepEqual([...pending], [scheduled[2]!.timer], "the final wait is registered before abort");
      controller.abort();
      assert.equal(await outcome, "changed", "abort settles without firing the 500 ms callback");
      assert.equal(callbacks, 2, "only the 50 and 200 ms callbacks ran");
      assert.equal(tries, 5, "no sixth attempt starts after abort");
      assert.equal(pending.size, 0);
      assert.deepEqual(cleared, scheduled.map((wait) => wait.timer), "all three timers were cleared");
      const added = addListener.mock.calls.filter((call) => call.arguments[0] === "abort");
      const removed = removeListener.mock.calls.filter((call) => call.arguments[0] === "abort");
      assert.equal(added.length, 3);
      assert.deepEqual(removed.map((call) => call.arguments[1]), added.map((call) => call.arguments[1]), "every wait removes its abort listener");
    })(), stalled]);
  } finally {
    // The watchdog only fails a stalled test. It is never a successful completion condition.
    nativeClearTimeout(watchdog);
    controller.abort();
    pending.clear();
    setTimer.mock.restore();
    clearTimer.mock.restore();
    addListener.mock.restore();
    removeListener.mock.restore();
  }
});

let base = "";
let root = "";

before(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "codaryn-u213-retry-")));
  root = path.join(base, "root");
  fs.mkdirSync(path.join(root, "parent"), { recursive: true });
  fs.writeFileSync(path.join(root, "parent", "a.txt"), "inside\n");
  fs.mkdirSync(path.join(root, "flat"));
  fs.writeFileSync(path.join(root, "flat", "one.txt"), "one\n");
  fs.mkdirSync(path.join(root, "many"));
  for (let index = 0; index < 8; index += 1) fs.writeFileSync(path.join(root, "many", `f${index}.txt`), "needle\n");
  fs.mkdirSync(path.join(root, "insp"));
  fs.writeFileSync(path.join(root, "insp", "x.txt"), "x\n");
});

after(() => {
  fs.rmSync(base, { recursive: true, force: true });
});

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/**
 * Makes and removes a file in `folder` (what a burst does), past the clock tick of the folder's last
 * change: two changes within one tick leave its change time as it was (the guard's known limit), and
 * a try's change would then not be seen.
 */
async function touch(folder: string): Promise<void> {
  await sleep(20);
  const sibling = path.join(folder, `burst-${process.pid}.tmp`);
  fs.writeFileSync(sibling, "x");
  fs.unlinkSync(sibling);
}

/** A file layer whose open of a file in `folder` changes that folder after each of its first `burst` opens. */
function burstReads(folder: string, burst: number): { layer: FileLayer; opens: () => number } {
  let opens = 0;
  return {
    opens: () => opens,
    layer: {
      ...nodeFileLayer,
      openRead: async (target) => {
        const handle = await nodeFileLayer.openRead(target);
        if (path.dirname(target) === folder) {
          opens += 1;
          if (opens <= burst) await touch(folder);
        }
        return handle;
      },
    },
  };
}

/** A guard wait (GUARD_PAUSES_MS above zero: 50, 200 and 500 ms) as the host's scheduler saw it. */
interface GuardWait { readonly ms: number; fired: boolean; cleared: boolean; handle?: ReturnType<typeof setTimeout> }

/**
 * No wall clock (review u213-exact-review-codex2-01 L-1): records the guard's waits and aborts `controller`
 * as soon as the first one is registered, in a microtask, so that the wait has added its abort listener.
 * Every timer stays the host's own; the test's other timers (a burst's 20 ms) pass through. `restore` puts
 * setTimeout and clearTimeout back (node:test does too at the test's end).
 */
function abortAtFirstWait(t: TestContext, controller: AbortController): { readonly waits: readonly GuardWait[]; restore(): void } {
  const nativeSetTimeout = globalThis.setTimeout;
  const nativeClearTimeout = globalThis.clearTimeout;
  const guardMs = new Set(GUARD_PAUSES_MS.filter((ms) => ms > 0));
  const waits: GuardWait[] = [];
  const setTimer = t.mock.method(globalThis, "setTimeout", (callback: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
    if (ms === undefined || !guardMs.has(ms)) return nativeSetTimeout(callback, ms, ...args);
    const wait: GuardWait = { ms, fired: false, cleared: false };
    wait.handle = nativeSetTimeout((...inner: unknown[]) => {
      wait.fired = true;
      callback(...inner);
    }, ms, ...args);
    waits.push(wait);
    if (waits.length === 1) queueMicrotask(() => controller.abort());
    return wait.handle;
  });
  const clearTimer = t.mock.method(globalThis, "clearTimeout", (handle: Parameters<typeof clearTimeout>[0]) => {
    for (const wait of waits) if (wait.handle === handle) wait.cleared = true;
    nativeClearTimeout(handle);
  });
  return { waits, restore: () => { setTimer.mock.restore(); clearTimer.mock.restore(); } };
}

/** The waits as [ms, fired, cleared]: the signal cut the first wait when this is [[50, false, true]]. */
const waitsSeen = (waits: readonly GuardWait[]): [number, boolean, boolean][] => waits.map((wait) => [wait.ms, wait.fired, wait.cleared]);

test("U-213: a read whose folder changed on its first three tries is read on the fourth (three tries alone refused it)", async () => {
  const { layer, opens } = burstReads(path.join(root, "parent"), 3);
  const workspace = await createWorkspaceWithFileLayer({ root }, layer);
  const target = await workspace.resolve("parent/a.txt", "read");
  assert.ok(target.ok, JSON.stringify(target));
  const read = await workspace.readText(target.path);
  assert.deepEqual(read.ok ? { ok: true, text: read.snapshot.text } : read, { ok: true, text: "inside\n" });
  assert.equal(opens(), 4);
});

test("U-213: a read whose folder changes on every try is io_error after six; aborted during a wait, it ends at once", async (t) => {
  const every = burstReads(path.join(root, "parent"), Infinity);
  const workspace = await createWorkspaceWithFileLayer({ root }, every.layer);
  const target = await workspace.resolve("parent/a.txt", "read");
  assert.ok(target.ok, JSON.stringify(target));
  const read = await workspace.readText(target.path);
  assert.deepEqual([read.ok ? "read" : read.code, every.opens()], ["io_error", GUARD_ATTEMPTS]);
  const cut = burstReads(path.join(root, "parent"), Infinity);
  const tools = createToolRunner({ workspace: await createWorkspaceWithFileLayer({ root }, cut.layer), privacy: createFakePrivacy() });
  // Aborted as the first wait begins (after the two tries at once): the wait is cut, and no 200 or 500 ms wait follows.
  const controller = new AbortController();
  const timers = abortAtFirstWait(t, controller);
  const outcome = await tools.execute({ id: "c1", name: "read_file", args: { path: "parent/a.txt" } }, controller.signal);
  timers.restore();
  assert.deepEqual(waitsSeen(timers.waits), [[50, false, true]], "the 50 ms wait was cleared and never ran; no later wait was registered");
  assert.deepEqual(outcome.ok ? "read" : [outcome.code, outcome.message], ["io_error", "cannot read file: io_error"], "the tool's words do not change");
  assert.equal(cut.opens(), 3, "three tries, none after the abort");
});

test("U-213: a listing's tries are limited in time: by the caller's time, or else 2 s from the call", async (t) => {
  const flat = path.join(root, "flat");
  let reads = 0;
  let slowMs = 0;
  // For the slow tries the guard's clock (performance.now, REAL_CLOCK) is the test's own and moves only by
  // each try's `slowMs`, so the count does not hang on the machine's speed; the guard's waits stay real.
  let now = 0;
  const layer: FileLayer = {
    ...nodeFileLayer,
    readdir: async (target) => {
      if (target !== flat) return nodeFileLayer.readdir(target);
      reads += 1;
      now += slowMs;
      const entries = await nodeFileLayer.readdir(target);
      await touch(flat);
      return entries;
    },
  };
  const workspace = await createWorkspaceWithFileLayer({ root }, layer);
  const dir = await workspace.resolve("flat", "read");
  assert.ok(dir.ok, JSON.stringify(dir));
  const past = await workspace.list(dir.path, { retryUntil: performance.now() });
  assert.deepEqual([past.ok ? "listed" : past.code, reads], ["io_error", 1], "a time already reached: one try");
  reads = 0;
  // The caller's time far off: the count alone decides, whatever the machine's speed.
  const ample = await workspace.list(dir.path, { retryUntil: performance.now() + 600_000 });
  assert.deepEqual([ample.ok ? "listed" : ample.code, reads], ["io_error", GUARD_ATTEMPTS], "an ample time of the caller's: six tries");
  reads = 0;
  slowMs = 700;
  now = 0;
  const clock = t.mock.method(performance, "now", () => now);
  const slow = await workspace.list(dir.path);
  clock.mock.restore();
  // Its own limit, 2 s from the call on the guard's clock: tries end at 700, 1400 and 2100 ms, so a third
  // starts and a fourth does not; a limit already passed would give one, none at all six.
  assert.deepEqual([slow.ok ? "listed" : slow.code, reads], ["io_error", 3], "tries of 700 ms: none starts after 2 s");
});

test("U-213: a search's listing and reads share one time limit, so files that change on every read do not add up", async (t) => {
  const many = path.join(root, "many");
  const every = burstReads(many, Infinity);
  // The guard's clock (performance.now, REAL_CLOCK) is the test's own and moves 250 ms with each open of a file
  // here, so the count does not hang on the machine's speed; the guard's waits stay real (review
  // u213-exact-review-codex2-01 L-1 and I-1: this case alone shows that the search hands its limit to its reads).
  let now = 0;
  const layer: FileLayer = {
    ...every.layer,
    openRead: async (target) => {
      if (path.dirname(target) === many) now += 250;
      return every.layer.openRead(target);
    },
  };
  const tools = createToolRunner({ workspace: await createWorkspaceWithFileLayer({ root }, layer), privacy: createFakePrivacy() });
  const clock = t.mock.method(performance, "now", () => now);
  const outcome = await tools.execute({ id: "c1", name: "search_files", args: { path: "many", text: "needle" } }, new AbortController().signal);
  clock.mock.restore();
  assert.ok(outcome.ok, JSON.stringify(outcome));
  const payload = outcome.payload as unknown as { entries: unknown[]; truncated: boolean };
  assert.deepEqual([payload.entries.length, payload.truncated], [0, true], "not read: the result says it is not complete (V-10b)");
  // One limit, 2 s from the search's start on the guard's clock, for the listing and every read: the first file's
  // six tries end at 1,500 ms, the second file's two at 2,000 ms, and each later file has only the first try every
  // read makes: 14 at most. Reads without the search's limit would make six each, 48.
  assert.ok(every.opens() <= 14, `${every.opens()} tries`);
});

function inspectCall(dir: string): EffectiveWorkflowToolCall {
  return { id: "c1", name: "inspect_files", args: { path: dir } } as unknown as EffectiveWorkflowToolCall;
}

test("U-213: inspect_files is limited in time and ends with the signal, in its own words", async (t) => {
  const insp = path.join(root, "insp");
  const file = path.join(insp, "x.txt");
  let tries = 0;
  let slowMs = 0;
  // inspect_files takes its limit from the guard's clock (performance.now, REAL_CLOCK) and offers no option for
  // it, so for the counts the clock is the test's own and moves only by each try's `slowMs`: the counts do not
  // hang on the machine's speed. The guard's waits stay real; the signal case below uses the real clock.
  let now = 0;
  const workspace = await createWorkspace({ root });
  // Each entry's lstat runs once per try: the folder changes there on every try.
  const tools = createToolRunner({
    workspace,
    privacy: createFakePrivacy(),
    fileOps: {
      lstat: async (target) => {
        if (target === file) {
          tries += 1;
          now += slowMs;
          await touch(insp);
        }
        return fs.promises.lstat(target, { bigint: true });
      },
    },
  });
  assert.ok(tools.executeWorkflowTool !== undefined);
  const clock = t.mock.method(performance, "now", () => now);
  // Quick tries: the 2 s limit is never reached on the guard's clock, so the count alone decides.
  const kept = await tools.executeWorkflowTool(inspectCall("insp"), new AbortController().signal);
  assert.deepEqual([kept.ok ? "listed" : kept.code, tries], ["io_error", GUARD_ATTEMPTS]);
  tries = 0;
  slowMs = 700;
  now = 0;
  // Tries of 700 ms end at 700, 1400 and 2100 ms on the guard's clock: a third starts, a fourth does not.
  const slow = await tools.executeWorkflowTool(inspectCall("insp"), new AbortController().signal);
  assert.deepEqual([slow.ok ? "listed" : slow.code, tries], ["io_error", 3], "tries of 700 ms: none starts after 2 s");
  clock.mock.restore();
  tries = 0;
  slowMs = 0;
  // Aborted as the first wait begins: the wait is cut, and no 200 or 500 ms wait follows.
  const controller = new AbortController();
  const timers = abortAtFirstWait(t, controller);
  const cut = await tools.executeWorkflowTool(inspectCall("insp"), controller.signal);
  timers.restore();
  assert.deepEqual(waitsSeen(timers.waits), [[50, false, true]], "the 50 ms wait was cleared and never ran; no later wait was registered");
  assert.equal(tries, 3, "three tries, none after the abort");
  assert.deepEqual(cut.ok ? "listed" : [cut.code, cut.message], ["cancelled", "inspect_files cancelled"], "its existing words");
});
