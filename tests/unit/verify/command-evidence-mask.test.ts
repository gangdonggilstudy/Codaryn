/**
 * command-evidence-mask (cut-before-mask-sweep D2, L1): what a command verifier and a file rule show
 * holds no raw piece of a registered value.
 * - D2: when both streams reached the runner's capture limit, the first one's raw cut end used to lie
 *   inside the evidence, and masking long values pulled it into the part the engine keeps
 *   (src/engine/feedback.ts prepareEvidence), so a value's raw head reached verifier_result, the repair
 *   request and result.json. The runner now leaves that stream out when masking shrinks a stream.
 * - L1: the command's `checked` label and a rule text were masked only as JSON literals, where a value
 *   split by LF or TAB reads `\n` or `\t` and the gate's split-value rule no longer finds it. The raw
 *   texts are masked first now, then made into literals.
 * Made-up values, temporary folders, a scripted model and node child processes; nothing is sent.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { MAX_COMMAND_OUTPUT_BYTES, PRIVACY_TOKEN_PATTERN_SOURCE } from "../../../src/contracts/index.js";
import type { EngineResult, RunCommandPayload, VerifierConfig, Workspace } from "../../../src/contracts/index.js";
import { assembleRun } from "../../../src/cli/assemble.js";
import { runCli } from "../../../src/cli/run.js";
import { locateInWorkspace, relateRealPaths } from "../../../src/cli/security/index.js";
import { prepareEvidence } from "../../../src/engine/feedback.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { COMMAND_CAPTURE_SLACK_BYTES } from "../../../src/tools/command-runner.js";
import { createVerifierRunner, verifierMaskOf } from "../../../src/verify/index.js";
import type { CommandRunner, VerifierTextMask } from "../../../src/verify/index.js";
import { createWorkspace } from "../../../src/workspace/index.js";

/** A made-up single-line value of 1,700 units: words, so no part of it repeats. */
const LONG = `made-up-stream-value-${Array.from({ length: 400 }, (_, i) => `w${String(i).padStart(4, "0")}`).join("-")}`.slice(0, 1700);
const HEAD = LONG.slice(0, 48);
/** A made-up value that is not key-like, and the same value split by LF and by TAB. */
const SPLIT = ["made", "up", "note", "value", "0042"].join("-");
const BY_LF = SPLIT.replace("note-", "note-\n");
const BY_TAB = SPLIT.replace("note-", "note-\t");
const PIECE = "made-up-note-";
const TOKEN = new RegExp(PRIVACY_TOKEN_PATTERN_SOURCE);
const CAPTURE = MAX_COMMAND_OUTPUT_BYTES + COMMAND_CAPTURE_SLACK_BYTES;
const COMMAND: VerifierConfig = { id: "emit", kind: "command", executable: "node", args: ["emit.cjs"] };

const temporaryDirs: string[] = [];
after(async () => {
  for (const dir of temporaryDirs) await rm(dir, { recursive: true, force: true });
});

async function folder(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "codaryn-command-evidence-"));
  temporaryDirs.push(dir);
  return dir;
}

async function workspace(): Promise<Workspace> {
  const root = await folder();
  await writeFile(path.join(root, "present.txt"), "nothing like it\n", "utf8");
  return createWorkspace({ root });
}

/** The first `bytes` bytes of an ASCII text, as the runner's capture keeps them. */
const captured = (text: string): string => text.slice(0, CAPTURE);

const runnerOf = (payload: RunCommandPayload): CommandRunner => ({ run: async () => payload });

/** The runner's result for one config, then what the engine records (src/engine/run-verify.ts): masked, then prepared. */
async function recorded(config: VerifierConfig, payload: RunCommandPayload, secrets: readonly string[], mask?: VerifierTextMask) {
  const privacy = createPrivacyGateway({ secrets });
  const runner = createVerifierRunner({ workspace: await workspace(), commandRunner: runnerOf(payload), mask: mask ?? verifierMaskOf(privacy) });
  const raw = await runner.run(config, new AbortController().signal);
  const masked = privacy.mask(raw.evidence);
  assert.ok(masked.ok);
  const checked = raw.checked.map((text) => {
    const one = privacy.mask(text);
    assert.ok(one.ok);
    return one.text;
  });
  return { raw, evidence: prepareEvidence(masked.text, raw.evidenceTruncated === true).text, checked };
}

const quiet: RunCommandPayload = { exitCode: 0, stdout: "", stderr: "", timedOut: false, truncated: false };

