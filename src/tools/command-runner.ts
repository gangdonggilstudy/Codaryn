/**
 * Real command runner: starts one process without a shell, with a filtered environment,
 * a time limit, an output cap and cancellation.
 *
 * Windows: the name is looked up with PATH and PATHEXT of the child environment (see
 * `windows-launch.ts`). Nothing that resolves into the workspace is started (T-4). `.exe` and
 * `.com` start without a shell. `.cmd` and `.bat` start through `cmd.exe /d /s /c` only when the
 * script path and every argument use a narrow character set; anything else is refused as
 * `spawnFailed`. Other systems: the name is passed to `spawn` as before (no shell).
 *
 * Production code builds the runner with `createWorkspaceCommandRunner` (index.ts), which sets
 * `allowEnvValue` and `workspaceRoot`. Without them the env value check is off and, on Windows,
 * every `.cmd`/`.bat` is refused and executables are not checked against the workspace.
 *
 * Settling (T-2): the run ends when the child process exits. Its exit code is final then, and the
 * time limit no longer applies. The pipes are read for PIPE_GRACE_AFTER_EXIT_MS more and then
 * closed, even when a descendant still holds them. The tree is ended (time limit or cancel) only
 * while the child is alive; an ended child's PID is never signalled or passed to taskkill.
 *
 * Unfinished output (V-2): when the run settles before a stream was read to its end (pipes closed
 * after the grace or the close wait), or a stop (time limit, cancel) ended the command, the stream
 * may end inside a secret. Such a cut can only fall in the stream's last line, so the runner drops
 * that unfinished line before it returns (`dropUnfinishedLine`, at most 4096 bytes). Complete lines
 * stay. `truncated` is not set for this; it means the capture cap only.
 *
 * Known limits (not OS isolation):
 * - Descendants that are still running when the child exits (a server started in the background,
 *   `start /b`, a detached process) are not ended. They can outlive the run and the CLI.
 * - Windows scripts: arguments with spaces, quotes, `%`, `!`, parentheses, `,`, `;`, wildcards
 *   or non-ASCII characters cannot be passed to a `.cmd`/`.bat`. A script under a path with
 *   such characters (for example `Program Files (x86)`) or on a UNC path is refused.
 *   Batch files see `=` and `,` as delimiters in `%1`..`%9`; `%*` keeps the arguments as given.
 * - What a script starts (for example the scripts in `package.json` that `npm test` runs) is
 *   not checked by this runner. Such files can be workspace content.
 * - Tree termination is best effort. Windows uses `taskkill /T /F` (forced, no graceful stop).
 *   POSIX signals the process group (SIGTERM, then SIGKILL after 2 s, also when the leader has
 *   already exited: a group id is not reused while the group has members). Descendants that left
 *   the tree or the group (detached, re-parented after their parent exited, own session) are not
 *   reached. The child can also exit between the alive check and taskkill.
 * - The child's file and network access are not restricted.
 * - Output is captured raw and decoded as UTF-8. The caller masks it. A secret written in another
 *   encoding (UTF-16LE, CP949) is not recognized by masking.
 * - Allow-listed variables are dropped when `allowEnvValue` rejects their value. On Windows,
 *   libuv still adds its own required variables (USERNAME, USERDOMAIN, HOMEDRIVE, HOMEPATH,
 *   LOGONSERVER, SYSTEMDRIVE) from the parent, without that check.
 */

import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import path from "node:path";

import { CHILD_ENV_ALLOWLIST, MAX_COMMAND_OUTPUT_BYTES, PRIVACY_TOKEN_PATTERN_SOURCE } from "../contracts/index.js";
import type { RunCommandPayload } from "../contracts/index.js";

import { envValue, planWindowsLaunch, realExecutableFileSystem } from "./windows-launch.js";
import type { WindowsLaunch } from "./windows-launch.js";

export interface CommandRunRequest {
  readonly executable: string;
  readonly args: readonly string[];
  readonly cwdAbsolute: string;
  readonly timeoutMs: number;
}

