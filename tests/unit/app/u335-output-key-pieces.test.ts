/**
 * output-key-pieces (engine-key-cut-design D6, option (나)): the output's current-key pass also hides
 * what an earlier cut or key-shape step left of a current key (privacy.md 5 and 13: outputs hide a
 * current key of 16+ characters that is not registered; result.json stays as recorded).
 * - A current key that is not registered (another provider's key of 16-19 characters, or a key set
 *   after the run) reaches the engine's cuts whole: the final message's 2,000 code points, the
 *   evidence's head and tail (cutMiddle), a verifier's JSON literal (`..."`), a Markdown item (`…`).
 *   The output then found only the whole key, so the piece next to the cut stayed.
 * - The engine's key-shape step turns such a key into `[key]` plus whatever follows the shape (`.Zq9`).
 * The pass now hides the form a key-shape step leaves of each current key, and a key's first or last
 * MIN 3 characters next to a cut marker; at a text's end only where the text is marked cut
 * (`{ text, truncated: true }`), since ordinary text may end like a key begins.
 * Made-up values put together from parts; temporary folders, a scripted model, node children.
 */

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { hideKeys, hideKeysInStrings } from "../../../src/app/input/text-safety.js";
import { assembleRun } from "../../../src/cli/assemble.js";
import { createHumanOutput } from "../../../src/cli/human/index.js";
import { runReport } from "../../../src/cli/report.js";
import { runCli } from "../../../src/cli/run.js";
import { locateInWorkspace, relateRealPaths } from "../../../src/cli/security/index.js";
import { markdownEvidenceList } from "../../../src/contracts/index.js";
import type { EngineResult, MaskedText, VerifierConfig } from "../../../src/contracts/index.js";
import { prepareEvidence } from "../../../src/engine/feedback.js";
import { finalMessageOf } from "../../../src/engine/final-message.js";
import { createMessageCatalog } from "../../../src/i18n/index.js";
import { listRuns } from "../../../src/store/index.js";
import { createVerifierRunner } from "../../../src/verify/index.js";
import { createWorkspace } from "../../../src/workspace/index.js";

/** Another provider's made-up key of 18 characters: hidden in outputs (16+), not registered (under 20). */
const K18 = ["Zq7m", "K2pX", "9wRt", "4Bv8", "Nc"].join("");
/** A made-up 19-character value whose first 15 characters have a key shape; the shape step leaves `.Zq9`. */
const K19 = ["sk", "-ant-", "AbCd1234", ".Zq9"].join("");
const identity = (text: string) => ({ ok: true as const, text: text as MaskedText });

/** The longest piece of `key` (3 characters or more) still in `out`, or "". */
function piece(out: string, key: string): string {
  for (let length = key.length; length >= 3; length -= 1) {
    for (let at = 0; at + length <= key.length; at += 1) {
      if (out.includes(key.slice(at, at + length))) return key.slice(at, at + length);
    }
  }
  return "";
}

const words = (points: number): string => "word ".repeat(Math.ceil(points / 5)).slice(0, points);
/** The final message the engine makes of a reply holding K18 from code point `at` (cut at 2,000). */
const cutMessage = (at: number) => finalMessageOf(`${words(at)}${K18} end` as MaskedText, identity);

/** Evidence (header and output as the command verifier writes it) whose kept head or tail cuts K18. */
function evidenceAcross(side: "head" | "tail"): { readonly raw: string; readonly kept: string } {
  const range = side === "head" ? [3_900, 4_300] : [15_500, 16_500];
  for (let at = range[0] as number; at < (range[1] as number); at += 1) {
    const raw = `exit code 1, expected 0\nstdout:\n${"x".repeat(at)}${K18}${"x".repeat(20_000 - at - K18.length)}`;
    const kept = prepareEvidence(raw, false).text;
    const found = piece(kept, K18);
    if (found.length >= 4 && found.length < K18.length && (side === "head" ? K18.startsWith(found) : K18.endsWith(found))) return { raw, kept };
  }
  throw new Error(`no place found where the ${side} cuts the key`);
}

const temporaryDirs: string[] = [];
after(async () => {
  for (const dir of temporaryDirs) await rm(dir, { recursive: true, force: true });
});
async function folder(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "codaryn-output-key-pieces-"));
  temporaryDirs.push(dir);
  return dir;
}