describe("D2: a command's evidence when both streams reached the capture limit", () => {
  test("both streams cut: no raw head of a long registered value in the recorded evidence", async () => {
    const payload = { exitCode: 1, stdout: captured(LONG.repeat(41)), stderr: captured("x".repeat(70_000)), timedOut: false, truncated: true };
    const { evidence } = await recorded(COMMAND, payload, [LONG]);
    assert.equal(evidence.includes(HEAD), false, evidence.slice(0, 200));
    assert.ok(evidence.startsWith("exit code 1, expected 0"), evidence.slice(0, 80));
    // evidence-lows (Low-4 b): the first stream's place says why, and the last stream is still shown.
    assert.ok(evidence.includes("\nstdout:\n[... this stream reached the capture limit too and is not shown ...]\nstderr:\nxxxx"), evidence.slice(0, 200));
  });

  test("both streams cut, only the last one shortened by masking: the first stream's raw end does not show", async () => {
    // evidence-lows (Low-4 a): the first stream holds no whole value but ends inside one (its capture cut
    // it); the last one's long values mask to a token, so the kept tail would reach the first one's end.
    const first = captured(`${"y".repeat(CAPTURE - 100)}${LONG.slice(0, 100)}`);
    const last = captured(`${LONG.repeat(38)}${"z".repeat(CAPTURE)}`);
    const payload = { exitCode: 1, stdout: first, stderr: last, timedOut: false, truncated: true };
    const { evidence } = await recorded(COMMAND, payload, [LONG]);
    assert.equal(evidence.includes(HEAD), false, evidence.slice(-300));
  });

  test("only stdout cut (it goes last, the engine drops its slack): no raw head either", async () => {
    const payload = { exitCode: 1, stdout: captured(LONG.repeat(41)), stderr: "short note", timedOut: false, truncated: true };
    const { evidence } = await recorded(COMMAND, payload, [LONG]);
    assert.equal(evidence.includes(HEAD), false);
  });

  test("no registered value: both streams cut give the same evidence with and without the run's mask", async () => {
    const payload = { exitCode: 1, stdout: captured("a".repeat(70_000)), stderr: captured("b".repeat(70_000)), timedOut: false, truncated: true };
    const masked = await recorded(COMMAND, payload, []);
    const runner = createVerifierRunner({ workspace: await workspace(), commandRunner: runnerOf(payload) });
    const bare = await runner.run(COMMAND, new AbortController().signal);
    assert.equal(masked.raw.evidence, bare.evidence);
    assert.ok(bare.evidence.includes("\nstdout:\naaaa") && bare.evidence.includes("\nstderr:\nbbbb"));
  });
});

describe("L1: texts masked before they are made into JSON literals", () => {
  for (const [name, split] of [["LF", BY_LF], ["TAB", BY_TAB]] as const) {
    test(`a command argument holding the value split by ${name} is a token in checked`, async () => {
      const config: VerifierConfig = { id: "esc", kind: "command", executable: "node", args: ["-e", "0", split] };
      const { checked } = await recorded(config, quiet, [SPLIT]);
      assert.equal(checked.length, 1);
      assert.equal(checked[0]?.includes(PIECE), false, String(checked[0]));
      assert.match(checked[0] ?? "", TOKEN);
    });

    test(`a contains text holding the value split by ${name} is a token in checked`, async () => {
      const config: VerifierConfig = { id: "text", kind: "file_rules", rules: [{ type: "contains", path: "present.txt", text: split }] };
      const { checked } = await recorded(config, quiet, [SPLIT]);
      assert.equal(checked[0]?.includes(PIECE), false, String(checked[0]));
      assert.match(checked[0] ?? "", TOKEN);
    });
  }

  test("a registered value holding written backslash escapes, unescaped in a long rule text, is a token", async () => {
    // evidence-lows (Low-2): a value stored with `\n` as two characters (a PEM on one line). The rule text
    // holds it with real line breaks, so only its JSON literal holds the value: that literal is masked
    // before the 77-unit cut, else the engine sees only the value's head.
    const pem = ["made-up-pem-head", "line-two-of-the-value", "line-three-tail-0042"].join("\\n");
    const text = `${"y".repeat(40)}${pem.split("\\n").join("\n")} and more after it`;
    const config: VerifierConfig = { id: "pem", kind: "file_rules", rules: [{ type: "contains", path: "present.txt", text }] };
    const { checked } = await recorded(config, quiet, [pem]);
    assert.equal(checked[0]?.includes("made-up-pem-head"), false, String(checked[0]));
    assert.match(checked[0] ?? "", TOKEN);
  });

  test("a command whose arguments cannot be masked is not shown", async () => {
    const config: VerifierConfig = { id: "esc", kind: "command", executable: "node", args: ["-e", "0", SPLIT] };
    const runner = createVerifierRunner({ workspace: await workspace(), commandRunner: runnerOf(quiet), mask: () => null });
    const raw = await runner.run(config, new AbortController().signal);
    assert.equal(raw.checked.join("").includes(SPLIT), false, raw.checked.join(""));
  });

  test("no registered value: checked is the same bytes with and without the run's mask", async () => {
    const odd = ["-e", "0", 'quote " and back\\slash', "line\nbreak\ttab", "é中😀"];
    const configs: VerifierConfig[] = [
      { id: "esc", kind: "command", executable: "node", args: odd },
      { id: "text", kind: "file_rules", rules: odd.map((text) => ({ type: "contains" as const, path: "present.txt", text: text.repeat(30) })) },
    ];
    for (const config of configs) {
      const ws = await workspace();
      const masked = await createVerifierRunner({ workspace: ws, commandRunner: runnerOf(quiet), mask: verifierMaskOf(createPrivacyGateway({ secrets: [] })) }).run(config, new AbortController().signal);
      const bare = await createVerifierRunner({ workspace: ws, commandRunner: runnerOf(quiet) }).run(config, new AbortController().signal);
      assert.deepEqual(masked.checked, bare.checked);
    }
  });
});