export interface CommandSpawnFailure {
  readonly spawnFailed: true;
  readonly message: string;
}

/**
 * Shared shape. `src/verify` declares the same shape in its own directory.
 *
 * The runner returns RAW output: each stream holds up to MAX_COMMAND_OUTPUT_BYTES plus
 * COMMAND_CAPTURE_SLACK_BYTES, and `truncated` means bytes beyond that capture were dropped.
 * The slack lets the caller mask first and cut afterwards, so a secret that crosses the cap is
 * still whole when it is masked. `run_command` masks and cuts to MAX_COMMAND_OUTPUT_BYTES.
 * A stream that was not read to its end comes without its unfinished last line (V-2).
 */
export interface CommandRunner {
  run(
    request: CommandRunRequest,
    signal: AbortSignal,
  ): Promise<RunCommandPayload | CommandSpawnFailure>;
}

export interface CommandRunnerOptions {
  /** Parent environment to filter. Defaults to `process.env`. */
  readonly parentEnv?: NodeJS.ProcessEnv;
  /** Defaults to `process.platform`. */
  readonly platform?: NodeJS.Platform;
  /**
   * Value check for allow-listed variables. A variable whose value fails it is not passed.
   * Production code injects `envValueFreeOfSecrets(privacy)`. Without it, values are not checked.
   * The same check (true: the text holds no registered secret) keeps the V-2 cut of an unfinished
   * line from splitting a registered secret that is whole in the output (`dropUnfinishedLine`).
   */
  readonly allowEnvValue?: EnvValueCheck;
  /**
   * Real path of the workspace root. Windows only: `.cmd` and `.bat` files inside it are not run,
   * and without it no `.cmd` or `.bat` file is run at all.
   */
  readonly workspaceRoot?: string;
}

/**
 * The value check of `allowEnvValue`: true when a text holds no registered secret.
 * command-evidence-mask (D5): `envValueFreeOfSecrets` also gives the run's `mask` (the text as the
 * gate masks it, null when it cannot be masked). With it the V-2 cut finds a registered value across
 * it also when values overlap or one lies inside another, which the true/false answer cannot tell: a
 * text that holds the outer value always holds the inner one too.
 */
export interface EnvValueCheck {
  (value: string): boolean;
  readonly mask?: (text: string) => string | null;
}

/** Extra bytes captured beyond MAX_COMMAND_OUTPUT_BYTES, so that masking happens before the cut. */
export const COMMAND_CAPTURE_SLACK_BYTES = 4_096;
const CAPTURE_LIMIT_BYTES = MAX_COMMAND_OUTPUT_BYTES + COMMAND_CAPTURE_SLACK_BYTES;

/** After a kill request, wait this long for the process to close before giving up on it. */
const CLOSE_WAIT_AFTER_KILL_MS = 5_000;
/**
 * After the child exits, keep reading the pipes this long for output still in flight (T-2).
 * Then the run is settled even when a descendant still holds the pipes.
 */
export const PIPE_GRACE_AFTER_EXIT_MS = 500;
/** POSIX only: time between SIGTERM and SIGKILL. */
const TERM_TO_KILL_MS = 2_000;

/** V-2: at most this many bytes of a stream's unfinished last line are dropped. */
export const MAX_UNFINISHED_LINE_DROP_BYTES = 4_096;
/** V-2: how far before a cut a registered secret that crosses it is looked for (UTF-16 units). */
const CROSSING_SEARCH_UNITS = 16_384;
/** D5: how many overlapping values in a row the cut steps back over before it keeps nothing past the search start. */
const MAX_CROSSING_STEPS = 64;
/** D5: a run of touching privacy tokens; the gate merges touching matches into one token. */
const TOKEN_RUN = new RegExp(`(?:${PRIVACY_TOKEN_PATTERN_SOURCE})+`, "g");
/** D5: what stands for a token run when two masked texts are compared. Masked text holds the marker only in tokens. */
const TOKEN_MARK = "[[CODARYN_SECRET]]";

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