describe("hideKeys: pieces of a current key next to a cut marker", () => {
  test("the evidence's head ends inside the key (before the omission note)", () => {
    const { kept } = evidenceAcross("head");
    assert.notEqual(piece(kept, K18), "");
    assert.equal(piece(hideKeys(kept, [K18]), K18), "");
  });

  test("the evidence's tail starts inside the key (after the omission note)", () => {
    const { kept } = evidenceAcross("tail");
    assert.notEqual(piece(kept, K18), "");
    assert.equal(piece(hideKeys(kept, [K18]), K18), "");
  });

  test("a Markdown item cut inside the key (before `…`)", () => {
    const listed = markdownEvidenceList([{ text: `${"y".repeat(70)}${K18}` }]);
    assert.ok(listed.includes("…"));
    assert.equal(piece(hideKeys(listed, [K18]), K18), "");
  });

  test("a verifier's rule text cut inside the key (before `...\"`)", async () => {
    const root = await folder();
    await writeFile(path.join(root, "present.txt"), "nothing like it\n", "utf8");
    const config: VerifierConfig = { id: "text", kind: "file_rules", rules: [{ type: "contains", path: "present.txt", text: `${"y".repeat(66)}${K18}` }] };
    const runner = createVerifierRunner({ workspace: await createWorkspace({ root }), commandRunner: { run: async () => ({ exitCode: 0, stdout: "", stderr: "", timedOut: false, truncated: false }) } });
    const checked = (await runner.run(config, new AbortController().signal)).checked.join("\n");
    assert.ok(checked.includes('..."') && piece(checked, K18) !== "", checked);
    assert.equal(piece(hideKeys(checked, [K18]), K18), "");
  });

  test("a piece shorter than 3 characters stays (the threshold)", () => {
    const text = `see ${K18.slice(0, 2)}… and more`;
    assert.equal(hideKeys(text, [K18]), text);
  });

  test("a short piece of one kind of character stays: ordinary text ends in such words and numbers", () => {
    const wordy = ["the", "Rm2W", "k7Pz", "4Ty", "123"].join("");
    for (const text of ["cut after the…", "items: the…", `${"x".repeat(20)}\n[... 9 bytes omitted ...]\n123 rows`]) assert.equal(hideKeys(text, [wordy]), text);
    // the same key's pieces that mix kinds are still hidden
    assert.equal(hideKeys(`cut after ${wordy.slice(0, 5)}…`, [wordy]), "cut after [key]…");
  });

  test("a key format's public head names no key: `sk-ant-…` stays, a piece past the head goes", () => {
    const anthropic = ["sk", "-ant-", "api03-", "Wd7Kp2Lx9Qm4", "Rt6Vn1Bz8Hc3", "Fy5Js0Gu7Te2", "Ni4Ow9Ma6Xk1", "AA"].join("");
    const plain = ["sk", "-", "Tg5W", "c8Nr", "2Mx7", "Ke4P"].join("");
    for (const text of ["keys look like `sk-ant-…`", "or `sk-ant-api03-…`", "short `sk-…` text", 'the literal "sk-ant-..."']) {
      assert.equal(hideKeys(text, [anthropic, plain]), text);
    }
    // key-pieces-tail (review L-1): a piece the key shapes do not catch (`sk-proj-` needs 20 more), so
    // only the piece rule hides it; the Anthropic piece of 16 was a key shape already.
    const proj = ["sk", "-proj-", "Ab3Cd4Ef5Gh6Ij7Kl8Mn9Op0Qr"].join("");
    assert.equal(hideKeys(`cut at ${proj.slice(0, 11)}…`, []), `cut at ${proj.slice(0, 11)}…`, "no key shape");
    assert.equal(hideKeys(`cut at ${proj.slice(0, 11)}…`, [proj]), "cut at [key]…");
    assert.equal(hideKeys(`cut at ${plain.slice(0, 6)}…`, [plain]), "cut at [key]…");
  });
});

describe("hideKeys: what the key-shape step left of a current key", () => {
  test("the final message's `[key].Zq9` becomes `[key]`", () => {
    const made = finalMessageOf(`see ${K19} here` as MaskedText, identity);
    assert.ok(made !== null && made.text.includes("[key].Zq9"), String(made?.text));
    assert.equal(hideKeys(made.text, [K19]), "see [key] here");
  });
});

describe("hideKeysInStrings: the end of a text marked cut", () => {
  for (const at of [1990, 1995, 1997]) {
    test(`a final message cut ${2000 - at} characters into the key`, () => {
      const made = cutMessage(at);
      assert.ok(made !== null && made.truncated && piece(made.text, K18) !== "");
      const shown = hideKeysInStrings({ result: { finalMessage: { text: made.text, truncated: true } } }, [K18]);
      assert.equal(piece(shown.result.finalMessage.text, K18), "");
    });
  }

  test("the same end without the cut mark stays: ordinary text may end like a key begins", () => {
    const made = cutMessage(1990);
    assert.ok(made !== null);
    const shown = hideKeysInStrings({ finalMessage: { text: made.text, truncated: false } }, [K18]);
    assert.equal(shown.finalMessage.text, made.text);
  });
});

