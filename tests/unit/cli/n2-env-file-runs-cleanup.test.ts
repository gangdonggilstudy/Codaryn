/**
 * PM decision N2 (CP-112, from the docs audit): docs/cli-contract.md promises that `--env-file` and
 * `--env-file-if-exists` (alone or with `=value`) are refused with the same advice in every command (T-15,
 * V-3), but `runs` and `cleanup` ended in unknown_option. They now refuse the two names as the other
 * commands do (tests/unit/cli/v3.test.ts): the parse failure is exactly ENV_FILE_REFUSED_MESSAGE with no
 * hint, the error JSON is invalid_arguments with that message, and the person's stderr is the one another
 * command gives for the same names. The parsers, the commands' functions, and the built CLI as a process
 * (its default config place in a folder of the test's own). Node 26 reads `--env-file` after the script name
 * itself and ends with exit 9 when the file is missing (docs/cli-contract.md), so the process case names an
 * empty file of the test's own, as tests/integration/v01-l1-regress.test.ts does. Nothing is sent.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, test } from "node:test";

import { ENV_FILE_REFUSED_MESSAGE } from "../../../src/cli/args.js";
import { parseCleanupArgs, runCleanup } from "../../../src/cli/cleanup.js";
import { createHumanOutput } from "../../../src/cli/human/index.js";
import { parseRunsArgs, runRuns } from "../../../src/cli/runs.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";

const MAIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "src", "cli", "main.js");
/** Both names, with the value apart or after `=` (v3.test.ts's forms). */
const FORMS: readonly (readonly string[])[] = [["--env-file", "x.env"], ["--env-file=x.env"], ["--env-file-if-exists", "x.env"], ["--env-file-if-exists=x.env"]];
/** The error JSON every other command gives for those names (v3.test.ts, U-55). */
const REFUSED = { schemaVersion: 1, kind: "error", code: "invalid_arguments", exitCode: 2, message: ENV_FILE_REFUSED_MESSAGE, category: "input", retryable: false };

const temporaryDirs: string[] = [];
after(async () => {
  for (const dir of temporaryDirs) await rm(dir, { recursive: true, force: true });
});

async function scratch(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "codaryn-n2-env-file-"));
  temporaryDirs.push(dir);
  return dir;
}

describe("N2: runs and cleanup refuse Node's env-file names as every other command does", () => {
  test("the parsers: every form, first or after other options, is the shared refusal with no hint", () => {
    for (const form of FORMS) {
      const outcomes = [
        parseRunsArgs(["runs", ...form]),
        parseRunsArgs(["runs", "--limit", "5", ...form, "--json"]),
        parseCleanupArgs(["cleanup", ...form]),
        parseCleanupArgs(["cleanup", "--reverted", ...form, "--json"]),
      ];
      for (const outcome of outcomes) assert.deepEqual(outcome, { ok: false, message: ENV_FILE_REFUSED_MESSAGE }, form.join(" "));
    }
    // A name that only begins the same way stays an ordinary unknown option, as in the other commands.
    for (const outcome of [parseRunsArgs(["runs", "--env-files", "x"]), parseCleanupArgs(["cleanup", "--env-files", "x"])]) {
      assert.ok(!outcome.ok && outcome.message !== ENV_FILE_REFUSED_MESSAGE && outcome.hint === "unknown_option", JSON.stringify(outcome));
    }
  });

  test("the commands: invalid_arguments with that message (exit 2), before the workspace is looked at", async () => {
    const cwd = await scratch();
    const human = createHumanOutput(createMessageCatalog("en"));
    for (const form of FORMS) {
      const runs = await runRuns({ argv: ["runs", ...form], cwd, env: {}, human });
      const cleanup = await runCleanup({ argv: ["cleanup", ...form], cwd, env: {}, clock: { now: () => Date.now() } });
      for (const outcome of [runs, cleanup]) {
        assert.ok("output" in outcome, JSON.stringify(outcome));
        assert.deepEqual([outcome.exitCode, outcome.output], [2, REFUSED], form.join(" "));
      }
    }
  });

  test("the built CLI: the same JSON line and the same stderr as report gives for those names", async () => {
    const base = await scratch();
    // The default config place (APPDATA, XDG_CONFIG_HOME) is a folder of the test's own; nothing is read there.
    const env: Record<string, string> = { CODARYN_LANG: "en", APPDATA: base, XDG_CONFIG_HOME: base };
    for (const name of ["PATH", "Path", "SystemRoot", "SYSTEMROOT", "TEMP", "TMP", "USERPROFILE", "HOME"]) {
      const value = process.env[name];
      if (value !== undefined) env[name] = value;
    }
    // An empty file: Node loads it (nothing) and goes on, and codaryn refuses the name.
    const envFile = path.join(base, "vars.env");
    await writeFile(envFile, "", "utf8");
    const cli = (args: readonly string[]) => spawnSync(process.execPath, [MAIN, ...args], { cwd: base, env, encoding: "utf8" });
    const reference = cli(["report", "--env-file", envFile]);
    assert.deepEqual([reference.status, JSON.parse(reference.stdout)], [2, REFUSED], reference.stderr);
    assert.ok(reference.stderr.length > 0, "the person is told on stderr");
    for (const command of ["runs", "cleanup"] as const) {
      const result = cli([command, "--env-file", envFile]);
      assert.deepEqual([result.status, JSON.parse(result.stdout)], [2, REFUSED], `${command}: ${result.stderr}`);
      assert.equal(result.stderr, reference.stderr, command);
    }
  });
});