/** UTF-8 size of one UTF-16 unit that is not part of a pair. */
function unitUtf8Bytes(code: number): number {
  return code < 0x80 ? 1 : code < 0x800 ? 2 : 3;
}

/**
 * V-2: what is kept of a stream that was not read to its end. Its last line, the text after the
 * last "\n" (all of it when there is none), may stop inside a secret, so it is dropped, but at most
 * MAX_UNFINISHED_LINE_DROP_BYTES of it: a longer line keeps its beginning. Complete lines stay.
 *
 * `secretFree` (true when a text holds no registered secret, as `envValueFreeOfSecrets`) moves the
 * cut back to the start of a registered secret that is whole in `text` but crosses the cut: a cut
 * inside a long line, or a multi-line secret around the last line break. Masking would recognize
 * such a secret only when it is whole. Without `secretFree`, the cut is not moved.
 * command-evidence-mask (D5, privacy.md 6): with the run's mask on the check (EnvValueCheck.mask),
 * values that overlap or lie inside one another are found too, and the cut moves before the earliest
 * start of those across it (maskedCrossingCut). A bare true/false check finds a value only when no
 * other registered value lies inside it or overlaps it (crossingSafeCut).
 *
 * Limit: a multi-line secret that the stop itself cut after one of its line breaks keeps its first
 * lines, because it is not whole anywhere and masking cannot recognize the part.
 */
export function dropUnfinishedLine(text: string, secretFree?: EnvValueCheck): string {
  const lineStart = text.lastIndexOf("\n") + 1;
  let cut = text.length;
  let dropped = 0;
  while (cut > lineStart) {
    const last = text.charCodeAt(cut - 1);
    const pair = cut - 2 >= lineStart && isLowSurrogate(last) && isHighSurrogate(text.charCodeAt(cut - 2));
    const bytes = pair ? 4 : unitUtf8Bytes(last);
    if (dropped + bytes > MAX_UNFINISHED_LINE_DROP_BYTES) break;
    dropped += bytes;
    cut -= pair ? 2 : 1;
  }
  if (secretFree === undefined) return text.slice(0, cut);
  const mask = secretFree.mask;
  return text.slice(0, mask === undefined ? crossingSafeCut(text, cut, secretFree) : maskedCrossingCut(text, cut, mask));
}

/**
 * command-evidence-mask (D5): `cut`, or the earliest start of the registered values whole in `text`
 * that cross it, overlapping ones and one inside another included.
 * A value crosses a point when masking the text from the search start to the end differs from
 * masking the two sides apart: masking is local otherwise. Runs of touching tokens are compared as one
 * mark, since the gate merges touching matches into one token; two values that touch at the point are
 * each whole on their side. The latest start whose window still differs is found by narrowing and
 * becomes the cut, until no value crosses it: a value that started earlier and crossed the old cut
 * crosses the new one too. A value that starts more than CROSSING_SEARCH_UNITS before the cut is not
 * looked for. Without registered values masking changes nothing and the cut stays.
 * evidence-lows (Low-3): when the search cannot finish (more than MAX_CROSSING_STEPS steps, or a text the
 * mask cannot mask), the cut falls back: a failed mask keeps nothing; else the search start, moved off
 * the low half of a surrogate pair, and to its line's start when a value crosses it (to the text's start
 * when a value crosses that too), so the fallback splits neither a value nor a character.
 */
