/**
 * U-213 after main's U-203: search_files with unreadable paths leaves unreadable entries out before
 * it counts or enters them. U-242: through Workspace.list itself with ListOptions.leaveOut
 * (hidden-entries.ts), no longer the tools' own copy (visible-list.ts). Its folder guards are
 * Workspace.list's (a walk, each folder looked at before its readdir, walked and looked at again at
 * the end); its tries again are too: six, twice at once and then after waits of 50, 200 and 500 ms,
 * none started 2 s or more after the search began, and the run's signal ends a wait. The search's
 * error texts do not change.
 *
 * The listing's leaveOut resolves a link in a listed folder through Workspace.resolve; the test's
 * workspace wraps resolve to change the folder there (a burst), inside a try, after the folder was
 * looked at.
 *
 * The time limit comes before the count by design (Codex V-16: no try starts at or after it, even when a
 * wait ends late), so on a busy machine six tries need not fit in 2 s and fewer is right. The cases
 * about the count therefore give the listing an ample limit through the contract's
 * ListOptions.retryUntil (the test's workspace wraps list), and the time limit is checked on its own:
 * the limit the search hands its listing, a limit already passed, and tries too slow for a fourth.
 * The exact schedule of the tries with a clock of the test's own is tests/unit/workspace/u213-retry-schedule.test.ts.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import type { TestContext } from "node:test";

import type { Workspace } from "../../../src/contracts/index.js";
import { compilePathSet } from "../../../src/policy/path-set.js";
import { createToolRunner } from "../../../src/tools/index.js";
import { leaveOutUnreadable } from "../../../src/tools/hidden-entries.js";
import { GUARD_ATTEMPTS, GUARD_PAUSES_MS, GUARD_TIME_LIMIT_MS } from "../../../src/workspace/guard.js";
import { createWorkspace } from "../../../src/workspace/index.js";
import { createFakePrivacy } from "./doubles.js";

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
let base = "";
let root = "";
let junctions = true;

before(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "codaryn-u213-visible-")));
  root = path.join(base, "root");
  fs.mkdirSync(path.join(root, "vis"), { recursive: true });
  fs.mkdirSync(path.join(root, "vis-target"));
  fs.mkdirSync(path.join(root, "secret"));
  fs.writeFileSync(path.join(root, "vis", "a.txt"), "alpha\n");
  fs.writeFileSync(path.join(root, "vis-target", "t.txt"), "target\n");
  try {
    fs.symlinkSync(path.join(root, "vis-target"), path.join(root, "vis", "link"), "junction");
  } catch {
    junctions = false;
  }
});

after(() => {
  fs.rmSync(base, { recursive: true, force: true });
});

/** Far beyond any of these cases: the count alone decides. */
const AMPLE_LIMIT_MS = 600_000;

/** A listing call as the test's workspace saw it: when, and the retryUntil it was given. */
interface ListCall { readonly at: number; readonly given: number | undefined }

/**
 * The workspace with resolve wrapped: resolving `vis/link` (the listing's leaveOut does, for a link) waits
 * `slowMs` and, for the first `burst` times, changes `vis` past the clock tick of its last change. Its list
 * keeps each call's retryUntil and passes the caller's (`"caller"`), an ample one (`"ample"`) or one
 * already passed (`"passed"`) to the real listing.
 */
async function burstWorkspace(burst: number, slowMs = 0, limit: "caller" | "ample" | "passed" = "caller"): Promise<{ workspace: Workspace; links: () => number; calls: () => readonly ListCall[] }> {
  const real = await createWorkspace({ root });
  let links = 0;
  const calls: ListCall[] = [];
  const workspace: Workspace = {
    ...real,
    list: async (dir, options) => {
      const at = performance.now();
      calls.push({ at, given: options?.retryUntil });
      if (limit === "caller") return real.list(dir, options);
      return real.list(dir, { ...options, retryUntil: limit === "ample" ? at + AMPLE_LIMIT_MS : at - 1 });
    },
    resolve: async (input, access) => {
      if (input === "vis/link") {
        links += 1;
        if (slowMs > 0) await sleep(slowMs);
        if (links <= burst) {
          await sleep(20);
          const sibling = path.join(root, "vis", `burst-${process.pid}.tmp`);
          fs.writeFileSync(sibling, "x");
          fs.unlinkSync(sibling);
        }
      }
      return real.resolve(input, access);
    },
  };
  return { workspace, links: () => links, calls: () => calls };
}

async function search(workspace: Workspace, signal = new AbortController().signal) {
  const tools = createToolRunner({ workspace, privacy: createFakePrivacy(), unreadablePaths: ["secret"] });
  return tools.execute({ id: "c1", name: "search_files", args: { path: "vis" } }, signal);
}

