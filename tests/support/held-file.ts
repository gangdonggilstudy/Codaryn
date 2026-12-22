/**
 * U-176, U-193, U-218 (review lock-holder-review-codex2-01 L-2: one holder instead of three copies): a real
 * handle on a file that another process keeps open, as some scanners keep the lock file. PowerShell opens
 * the file sharing reading only ("Read", no deletion) or nothing ("None"), prints "held", and keeps the
 * handle until the parent says "release" (no time given) or for the given milliseconds. Windows only; the
 * callers skip elsewhere.
 *
 * The timed hold is a .NET sleep, not Start-Sleep: PowerShell looks Start-Sleep up on its first call, after
 * "held", and that took 0.4-1.0 s on a busy Windows PC (about 60 ms on an idle one), so a "300 ms" hold
 * could last as long as the lock release's whole retry window (RELEASE_RETRY_DELAYS_MS, 775 ms).
 *
 * Test harness code, not product code. The file's path reaches PowerShell in an environment variable whose
 * name the caller gives (heldFileOpener), so each test keeps the variable it used before.
 */

import { spawn } from "node:child_process";
import type { TestContext } from "node:test";

/** A real owned handle. `isOpen`: the holder has not ended yet (its close event not seen). */
export interface HeldFile {
  readonly closed: Promise<void>;
  release(): Promise<void>;
  isOpen(): boolean;
}

/** What the other process shares while it holds the file: reading only (no deletion), or nothing. */
export type HeldFileShare = "Read" | "None";

/** Holds `file` until released (`autoCloseMs` null) or for `autoCloseMs` ms; released at the test's end. */
export type HoldOpen = (t: TestContext, file: string, autoCloseMs?: number | null, share?: HeldFileShare) => Promise<HeldFile>;

const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;

/** The holder of a test, passing the file's path to PowerShell in the environment variable `envName`. */
export function heldFileOpener(envName: string): HoldOpen {
  if (!ENV_NAME.test(envName)) throw new Error(`not an environment variable name for PowerShell: ${envName}`);
  return async (t, file, autoCloseMs = null, share = "Read") => {
    const wait = autoCloseMs === null ? 'if ([Console]::In.ReadLine() -ne "release") { exit 2 }' : '[System.Threading.Thread]::Sleep(' + autoCloseMs + ')';
    const script = '$h = [System.IO.File]::Open($env:' + envName + ', "Open", "Read", "' + share + '"); try { [Console]::Out.WriteLine("held"); ' + wait + ' } finally { $h.Dispose() }';
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { env: { ...process.env, [envName]: file }, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let ended = false, released = false, expired = false, output = "", errors = "";
    child.stderr.on("data", (chunk: Buffer) => { errors = (errors + chunk.toString()).slice(-2048); });
    child.stdin.on("error", () => undefined);
    // A safety bound, independent of the release/retry timing the cases verify.
    const watchdog = setTimeout(() => { expired = true; if (child.exitCode === null && child.signalCode === null) child.kill(); }, 60_000);
    watchdog.unref();
    const closed = new Promise<void>((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code) => {
        ended = true; clearTimeout(watchdog);
        if (code === 0 && !expired) resolve(); else reject(new Error('holder failed (watchdog=' + expired + ', code=' + code + '): ' + errors));
      });
    });
    void closed.catch(() => undefined);
    const release = async (): Promise<void> => {
      if (!ended && !released) { released = true; child.stdin.end("release\n"); }
      await closed;
    };
    t.after(release);
    await new Promise<void>((resolve, reject) => {
      child.stdout.on("data", (chunk: Buffer) => { output += chunk.toString(); if (output.includes("held")) resolve(); });
      child.once("error", reject);
      child.once("close", () => reject(new Error('holder ended before readiness: ' + errors)));
    });
    return { closed, release, isOpen: () => !ended };
  };
}