function maskedCrossingCut(text: string, cut: number, mask: (text: string) => string | null): number {
  const from = Math.max(0, cut - CROSSING_SEARCH_UNITS);
  const shape = (masked: string): string => masked.replace(TOKEN_RUN, TOKEN_MARK);
  let failed = false;
  const masked = (part: string): string => {
    const one = mask(part);
    if (one === null) failed = true;
    return one ?? "";
  };
  /** Whether a value whole in text[windowStart, end) crosses `point`; `after` is text[point, end) masked. */
  const crossesAt = (windowStart: number, point: number, after: string = masked(text.slice(point))): boolean =>
    shape(masked(text.slice(windowStart))) !== shape(masked(text.slice(windowStart, point)) + after);
  const fallback = (): number => {
    if (failed) return 0;
    let at = from;
    if (at > 0 && isLowSurrogate(text.charCodeAt(at)) && isHighSurrogate(text.charCodeAt(at - 1))) at -= 1;
    if (!crossesAt(Math.max(0, at - CROSSING_SEARCH_UNITS), at)) return failed ? 0 : at;
    const lineStart = text.lastIndexOf("\n", at - 1) + 1;
    if (!failed && lineStart < at && !crossesAt(Math.max(0, lineStart - CROSSING_SEARCH_UNITS), lineStart)) return failed ? 0 : lineStart;
    return 0;
  };
  let current = cut;
  for (let step = 0; current > from; step += 1) {
    const after = masked(text.slice(current));
    const crosses = (start: number): boolean => crossesAt(start, current, after);
    if (!crosses(from)) return failed ? fallback() : current;
    if (failed || step >= MAX_CROSSING_STEPS) return fallback();
    // Largest start in [from, current - 1] whose window still holds a value across `current`.
    let low = from;
    let high = current - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (crosses(mid)) low = mid;
      else high = mid - 1;
    }
    if (failed) return fallback();
    current = low;
  }
  return current;
}

/**
 * `cut`, or the start of a registered secret that is whole in `text` and crosses `cut`, for a bare
 * check without the run's mask. `secretFree` only says whether a text holds a secret, so the crossing
 * one is found by narrowing: the longest secret-free stretch that ends at the cut, the longest one that
 * starts there, and, when the two together hold a secret, the last start whose window still holds it.
 * Occurrences are assumed not to overlap, since a text that holds an outer value also holds the ones
 * inside it; production checks carry the mask (maskedCrossingCut). A secret that starts more than
 * CROSSING_SEARCH_UNITS before the cut is not looked for.
 */
function crossingSafeCut(text: string, cut: number, secretFree: (text: string) => boolean): number {
  const free = (from: number, to: number): boolean => secretFree(text.slice(from, to));
  // Smallest `from` with text[from, cut) free: a shorter window of a free one is free too.
  let low = Math.max(0, cut - CROSSING_SEARCH_UNITS);
  let high = cut;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (free(mid, cut)) high = mid;
    else low = mid + 1;
  }
  const left = low;
  // Largest `to` with text[cut, to) free.
  low = cut;
  high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (free(cut, mid)) low = mid;
    else high = mid - 1;
  }
  const right = low;
  if (free(left, right)) return cut;
  // Only a secret across the cut makes text[left, right) hold one. Find where it starts.
  low = left;
  high = cut - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (!free(mid, right)) low = mid;
    else high = mid - 1;
  }
  return low;
}

/**
 * Keeps only CHILD_ENV_ALLOWLIST variables. Names compare case-insensitively on Windows.
 * With `allowValue`, an allow-listed variable whose value fails the check is dropped too.
 */
export function buildChildEnv(
  parentEnv: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
  allowValue?: (value: string) => boolean,
): Record<string, string> {
  const allowed = new Set<string>(CHILD_ENV_ALLOWLIST);
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(parentEnv)) {
    if (value === undefined) continue;
    const key = platform === "win32" ? name.toUpperCase() : name;
    if (!allowed.has(key)) continue;
    if (allowValue !== undefined && !allowValue(value)) continue;
    env[name] = value;
  }
  return env;
}

/** Collects at most `limitBytes` of a stream. `truncated` is set when bytes were dropped. */
export class OutputCapture {
  private readonly chunks: Buffer[] = [];
  private bytes = 0;
  truncated = false;

  constructor(private readonly limitBytes: number = CAPTURE_LIMIT_BYTES) {}