describe("unchanged without a current key or a piece", () => {
  test("no key set, or a key set that leaves no piece: the same bytes", () => {
    const texts = [cutMessage(1990)?.text ?? "", evidenceAcross("head").kept, "plain text…", 'a "literal..."', "ends with Zq"];
    for (const text of texts) assert.equal(hideKeys(text, []), hideKeys(text, null));
    const other = ["Mn3b", "Vc8x", "Lk5j", "Hg2f"].join("");
    for (const text of texts) assert.equal(hideKeys(text, [other]), hideKeys(text, []));
  });
});

describe("outputs: a CLI human line, report and a JSON text field", () => {
  let now = Date.now() - 600_000;
  const clock = { now: () => (now += 1000) };
  let seed = 71;
  const randomBytes = (size: number): Uint8Array => new Uint8Array(size).fill(seed++ % 250);
  const catalog = createMessageCatalog("en");

  async function run(steps: unknown[], verifiers: unknown[], env: Record<string, string>, files: Record<string, string> = {}) {
    const base = await folder();
    await mkdir(path.join(base, "ws"));
    await writeFile(path.join(base, "ws", "present.txt"), "here\n", "utf8");
    for (const [name, content] of Object.entries(files)) await writeFile(path.join(base, "ws", name), content, "utf8");
    await writeFile(path.join(base, "script.json"), JSON.stringify({ schemaVersion: 1, steps }), "utf8");
    await writeFile(path.join(base, "task.json"), JSON.stringify({
      schemaVersion: 1, id: "okp-run", workflow: "general", goal: "check", workspaceRoot: "./ws",
      model: { provider: "scripted", scriptPath: "./script.json" },
      policy: { commands: [], network: "deny", destructive: "deny", restorePathTokens: false },
      privacy: { secretEnv: [] },
      limits: { maxModelTurns: 3, maxToolCalls: 3, maxTotalTokens: null, maxDurationMs: 60_000, maxRepairAttempts: 0, maxSameFailures: 3 },
      verifiers,
    }), "utf8");
    const lines: string[] = [];
    const out = await runCli({
      argv: ["run", "--task", "task.json"], env, cwd: base,
      readFile: (file: string) => readFile(file, "utf8"),
      isDirectory: async (dir: string) => (await stat(dir).catch(() => null))?.isDirectory() ?? false,
      loadEnvFile: () => {},
      locateInWorkspace: (file: string, root: string) => locateInWorkspace(file, root),
      relatePaths: (target: string, root: string) => relateRealPaths(target, root),
      clock, randomBytes,
      cancelSignal: () => ({ signal: new AbortController().signal, dispose: () => {} }),
      assemble: assembleRun,
      writeProgress: (line: string) => lines.push(line),
      human: () => ({ output: createHumanOutput(catalog), messages: catalog }),
    });
    return { base, result: out.output as EngineResult, printed: lines.join("") };
  }

  test("CLI end summary: a key whose shape the engine hid shows as `[key]` with no tail", async () => {
    const present: VerifierConfig = { id: "here", kind: "file_rules", rules: [{ type: "exists", path: "present.txt" }] };
    const { printed } = await run([{ text: `see ${K19} here` }], [present], { OPENAI_API_KEY: K19 });
    assert.ok(printed.includes("see [key]"), printed.slice(-400));
    assert.equal(printed.includes(".Zq9"), false, printed.slice(-400));
  });

  test("report and report --json for a key set after the run: no piece next to a cut", async () => {
    const { raw } = evidenceAcross("head");
    const output = raw.slice(raw.indexOf("stdout:\n") + "stdout:\n".length);
    const emit = `process.stdout.write(require("fs").readFileSync("out.txt", "utf8")); process.exitCode = 1;`;
    const command: VerifierConfig = { id: "emit", kind: "command", executable: "node", args: ["emit.cjs"] };
    const { base, result } = await run([{ text: `${words(1990)}${K18} end` }], [command], {}, { "emit.cjs": emit, "out.txt": output });
    assert.equal(result.finalMessage?.truncated, true);
    const workspace = path.join(base, "ws");
    const later = { OPENAI_API_KEY: K18 };
    const markdown = await runReport({ argv: ["report", "--workspace", workspace, "--run", result.runId], cwd: base, env: later, listRuns });
    assert.ok("text" in markdown && markdown.text.includes("bytes omitted"), JSON.stringify(markdown).slice(0, 300));
    assert.equal(piece(markdown.text, K18), "", "report: the evidence's head end");
    const json = await runReport({ argv: ["report", "--workspace", workspace, "--run", result.runId, "--json"], cwd: base, env: later, listRuns });
    assert.ok("text" in json);
    const parsed = JSON.parse(json.text) as { result: { finalMessage: { text: string; truncated: boolean }; verifiers: { evidence: string }[] } };
    assert.equal(parsed.result.finalMessage.truncated, true);
    assert.equal(piece(parsed.result.finalMessage.text, K18), "", "report --json: the final message's end");
    assert.equal(piece(parsed.result.verifiers.map((v) => v.evidence).join("\n"), K18), "", "report --json: the evidence");
  });
});
