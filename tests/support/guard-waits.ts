/**
 * U-213, U-238 (review u213-exact-review-codex2-01 L-1, and u213-wall-clock-review-codex3-01 L3: one copy
 * instead of three): the guard's waits between tries, seen through the host's scheduler, for the cases that
 * check that the run's signal ends a wait at once. No wall clock: abortAtFirstWait records the guard's waits
 * (GUARD_PAUSES_MS above zero: 50, 200 and 500 ms) and aborts the controller as soon as the first one is
 * registered, in a microtask, so that the wait has added its abort listener (src/workspace/guard.ts). Every
 * timer stays the host's own; the tests' other timers (a burst's 20 ms) pass through.
 *
 * Test harness code, not product code. `restore` puts setTimeout and clearTimeout back (node:test does too at
 * the test's end).
 */

import type { TestContext } from "node:test";

import { GUARD_PAUSES_MS } from "../../src/workspace/guard.js";

/** A guard wait (GUARD_PAUSES_MS above zero: 50, 200 and 500 ms) as the host's scheduler saw it. */
export interface GuardWait { readonly ms: number; fired: boolean; cleared: boolean; handle?: ReturnType<typeof setTimeout> }

/** Records the guard's waits and aborts `controller` once the first one is registered (see above). */
export function abortAtFirstWait(t: TestContext, controller: AbortController): { readonly waits: readonly GuardWait[]; restore(): void } {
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
export const waitsSeen = (waits: readonly GuardWait[]): [number, boolean, boolean][] => waits.map((wait) => [wait.ms, wait.fired, wait.cleared]);
