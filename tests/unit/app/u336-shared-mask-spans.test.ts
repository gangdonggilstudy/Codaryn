/**
 * shared-mask-spans: the registered values, the current key values and the key shapes are found on the
 * text as written, their places united, and each run of places that overlap or touch shown as one mark.
 * Masking in steps (registered values first, then keys) let a step's token or `[key]` break the next
 * step's match, so the rest of a value showed (reviews: models-mask-order L1, display-mask-fix Low-1,
 * Low-3, Low-4; overlapping registered values).
 * Made-up values put together from parts; temporary folders and a scripted model.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { createCodarynApp, listRunEventsIn, readWorkspaceTextIn } from "../../../src/app/index.js";
import type { AppCallOutcome, RunEventsPage } from "../../../src/app/index.js";
import { maskEach, modelsJsonText } from "../../../src/app/settings-commands.js";
import { screenText } from "../../../src/app/workspace-dir.js";
import type { ModelsOutput } from "../../../src/contracts/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { FAKE_SECRET, appEnvironment, setupRun, taskRequest } from "./support.js";

const LF = String.fromCharCode(10);
const TOKEN = /\[\[CODARYN_SECRET:[0-9a-f]{16}\]\]/;
/** A registered made-up value of 16 characters. */
const V16 = ["made", "up", "value", "42"].join("-");
/** A current key (not registered) of 19 characters: that value and a tail. */
const K19 = `${V16}Zq9`;

const dirs: string[] = [];
after(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

function ok<T>(outcome: AppCallOutcome<T>): T {
  assert.equal(outcome.ok, true, JSON.stringify(outcome).slice(0, 2000));
  return (outcome as { output: T }).output;
}

async function viewed(text: string, secrets: readonly string[], keys: readonly string[]): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "codaryn-shared-spans-"));
  dirs.push(root);
  const work = path.join(root, "work");
  await mkdir(work);
  await writeFile(path.join(work, "f.txt"), text, "utf8");
  const source = { workspaceRoot: work, privacy: createPrivacyGateway({ secrets: [...secrets] }), keys: [...keys], protectedPaths: undefined, settingsFiles: [] };
  return (ok(await readWorkspaceTextIn(source, "f.txt")) as unknown as { text: string }).text;
}

describe("models: a key shape that holds a registered value is one mark", () => {
  // models-mask-order L1: scrubbed first, the shape no longer matched across `[secret]`.
  const shaped = ["sk", "-ant-", "AbCd1234", V16, "Zq9tail"].join("");
  const output = { schemaVersion: 1, kind: "models", models: [{ number: 1, id: "m-1", displayName: `see ${shaped} here` }] } as unknown as ModelsOutput;

  test("maskEach shows `[key]` and nothing of the shape around the value", () => {
    const shown = JSON.stringify(maskEach(output, [V16], []));
    assert.ok(shown.includes("see [key] here"), shown);
    assert.equal(/\[secret\]|Zq9tail|AbCd1234/.test(shown), false, shown);
  });

  test("the JSON line too", () => {
    const line = modelsJsonText(output, [V16], []);
    assert.ok(line.includes("see [key] here"), line);
    assert.equal(/\[secret\]|Zq9tail/.test(line), false, line);
  });

  test("two registered values that overlap are one `[secret]`, nothing of either shows", () => {
    const left = ["Wx7", "Pq2", "made", "up"].join("-");
    const both = { schemaVersion: 1, kind: "models", models: [{ number: 1, id: "m-1", displayName: `a ${left.slice(0, 8)}${V16} b` }] } as unknown as ModelsOutput;
    const overlapping = `${left.slice(0, 8)}made-up`;
    const shown = JSON.stringify(maskEach(both, [V16, overlapping], []));
    assert.ok(shown.includes("a [secret] b"), shown);
  });
});

describe("file view: a current key holding a registered value split inside it", () => {
  for (const [name, split] of [["LF", LF], ["TAB", "\t"], ["zero-width space", "​"]] as const) {
    test(`split by ${name}: the whole key is \`[key]\`, its tail does not show`, async () => {
      const text = `see ${V16.slice(0, 4)}${split}${V16.slice(4)}Zq9 here${LF}`;
      const shown = await viewed(text, [V16], [K19]);
      assert.equal(shown, `see [key] here${LF}`);
    });
  }

  test("a current key that only overlaps a registered value is hidden with it as one mark", async () => {
    const key = ["Zq9Wx", V16.slice(0, 13)].join("-");
    const shown = await viewed(`see Zq9Wx-${V16} here${LF}`, [V16], [key]);
    assert.equal(shown, `see [key] here${LF}`);
  });
});

describe("display-mask-fix Low-4: no stray brackets, and no punctuation-blind match for a key that is not key-like", () => {
  const wordy = ["your", "api", V16, "here"].join("-");
  test("a non-key-like current key holding a registered value is one `[key]`", () => {
    const privacy = createPrivacyGateway({ secrets: [V16] });
    const shown = screenText(`k ${wordy} end`, privacy, [wordy]);
    assert.equal(shown, "k [key] end");
  });

  test("the same words with other punctuation stay words: only the registered value is a token", () => {
    const privacy = createPrivacyGateway({ secrets: [V16] });
    const shown = screenText(`k your.api.${V16}.here end`, privacy, [wordy]) ?? "";
    assert.match(shown, new RegExp(`^k your\\.api\\.${TOKEN.source}\\.here end$`), shown);
  });
});

describe("display-mask-fix Low-3: the records tab", () => {
  test("a current key holding a registered value shows as `[key]`, not around the run's token", async () => {
    const key = ["gw-local-", FAKE_SECRET, "-x"].join("");
    const steps = [{ toolCalls: [{ name: "write_file", args: { path: "out.md", expectedHash: null, change: { kind: "replace_all", content: `k ${key} end` } } }] }, { text: "done" }];
    const base = await setupRun({}, {}, steps);
    const app = createCodarynApp(await appEnvironment(base));
    const started = await app.startRun(taskRequest(base));
    assert.ok(started.ok, JSON.stringify(started));
    await started.handle.done;
    const source = { workspaceRoot: path.join(base, "work"), privacy: createPrivacyGateway({ secrets: [FAKE_SECRET] }), keys: [key] };
    const page = ok(await listRunEventsIn(source, started.handle.runId, 0, 1000, null)) as RunEventsPage;
    const all = JSON.stringify(page.records);
    assert.ok(all.includes("out.md"), "the write is in the records");
    assert.equal(/gw-local-\[\[CODARYN_SECRET/.test(all), false, all.slice(0, 600));
    assert.ok(all.includes("k [key] end"), all.slice(0, 600));
  });
});

describe("unchanged where no key and no registered value meet", () => {
  test("a registered value and a key apart keep their own marks", async () => {
    const other = ["Mn3b", "Vc8x", "Lk5j", "Hg2f"].join("");
    const shown = await viewed(`v ${V16} and k ${other} end${LF}`, [V16], [other]);
    assert.match(shown, new RegExp(`^v ${TOKEN.source} and k \\[key\\] end\\n$`));
  });

  test("a current key registered itself stays one token (display-mask-order's choice)", async () => {
    const shown = await viewed(`k ${K19} end${LF}`, [K19, V16], [K19]);
    assert.match(shown, new RegExp(`^k ${TOKEN.source} end\\n$`));
  });
});
