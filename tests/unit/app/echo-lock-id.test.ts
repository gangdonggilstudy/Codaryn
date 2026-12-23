/**
 * echo-fixes D1 (review echo-sweep-codex3-01): the workspace_locked message names the lock holder's
 * run id only when it has the form createRunId writes (`src/app/input/run-id.ts`, P-3). Any other
 * text read from `.codaryn/lock.json` (a key shape, the current key, a registered value, an empty
 * id, an id of the looser listing form) is left out and only the pid is named (N-14: a free string
 * read from a file is not shown as text). Before, lockedMessage put the file's runId as it was into
 * the JSON line of `run` and `revert`.
 *
 * The CLI cases plant a lock held by this test process (a live pid) and run a copy of the built CLI
 * (as installCopy does), so the sandbox is never refused as the install directory. Made values only:
 * the key shape is put together from parts, the current key is a fake key from tests/fixtures/secrets.ts.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { lockedMessage } from "../../../src/app/assembly.js";
import type { LockInfo } from "../../../src/store/index.js";
import { createSandbox } from "../../fixtures/builders.js";
import { createFileArgs, textStep, toolStep, writeGeneralTask } from "../../fixtures/general-tasks.js";
import { FAKE_API_KEY } from "../../fixtures/secrets.js";
import { installCopy } from "../../fixtures/self-dev.js";
import { cliEnv, lockPath, startCli } from "../../support/cli.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const made = (length: number, step: number, start: number): string =>
  Array.from({ length }, (_, i) => ALPHABET[(i * step + start) % ALPHABET.length]).join("");
/** A made value of the Anthropic key shape, put together so the source holds no key-shaped text. */
const KEY_SHAPE = ["sk", "ant", "api03", made(48, 13, 1)].join("-");
const REGISTERED = `Rg${made(16, 29, 3)}`;
const REGISTERED_ENV = "CODARYN_ECHO_LOCK_REG";
const CREATED = "20261114T000000Z-0a0a0a0a";
const PID = 4242;

/** Every 8-character piece of `value` found in `text`. */
function pieces(text: string, value: string): number {
  let found = 0;
  for (let i = 0; i + 8 <= value.length; i += 1) if (text.includes(value.slice(i, i + 8))) found += 1;
  return found;
}

function holder(runId: string, pid = PID): LockInfo {
  return { pid, runId, startedAt: "2026-11-14T00:00:00.000Z" };
}

/** Ids that are not of the created form; none may be shown. */
const NOT_SHOWN: readonly (readonly [string, string])[] = [
  ["a key shape", KEY_SHAPE],
  ["the current key", FAKE_API_KEY],
  ["a registered value", REGISTERED],
  ["an empty id", ""],
  ["an id of the listing form only", "run-1"],
  ["the created form with upper-case hex", "20261114T000000Z-0A0A0A0A"],
  ["the created form with more after it", `${CREATED}-${REGISTERED}`],
];

describe("D1: lockedMessage names only a created run id", () => {
  test("a created run id is named as before", () => {
    assert.equal(lockedMessage(holder(CREATED)), `the workspace is locked by run ${CREATED} (pid ${PID})`);
  });

  test("an unreadable lock file is named as before", () => {
    assert.equal(lockedMessage(null), "the workspace is locked by an unreadable lock file");
  });

  for (const [name, runId] of NOT_SHOWN) {
    test(`${name}: only the pid`, () => {
      const message = lockedMessage(holder(runId));
      assert.equal(message, `the workspace is locked by a run (pid ${PID})`);
      if (runId.length >= 8) assert.equal(pieces(message, runId), 0);
    });
  }
});

interface Printed {
  readonly code: unknown;
  readonly message: unknown;
  readonly stdout: string;
  readonly stderr: string;
}

describe("D1: run and revert --json with a planted lock file", () => {
  test("the JSON line and the human text hold no piece of the lock file's id", { timeout: 240_000 }, async (t) => {
    const sb = createSandbox(t);
    const copy = installCopy(sb);
    const steps = [toolStep("write_file", createFileArgs("out.txt", "a\n")), textStep("done")];
    const taskPath = writeGeneralTask(sb, { id: "echo-lock", fields: { privacy: { secretEnv: [REGISTERED_ENV] } } }, steps);
    const env = cliEnv({ extra: { [REGISTERED_ENV]: REGISTERED }, fakeApiKey: FAKE_API_KEY });
    const guard = path.join(sb.base, "net-guard.log");
    const cli = async (args: readonly string[]): Promise<Printed> => {
      const run = await startCli(args, { cwd: sb.base, env, netGuardLog: guard, cliPath: copy.cliPath, timeoutMs: 60_000 }).done;
      const line = JSON.parse(run.stdout.trim().split("\n").pop() ?? "null") as Record<string, unknown>;
      return { code: line["code"], message: line["message"], stdout: run.stdout, stderr: run.stderr };
    };

    // A run that leaves a journal, so revert reaches the lock.
    const first = JSON.parse((await startCli(["run", "--task", taskPath, "--json"], { cwd: sb.base, env, netGuardLog: guard, cliPath: copy.cliPath, timeoutMs: 60_000 }).done).stdout) as Record<string, unknown>;
    const runId = String(first["runId"]);
    const plant = (id: string): void => {
      writeFileSync(lockPath(sb.workspace), `${JSON.stringify({ pid: process.pid, runId: id, startedAt: new Date().toISOString() })}\n`);
    };

    for (const [name, id] of NOT_SHOWN) {
      plant(id);
      const ran = await cli(["run", "--task", taskPath, "--json"]);
      const reverted = await cli(["revert", "--workspace", sb.workspace, "--run", runId, "--json"]);
      assert.deepEqual([ran.code, ran.message], ["workspace_locked", `the workspace is locked by a run (pid ${process.pid})`], name);
      assert.deepEqual([reverted.code, reverted.message], ["workspace_locked", `the workspace is locked by a run (pid ${process.pid}); nothing was changed`], name);
      if (id.length >= 8) {
        for (const printed of [ran, reverted]) assert.deepEqual([pieces(printed.stdout, id), pieces(printed.stderr, id)], [0, 0], name);
      }
    }

    plant(CREATED);
    const ran = await cli(["run", "--task", taskPath, "--json"]);
    const reverted = await cli(["revert", "--workspace", sb.workspace, "--run", runId, "--json"]);
    assert.equal(ran.message, `the workspace is locked by run ${CREATED} (pid ${process.pid})`);
    assert.equal(reverted.message, `the workspace is locked by run ${CREATED} (pid ${process.pid}); nothing was changed`);
    assert.equal(existsSync(guard) ? readFileSync(guard, "utf8") : "", "", "the CLI tried to reach a host other than 127.0.0.1");
  });
});
