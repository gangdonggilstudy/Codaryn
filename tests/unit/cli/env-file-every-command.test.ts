/**
 * T-15, V-3, PM decision N2 (review n2-review-codex3-01 L1): every command refuses Node's own
 * `--env-file` and `--env-file-if-exists` (alone or with `=value`) with the one shared message and no
 * hint, wherever the name stands, and a name that only begins the same way is not that refusal. One
 * table holds every command word of the help (HELP_COMMANDS) with its parser, so a command added to
 * HELP_COMMANDS without the refusal, or a parser that loses it, fails here by name (the table is not
 * checked against the command switch in main.ts; review env-file-shared-review-codex3-01 L1). The forms are v3.test.ts's and
 * n2-env-file-runs-cleanup.test.ts's. Parsers only: nothing is read and nothing is sent.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  ENV_FILE_REFUSED_MESSAGE,
  parseApplyArgs,
  parseArgs,
  parseDoctorArgs,
  parseInitArgs,
  parseModelsArgs,
  parsePlanArgs,
  parseReportArgs,
  parseReviewArgs,
  parseRevertArgs,
} from "../../../src/cli/args.js";
import { parseChangesArgs } from "../../../src/cli/changes.js";
import { parseCleanupArgs } from "../../../src/cli/cleanup.js";
import { parseRunsArgs } from "../../../src/cli/runs.js";
import { HELP_COMMANDS } from "../../../src/contracts/index.js";

type Outcome = { readonly ok: boolean; readonly message?: string; readonly hint?: string };
type Parser = (argv: readonly string[]) => Outcome;

/** Each command word with its parser and options it takes, put before and after the refused name. */
const COMMANDS: { readonly [name: string]: { readonly parse: Parser; readonly before: readonly string[]; readonly after: readonly string[] } } = {
  run: { parse: parseArgs, before: ["--task", "t.json"], after: ["--json"] },
  revert: { parse: parseRevertArgs, before: ["--workspace", "w"], after: ["--run", "r1"] },
  report: { parse: parseReportArgs, before: ["--workspace", "w"], after: ["--run", "r1"] },
  doctor: { parse: parseDoctorArgs, before: ["--workspace", "w"], after: ["--json"] },
  models: { parse: parseModelsArgs, before: ["--json"], after: [] },
  init: { parse: parseInitArgs, before: [], after: ["--json"] },
  runs: { parse: parseRunsArgs, before: ["--limit", "5"], after: ["--json"] },
  plan: { parse: parsePlanArgs, before: ["--task", "t.json"], after: ["--json"] },
  apply: { parse: parseApplyArgs, before: ["--task", "t.json"], after: ["--run", "r1"] },
  review: { parse: parseReviewArgs, before: ["--task", "t.json"], after: ["--run", "r1"] },
  changes: { parse: parseChangesArgs, before: ["--workspace", "w"], after: ["--run", "r1"] },
  cleanup: { parse: parseCleanupArgs, before: ["--reverted"], after: ["--json"] },
};

/** Both names, with the value apart or after `=`. */
const FORMS: readonly (readonly string[])[] = [
  ["--env-file", "x.env"],
  ["--env-file=x.env"],
  ["--env-file-if-exists", "x.env"],
  ["--env-file-if-exists=x.env"],
];

describe("every command refuses Node's env-file names with the shared message", () => {
  test("the table holds every command word of the help", () => {
    assert.deepEqual(Object.keys(COMMANDS).sort(), [...HELP_COMMANDS].sort());
  });

  test("every form, first, among other options or last, is the shared refusal with no hint", () => {
    const missed: string[] = [];
    for (const [name, { parse, before, after }] of Object.entries(COMMANDS)) {
      for (const form of FORMS) {
        const places = [[name, ...form], [name, ...before, ...form, ...after], [name, ...before, ...after, ...form]];
        for (const argv of places) {
          const outcome = parse(argv);
          if (JSON.stringify(outcome) !== JSON.stringify({ ok: false, message: ENV_FILE_REFUSED_MESSAGE })) missed.push(argv.join(" "));
        }
      }
    }
    // One list, so a parser that lost the refusal is named with every place it missed.
    assert.deepEqual(missed, []);
  });

  test("a name that only begins the same way is not that refusal", () => {
    const refused: string[] = [];
    for (const [name, { parse }] of Object.entries(COMMANDS)) {
      for (const similar of [["--env-files", "x"], ["--env-file-x=y"], ["--env-fileish"]]) {
        const outcome = parse([name, ...similar]);
        if (outcome.ok || outcome.message === ENV_FILE_REFUSED_MESSAGE) refused.push([name, ...similar].join(" "));
      }
    }
    assert.deepEqual(refused, []);
  });
});
