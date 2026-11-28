/** IR9-D1: omitted read-command limits must not hide another supplied limit's error. */
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { describe, test } from "node:test";
import { CLI_ERROR_EXIT_CODES } from "../../../src/contracts/index.js";
import type { CodarynConfig, Limits } from "../../../src/contracts/index.js";
import { parseApplyArgs, parsePlanArgs, parseReviewArgs } from "../../../src/app/input/args.js";
import { buildQuickTask, READ_ONLY_LIMITS } from "../../../src/app/input/task.js";

// Pure input tests: no file IO, environment lookup, default config, model or verifier.
const CWD = fileURLToPath(new URL(".", import.meta.url));
const RUN_ID = "20261129T000000Z-01234567";
const FULL: Limits = {
  maxModelTurns: 8, maxToolCalls: 10, maxTotalTokens: 1000, maxDurationMs: 60000,
  maxRepairAttempts: 0, maxSameFailures: 2,
};

function build(limits: Partial<Limits> | undefined, readOnly = true, provider: "anthropic" | "openai" = "anthropic") {
  const config: CodarynConfig = { schemaVersion: 1, provider, ...(limits === undefined ? {} : { limits }) };
  return buildQuickTask({ workspace: "workspace", goal: "inspect saved records", cwd: CWD, config, readOnly });
}

function refused(limits: Partial<Limits>, field: keyof Limits, readOnly = true, provider: "anthropic" | "openai" = "anthropic"): void {
  const result = build(limits, readOnly, provider);
  assert.equal(result.ok, false, `${field}: supplied invalid limit must be rejected`);
  assert.ok(!result.ok);
  assert.equal(result.code, "invalid_config");
  assert.equal(CLI_ERROR_EXIT_CODES[result.code], 2);
  assert.ok(result.message.includes(`limits.${field}`), result.message);
}

describe("IR9-6: the lightweight plan/review forms validate supplied limits before filling omissions", () => {
  for (const command of ["plan", "review"] as const) {
    for (const prefix of [{}, { maxModelTurns: 1 }]) {
      test(`${command}: maxToolCalls 5001 is invalid_config/2 with preceding field ${"maxModelTurns" in prefix ? "present" : "omitted"}`, () => {
        const args = [command, "--workspace", "workspace", "--run", RUN_ID, "--json", ...(command === "review" ? ["--accept"] : [])];
        const parsed = command === "plan" ? parsePlanArgs(args) : parseReviewArgs(args);
        assert.ok(parsed.ok);
        assert.equal(parsed.args.form.readOnly, true, "exercise the readOnly mode selected by the actual command parser");
        refused({ ...prefix, maxToolCalls: 5001 }, "maxToolCalls", parsed.args.form.readOnly);
      });
    }
  }

  test("a valid partial limit preserves the existing read-only stand-ins for an incomplete budget", () => {
    const result = build({ maxToolCalls: 10 });
    assert.ok(result.ok);
    // Before IR9-D1, an incomplete budget returned the whole READ_ONLY_LIMITS object. These
    // stand-ins never run a model or verifier; checking the supplied values must not change them.
    assert.deepEqual(result.task.limits, READ_ONLY_LIMITS);
  });

  test("omitted limits, an empty object and no config preserve the existing read-only defaults", () => {
    for (const limits of [undefined, {}]) {
      const result = build(limits);
      assert.ok(result.ok);
      assert.deepEqual(result.task.limits, READ_ONLY_LIMITS);
    }
    const result = buildQuickTask({ workspace: "workspace", goal: "inspect", cwd: CWD, config: null, readOnly: true });
    assert.ok(result.ok);
    assert.deepEqual(result.task.limits, READ_ONLY_LIMITS);
  });

  test("a complete valid budget retains its supplied values and the existing repair defaults", () => {
    const result = build({ maxModelTurns: 8, maxToolCalls: 10, maxTotalTokens: 1000, maxDurationMs: 60000 });
    assert.ok(result.ok);
    assert.deepEqual(result.task.limits, FULL);
  });

  for (const [field, cap] of [
    ["maxModelTurns", 1000], ["maxToolCalls", 5000], ["maxTotalTokens", 50000000],
    ["maxDurationMs", 86400000], ["maxRepairAttempts", 20], ["maxSameFailures", 10],
  ] as const) {
    test(`${field}: upper boundary accepted, boundary plus one rejected even when other fields are absent`, () => {
      assert.equal(build({ [field]: cap }).ok, true);
      refused({ [field]: cap + 1 }, field);
    });
  }

  test("missing earlier fields do not hide invalid integer, sign, type or null values", () => {
    for (const value of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, "10", true, null]) {
      refused({ maxToolCalls: value as number }, "maxToolCalls");
    }
    for (const value of [-1, 0.5]) refused({ maxRepairAttempts: value }, "maxRepairAttempts");
    assert.equal(build({ maxRepairAttempts: 0 }).ok, true);
  });

  for (const provider of ["anthropic", "openai"] as const) {
    test(`${provider}: a supplied null token cap remains invalid even with preceding fields omitted`, () => {
      refused({ maxTotalTokens: null }, "maxTotalTokens", true, provider);
    });
  }
});

describe("IR9-6: normal run/apply limit resolution remains strict", () => {
  test("apply's parser does not select the lightweight limit path", () => {
    const parsed = parseApplyArgs(["apply", "--workspace", "workspace", "--run", RUN_ID, "--digest", "0123456789ab", "--json"]);
    assert.ok(parsed.ok);
    assert.notEqual(parsed.args.form.readOnly, true);
  });

  test("normal quick execution still requires every budget limit", () => {
    const result = build({ maxToolCalls: 10 }, false);
    assert.ok(!result.ok);
    assert.equal(result.code, "invalid_config");
    assert.ok(result.message.includes("limits.maxModelTurns is not set"));
  });

  test("normal quick execution preserves complete valid limits and rejects invalid ones", () => {
    const result = build(FULL, false);
    assert.ok(result.ok);
    assert.deepEqual(result.task.limits, FULL);
    refused({ ...FULL, maxToolCalls: 5001 }, "maxToolCalls", false);
    refused({ ...FULL, maxTotalTokens: null }, "maxTotalTokens", false);
  });
});
