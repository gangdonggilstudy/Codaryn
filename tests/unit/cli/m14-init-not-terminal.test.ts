/**
 * manual-check-pins (docs/manual-checks.md M-1.4, the "코드 기준" row): `codaryn init` whose stdin is not a
 * terminal (a pipe) asks nothing, says so in one line (init.not_terminal), writes the defaults and exits 0.
 * The real CLI under the network guard; a sandbox config path; no key.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { MessageId } from "../../../src/contracts/index.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";
import { cliEnv } from "../../support/cli.js";
import { runGuarded } from "../../support/fake-anthropic.js";
import { createSandbox } from "../../fixtures/builders.js";

const en = createMessageCatalog("en");
const text = (id: string): string => (en.format as (id: MessageId) => string)(id as MessageId);

test("M-1.4: init without a terminal asks nothing, says so and writes the defaults (exit 0)", async (t) => {
  const sb = createSandbox(t);
  const config = path.join(sb.base, "config.json");
  const run = await runGuarded(sb, ["init", "--config", config], cliEnv(), 60_000, "pipe");
  const shown = run.stdout + run.stderr;
  assert.equal(run.exitCode, 0, shown);
  assert.ok(shown.includes(text("init.not_terminal")), shown);
  for (const question of ["init.confirm_create", "init.language_pick"]) assert.equal(shown.includes(text(question)), false, `asks nothing: ${question}\n${shown}`);
  assert.equal(existsSync(config), true, "the defaults are written");
  assert.equal((JSON.parse(readFileSync(config, "utf8")) as { schemaVersion?: unknown }).schemaVersion, 1);
});