test("U-213 visible listing: a folder changed on its first three tries is listed on the fourth (time ample)", { skip: !junctions && "no junctions here" }, async () => {
  const { workspace, links } = await burstWorkspace(3, 0, "ample");
  const outcome = await search(workspace);
  assert.ok(outcome.ok, JSON.stringify(outcome));
  const paths = (outcome.payload as unknown as { entries: { path: string }[] }).entries.map((entry) => entry.path);
  assert.ok(paths.includes("vis/a.txt") && paths.includes("vis/link"), JSON.stringify(paths));
  assert.equal(links(), 4);
});

test("U-213 visible listing: a folder that changes on every try is io_error after six, in the search's words (time ample)", { skip: !junctions && "no junctions here" }, async () => {
  const { workspace, links } = await burstWorkspace(Infinity, 0, "ample");
  const outcome = await search(workspace);
  assert.deepEqual(outcome.ok ? "listed" : [outcome.code, outcome.message], ["io_error", "cannot list directory: io_error"]);
  assert.equal(links(), GUARD_ATTEMPTS);
});

test("U-213 visible listing: the search hands its listing its own limit, GUARD_TIME_LIMIT_MS after it began", { skip: !junctions && "no junctions here" }, async () => {
  const { workspace, calls } = await burstWorkspace(0);
  const began = performance.now();
  const outcome = await search(workspace);
  assert.ok(outcome.ok, JSON.stringify(outcome));
  const [call] = calls();
  assert.ok(call !== undefined && call.given !== undefined, JSON.stringify(calls()));
  const from = call.given - GUARD_TIME_LIMIT_MS;
  assert.ok(from >= began && from <= call.at, `the limit counts from ${from}, not between the search's start ${began} and its listing ${call.at}`);
});

test("U-213 visible listing: the time limit comes before the count: once it has passed, only the first try runs (io_error, the search's words)", { skip: !junctions && "no junctions here" }, async () => {
  const { workspace, links } = await burstWorkspace(Infinity, 0, "passed");
  const outcome = await search(workspace);
  assert.deepEqual(outcome.ok ? "listed" : [outcome.code, outcome.message], ["io_error", "cannot list directory: io_error"]);
  assert.equal(links(), 1, "no try after the first starts at or after the limit, so fewer than six is the design (Codex V-16)");
});

test("U-213 visible listing: no try starts 2 s or more after the search began (slow tries of a large tree)", { skip: !junctions && "no junctions here" }, async () => {
  const { workspace, links } = await burstWorkspace(Infinity, 700);
  const outcome = await search(workspace);
  assert.equal(outcome.ok ? "listed" : outcome.code, "io_error");
  // Tries of 700 ms or more: a fourth would start after 2 s. A busier machine stops sooner, as the limit allows,
  // but the first try ends well within 2 s (about 0.72 s), so a second always starts: a limit that has passed
  // already or is far too short shows as a single try (review u213-review-codex3-01, low 1).
  assert.ok(links() >= 2 && links() <= 3, `${links()} tries of 700 ms or more within 2 s`);
});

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

test("U-213 visible listing: the run's signal ends a wait at once", { skip: !junctions && "no junctions here" }, async (t) => {
  const { workspace, links } = await burstWorkspace(Infinity);
  // Aborted as the first wait begins (after the two tries at once): the wait is cut, and no 200 or 500 ms wait follows.
  const controller = new AbortController();
  const timers = abortAtFirstWait(t, controller);
  const outcome = await search(workspace, controller.signal);
  timers.restore();
  assert.deepEqual(
    timers.waits.map((wait) => [wait.ms, wait.fired, wait.cleared]),
    [[50, false, true]],
    "the 50 ms wait was cleared and never ran; no later wait was registered",
  );
  assert.equal(outcome.ok ? "listed" : outcome.code, "io_error");
  assert.equal(links(), 3, "three tries, none after the abort");
});

test("U-213 visible listing: called without options it keeps its own 2 s limit, as Workspace.list does", { skip: !junctions && "no junctions here" }, async () => {
  const { workspace, links } = await burstWorkspace(Infinity, 700);
  const dir = await workspace.resolve("vis", "read");
  assert.ok(dir.ok, JSON.stringify(dir));
  const hidden = await compilePathSet(["secret"], { match: "prefix", onUnusable: "covers" }).snapshot(workspace);
  const listed = await workspace.list(dir.path, { leaveOut: leaveOutUnreadable(workspace, hidden) });
  assert.equal(listed.ok ? "listed" : listed.code, "io_error");
  // Without its own limit, six tries of 700 ms would be made; its 2 s stops them by the third, sooner on a busier
  // machine. The first try ends well within 2 s, so a second always starts: a default limit that has passed
  // already (a listing that stops after its first try) fails here (review u213-review-codex3-01, low 1).
  assert.ok(links() >= 2 && links() <= 3, `${links()} tries of 700 ms or more within 2 s`);
});