  push(chunk: Buffer): void {
    const remaining = this.limitBytes - this.bytes;
    if (chunk.length > remaining) this.truncated = true;
    if (remaining <= 0) return;
    const kept = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
    this.chunks.push(kept);
    this.bytes += kept.length;
  }

  text(): string {
    return Buffer.concat(this.chunks).toString("utf8");
  }
}

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "unknown";
}

/**
 * Low-level constructor: uses exactly the options given. For a run, build the runner with
 * `createWorkspaceCommandRunner({ workspace, privacy })` from index.ts instead, and hand that one
 * runner to both `createToolRunner` and the verifier runner. `createCommandRunner()` without
 * options passes allow-listed variables unchecked and does not know the workspace.
 */
export function createCommandRunner(options: CommandRunnerOptions = {}): CommandRunner {
  const parentEnv = options.parentEnv ?? process.env;
  const platform = options.platform ?? process.platform;
  const isWindows = platform === "win32";
  const systemRoot = envValue(parentEnv, "SystemRoot") ?? "C:\\Windows";

  /** Decides what to start. Windows looks the name up itself; other systems leave it to spawn. */
  async function plan(
    request: CommandRunRequest,
    env: Record<string, string>,
  ): Promise<WindowsLaunch | CommandSpawnFailure> {
    if (!isWindows) {
      return { file: request.executable, args: request.args, verbatimArguments: false, env };
    }
    try {
      const planned = await planWindowsLaunch({
        executable: request.executable,
        args: request.args,
        cwdAbsolute: request.cwdAbsolute,
        env,
        workspaceRoot: options.workspaceRoot,
        systemRoot,
        fileSystem: realExecutableFileSystem,
      });
      return planned.ok ? planned.launch : { spawnFailed: true, message: planned.message };
    } catch {
      return { spawnFailed: true, message: "could not start process (unknown)" };
    }
  }

  function killTree(child: ChildProcess): NodeJS.Timeout | undefined {
    const pid = child.pid;
    if (pid === undefined) return undefined;
    if (isWindows) {
      const taskkill = path.win32.join(systemRoot, "System32", "taskkill.exe");
      let usedFallback = false;
      const killChild = (): void => {
        // error, exit and close may all report the same failure; never signal an ended child (T-2).
        if (usedFallback || child.exitCode !== null || child.signalCode !== null) return;
        usedFallback = true;
        child.kill();
      };
      const failed = (code: number | null): void => {
        if (code !== 0) killChild();
      };
      try {
        const killer = spawn(taskkill, ["/PID", String(pid), "/T", "/F"], {
          stdio: "ignore",
          windowsHide: true,
          shell: false,
        });
        killer.once("error", killChild);
        killer.once("exit", failed);
        killer.once("close", failed);
      } catch {
        killChild();
      }
      return undefined;
    }
    const signalGroup = (sig: NodeJS.Signals): void => {
      try {
        process.kill(-pid, sig);
      } catch {
        child.kill(sig);
      }
    };
    signalGroup("SIGTERM");
    return setTimeout(() => signalGroup("SIGKILL"), TERM_TO_KILL_MS);
  }

  const notStarted: RunCommandPayload = { exitCode: null, stdout: "", stderr: "", timedOut: false, truncated: false };

  return {
    async run(request, signal) {
      if (signal.aborted) return notStarted;
      const launch = await plan(request, buildChildEnv(parentEnv, platform, options.allowEnvValue));
      if ("spawnFailed" in launch) return launch;
      if (signal.aborted) return notStarted;

      return new Promise((resolve) => {
        const stdout = new OutputCapture();
        const stderr = new OutputCapture();
        /** Set when a stream delivered its end: everything written to it has been read. */
        const ended = { stdout: false, stderr: false };
        /**
         * V-2: a stream that a stop (time limit, cancel) ended, or that was not read to its end,
         * loses its unfinished last line. A stream cut by the capture cap is left to the caller's
         * slack rule (`truncated`). A stream read to its end without a stop is complete.
         */
        const settledText = (capture: OutputCapture, reachedEnd: boolean): string => {
          const text = capture.text();
          if (capture.truncated || (reachedEnd && !stopping)) return text;
          return dropUnfinishedLine(text, options.allowEnvValue);
        };
        const payload = (exitCode: number | null, timedOut: boolean): RunCommandPayload => ({
          exitCode,
          stdout: settledText(stdout, ended.stdout),
          stderr: settledText(stderr, ended.stderr),
          timedOut,
          truncated: stdout.truncated || stderr.truncated,
        });

        let child: ChildProcess;
        try {
          child = spawn(launch.file, [...launch.args], {
            cwd: request.cwdAbsolute,
            env: launch.env,
            shell: false,
            windowsHide: true,
            // Only cmd.exe gets a command line built by `planWindowsLaunch`, passed as is.
            windowsVerbatimArguments: launch.verbatimArguments,
            stdio: ["ignore", "pipe", "pipe"],
            // POSIX: own process group, so the whole group can be signalled.
            detached: !isWindows,
          });
        } catch (error) {
          resolve({ spawnFailed: true, message: `could not start process (${errorCode(error)})` });
          return;
        }

        let settled = false;
        let stopping = false;
        let timedOut = false;
        let started = false;
        /** Set when the child process itself has ended (T-2). Its exit code is final then. */
        let exited = false;
        let exitCode: number | null = null;
        let escalateTimer: NodeJS.Timeout | undefined;
        let closeWaitTimer: NodeJS.Timeout | undefined;
        let graceTimer: NodeJS.Timeout | undefined;

        const settle = (result: RunCommandPayload | CommandSpawnFailure): void => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutTimer);
          clearTimeout(escalateTimer);
          clearTimeout(closeWaitTimer);
          clearTimeout(graceTimer);
          signal.removeEventListener("abort", onAbort);
          resolve(result);
        };

        /** Stops reading: a descendant may keep the pipes open for as long as it likes. */
        const settleWithoutPipes = (): void => {
          child.stdout?.destroy();
          child.stderr?.destroy();
          settle(payload(stopping ? null : exitCode, timedOut));
        };

        const stop = (): void => {
          if (stopping || settled) return;
          // T-2: the tree is only ended while the child is alive. An ended child's PID may already
          // belong to an unrelated process, so it is never signalled or passed to taskkill.
          if (exited) {
            settleWithoutPipes();
            return;
          }
          stopping = true;
          escalateTimer = killTree(child);
          closeWaitTimer = setTimeout(settleWithoutPipes, CLOSE_WAIT_AFTER_KILL_MS);
        };

        const onAbort = (): void => stop();
        const timeoutTimer = setTimeout(() => {
          timedOut = true;
          stop();
        }, request.timeoutMs);
        signal.addEventListener("abort", onAbort, { once: true });

        child.stdout?.on("data", (chunk: Buffer) => stdout.push(chunk));
        child.stderr?.on("data", (chunk: Buffer) => stderr.push(chunk));
        child.stdout?.on("end", () => {
          ended.stdout = true;
        });
        child.stderr?.on("end", () => {
          ended.stderr = true;
        });
        child.on("spawn", () => {
          started = true;
        });
        child.on("error", (error) => {
          if (!started) {
            settle({ spawnFailed: true, message: `could not start process (${errorCode(error)})` });
          }
          // After start an error means a failed kill. Close or the wait timer settles the run.
        });
        child.on("exit", (code) => {
          exited = true;
          exitCode = code;
          // The command finished: its time limit no longer applies (T-2).
          clearTimeout(timeoutTimer);
          // A stop in progress keeps its own wait (POSIX may still escalate to the group).
          // Otherwise output still in flight gets a short grace, then the pipes are closed even
          // when a background descendant holds them.
          if (!stopping) graceTimer = setTimeout(settleWithoutPipes, PIPE_GRACE_AFTER_EXIT_MS);
        });
        child.on("close", (code) => {
          settle(payload(stopping ? null : (exitCode ?? code), timedOut));
        });
      });
    },
  };
}