describe("D2 in a real run: a verifier command whose two streams reach the limit", () => {
  let now = Date.now() - 600_000;
  const clock = { now: () => (now += 1000) };
  let seed = 61;
  const randomBytes = (size: number): Uint8Array => new Uint8Array(size).fill(seed++ % 250);
  const emit = [
    'const fs = require("fs");',
    'const v = fs.readFileSync("big.txt", "utf8");',
    "process.stdout.write(v.repeat(41));",
    'process.stderr.write(process.argv[2] === "both" ? "x".repeat(70000) : "short note");',
    "process.exitCode = 1;",
  ].join("\n");

  for (const mode of ["both", "one"] as const) {
    test(`${mode === "both" ? "both streams" : "only stdout"} cut: no raw head in the journal, the repair request or result.json`, async () => {
      const base = await folder();
      await mkdir(path.join(base, "ws"));
      await writeFile(path.join(base, "ws", "big.txt"), LONG, "utf8");
      await writeFile(path.join(base, "ws", "emit.cjs"), emit, "utf8");
      await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps: [{ text: "done" }, { text: "done again" }] }), "utf8");
      await writeFile(path.join(base, "task.json"), JSON.stringify({
        schemaVersion: 1, id: "cem-run", workflow: "general", goal: "check", workspaceRoot: "./ws",
        model: { provider: "scripted", scriptPath: "./script.json" },
        policy: { commands: [], network: "deny", destructive: "deny", restorePathTokens: false },
        privacy: { secretEnv: ["CEM_LONG"] },
        limits: { maxModelTurns: 3, maxToolCalls: 3, maxTotalTokens: null, maxDurationMs: 60_000, maxRepairAttempts: 1, maxSameFailures: 3 },
        verifiers: [{ ...COMMAND, args: ["emit.cjs", mode] }],
      }), "utf8");
      const out = await runCli({
        argv: ["run", "--task", "task.json", "--quiet"], env: { CEM_LONG: LONG }, cwd: base,
        readFile: (file: string) => readFile(file, "utf8"),
        isDirectory: async (dir: string) => (await stat(dir).catch(() => null))?.isDirectory() ?? false,
        loadEnvFile: () => {},
        locateInWorkspace: (file: string, root: string) => locateInWorkspace(file, root),
        relatePaths: (target: string, root: string) => relateRealPaths(target, root),
        clock, randomBytes,
        cancelSignal: () => ({ signal: new AbortController().signal, dispose: () => {} }),
        assemble: assembleRun,
      });
      const result = out.output as EngineResult;
      assert.deepEqual([result.status, result.reason], ["failed", "verifier_failed"], JSON.stringify(result).slice(0, 400));
      const runDir = path.join(base, "ws", ".codaryn", "runs", result.runId);
      const journal = await readFile(path.join(runDir, "journal.jsonl"), "utf8");
      const requests = journal.split(/\r?\n/).filter((line) => line.includes('"type":"model_request"'));
      assert.equal(requests.length, 2);
      assert.ok(journal.includes('"type":"verifier_result"'));
      assert.equal(journal.includes(HEAD), false, "no raw head in the journal (verifier_result, model_request)");
      assert.equal((await readFile(path.join(runDir, "result.json"), "utf8")).includes(HEAD), false, "no raw head in result.json");
    });
  }
});
