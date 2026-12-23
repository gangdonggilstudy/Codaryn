/**
 * T7 (docs/testing.md 6, scenario table; TS-D1): a process ended while it writes a file leaves the target as it
 * was before, as it is after, or absent (a new file), never half written. A child process (tests/fixtures/
 * t7-write-child.ts) replaces or creates a large file through the product's workspace writeText; the test watches
 * the folder and ends the child (TerminateProcess on Windows) as soon as a temporary file or the target itself is
 * partly written, a fixed number of times, and checks the target's bytes each time. At least one end must fall
 * in the middle of the write (a temporary file left longer than nothing and shorter than the content), so a test
 * that only ended the child before it wrote cannot pass by itself.
 *
 * Known limit (임시 파일 잔여는 알려진 한계): the temporary `.<name>.<hex>.codaryn-tmp` beside the target stays
 * after such an end, and nothing removes it later. How to handle it waits on the user's decision (처리 방법은
 * 사용자 결정 대기, PM after security-gaps-codex4-01), so the test does not judge it and removes it itself.
 * Made-up content; folders under the system's temporary directory of the test run.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createSandbox } from "../fixtures/builders.js";
import { NODE } from "../support/cli.js";

/** Large enough that the write takes many chunks, small enough for a short test. */
const SIZE = 32 * 1024 * 1024;
const CHILD = fileURLToPath(new URL("../fixtures/t7-write-child.js", import.meta.url));
const TEMPORARY = ".codaryn-tmp";
/** Each attempt: replace an existing file, or create a new one. */
const ATTEMPTS = ["replace", "replace", "replace", "replace", "create", "create"] as const;

const hashOf = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const BEFORE = hashOf(Buffer.alloc(SIZE, "a"));
const AFTER = hashOf(Buffer.alloc(SIZE, "b"));

function sizeOf(file: string): number {
  try {
    return statSync(file).size;
  } catch {
    return -1;
  }
}

function temporarySizes(dir: string): number[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(TEMPORARY))
    .map((name) => sizeOf(join(dir, name)));
}

interface Attempt {
  readonly kind: (typeof ATTEMPTS)[number];
  /** "before", "after", "absent", or "partial <size>" (half written). */
  readonly state: string;
  /** The child was ended while a temporary file or the target was partly written. */
  readonly endedWhileWriting: boolean;
  /** A temporary file longer than nothing and shorter than the content was left: the end fell in the write. */
  readonly temporaryCut: boolean;
  readonly childFinished: boolean;
}

async function attempt(dir: string, kind: (typeof ATTEMPTS)[number]): Promise<Attempt> {
  mkdirSync(dir);
  const target = join(dir, "target.txt");
  if (kind === "replace") writeFileSync(target, Buffer.alloc(SIZE, "a"));
  const child = spawn(NODE, [CHILD, dir, "target.txt", "b", String(SIZE)], { stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  let err = "";
  child.stdout.on("data", (chunk: Buffer) => (out += chunk.toString("utf8")));
  child.stderr.on("data", (chunk: Buffer) => (err += chunk.toString("utf8")));
  let exited = false;
  const exit = new Promise<void>((resolve) => child.on("exit", () => {
    exited = true;
    resolve();
  }));
  const deadline = Date.now() + 20_000;
  let endedWhileWriting = false;
  try {
    while (!out.includes("writing") && !exited && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 2));
    assert.ok(out.includes("writing"), `the child did not start writing: ${err}`);
    while (!exited && Date.now() < deadline) {
      const partTemporary = temporarySizes(dir).some((size) => size > 0 && size < SIZE);
      const targetSize = sizeOf(target);
      const partTarget = targetSize >= 0 && targetSize < SIZE;
      if (partTemporary || partTarget) {
        endedWhileWriting = true;
        break;
      }
      await new Promise((resolve) => setImmediate(resolve));
    }
  } finally {
    child.kill();
    await exit;
  }
  const childFinished = out.includes("done");
  let state: string;
  if (!existsSync(target)) state = "absent";
  else {
    const hash = hashOf(readFileSync(target));
    state = hash === BEFORE ? "before" : hash === AFTER ? "after" : `partial ${sizeOf(target)}`;
  }
  const temporaryCut = temporarySizes(dir).some((size) => size > 0 && size < SIZE);
  // The leftover temporary file is the known limit: not judged, removed with the attempt's folder.
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  return { kind, state, endedWhileWriting, temporaryCut, childFinished };
}

test("T7 a write ended by force leaves the target before, after or absent, never half written", { timeout: 120_000 }, async (t) => {
  const sb = createSandbox(t);
  const results: Attempt[] = [];
  for (const [index, kind] of ATTEMPTS.entries()) {
    const result = await attempt(join(sb.workspace, `attempt-${index}`), kind);
    t.diagnostic(`attempt ${index}: ${JSON.stringify(result)}`);
    results.push(result);
  }

  for (const [index, result] of results.entries()) {
    const allowed = result.kind === "replace" ? ["before", "after"] : ["absent", "after"];
    assert.ok(allowed.includes(result.state), `attempt ${index} (${result.kind}): the target is ${result.state}`);
  }
  // Not a test of ending the child before it wrote: at least one end fell in the middle of the write.
  const cut = results.filter((result) => result.temporaryCut && !result.childFinished).length;
  assert.ok(cut >= 1, `no attempt ended the child in the middle of its write: ${JSON.stringify(results)}`);
});
