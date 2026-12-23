/**
 * verify-cut-mask (finding 2 of verifier-id-mask-codex1-01): a verifier does not cut raw text (T-6,
 * src/contracts/verify.ts "The engine cuts after masking, never the verifier on raw text"; privacy.md 5
 * "masked, then cut"). A `contains`/`not_contains` rule's text is described as a JSON literal cut at
 * 77 UTF-16 units; it used to be cut raw, so a long registered value split at the cut left its head
 * unmasked in `checked` and the evidence (and, with a repair, in the model's request). The runner now
 * takes the run's mask (`VerifierRunnerOptions.mask`): the literal is masked first and cut after,
 * never inside a privacy token or a surrogate pair. Plain text keeps its bytes.
 */

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { after, describe, test } from "node:test";

import { asRawText } from "../../../src/contracts/index.js";
import type { ReadTextOutcome, ResolvedPath, ResolvePathOutcome, VerifierConfig, Workspace } from "../../../src/contracts/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { createVerifierRunner } from "../../../src/verify/index.js";
import type { CommandRunner } from "../../../src/verify/index.js";

/** Synthetic, clearly not a key: 90 characters, so its JSON literal is cut inside it. */
const LONG = ["fake", "long", "secret", "VALUE", "alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india", "juliet", "kilo"].join("-");
const SHORT = "fake-secret-VALUE-0042";
const TOKEN = /\[\[CODARYN_SECRET:[0-9a-f]{16}\]\]/;
const roots: string[] = [];
after(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

/** Contract stand-in for the workspace (as tests/unit/verify/verify.test.ts): reads real files under `root`. */
function workspaceDouble(root: string): Workspace {
  return {
    root,
    async resolve(path: string): Promise<ResolvePathOutcome> {
      const absolute = resolve(root, path);
      const rel = relative(root, absolute);
      if (rel.startsWith("..") || isAbsolute(rel)) return { ok: false, code: "outside_root" };
      return { ok: true, path: { absolute, relative: rel.split(sep).join("/") } as unknown as ResolvedPath };
    },
    async readText(path: ResolvedPath): Promise<ReadTextOutcome> {
      try {
        const bytes = await readFile(path.absolute);
        return { ok: true, snapshot: { path, hash: createHash("sha256").update(bytes).digest("hex"), text: asRawText(bytes.toString("utf8")) } };
      } catch {
        return { ok: false, code: "not_found" };
      }
    },
    async list() {
      return { ok: false, code: "io_error" };
    },
    async writeText() {
      return { ok: false, code: "io_error" };
    },
  } as unknown as Workspace;
}

const neverRun: CommandRunner = {
  async run() {
    throw new Error("the command runner must not be used here");
  },
};

/** The run's mask as the assembly gives it: the gateway's text, or null when it cannot mask. */
function gatewayMask(secrets: readonly string[]): (text: string) => string | null {
  const privacy = createPrivacyGateway({ secrets: [...secrets] });
  return (text) => {
    const masked = privacy.mask(text);
    return masked.ok ? masked.text : null;
  };
}

/** Runs one `contains` rule on a file that lacks the text; the options object is not a literal on purpose. */
async function containsResult(text: string, mask?: (text: string) => string | null) {
  const root = await mkdtemp(join(tmpdir(), "codaryn-verify-cut-"));
  roots.push(root);
  await writeFile(join(root, "present.txt"), "nothing like it\n", "utf8");
  const options = { workspace: workspaceDouble(root), commandRunner: neverRun, ...(mask === undefined ? {} : { mask }) };
  const runner = createVerifierRunner(options);
  const config: VerifierConfig = { id: "plain-check", kind: "file_rules", rules: [{ type: "contains", path: "present.txt", text }] };
  return runner.run(config, new AbortController().signal);
}

/** The old description of a rule text: the JSON literal, cut raw at 77 units past 80. */
const oldDescription = (text: string): string => {
  const literal = JSON.stringify(text);
  return literal.length <= 80 ? literal : `${literal.slice(0, 77)}..."`;
};

describe("verify-cut-mask: a rule text is masked before it is cut", () => {
  test("a long registered value leaves no raw head in checked or the evidence", async () => {
    const result = await containsResult(LONG, gatewayMask([LONG]));
    const shown = JSON.stringify([result.checked, result.evidence]);
    assert.equal(shown.includes(LONG.slice(0, 16)), false, shown);
    assert.match(result.checked[0] ?? "", TOKEN);
    assert.match(result.evidence, TOKEN);
  });

  test("a token that would cross the cut is kept whole: the cut moves before it", async () => {
    const text = `${"a".repeat(60)}${SHORT}`;
    const result = await containsResult(text, gatewayMask([SHORT]));
    const label = result.checked[0] ?? "";
    assert.equal(label.includes(SHORT), false, label);
    assert.equal(/\[\[(?!CODARYN_SECRET:[0-9a-f]{16}\]\])/.test(label), false, `a cut token in ${label}`);
    assert.ok(label.endsWith(`"${"a".repeat(60)}..."`), label);
  });

  test("a surrogate pair at the cut is not split", async () => {
    const text = `${"c".repeat(75)}\u{1F600}${"d".repeat(20)}`;
    const result = await containsResult(text, gatewayMask([SHORT]));
    const label = result.checked[0] ?? "";
    assert.equal(label.isWellFormed(), true, JSON.stringify(label));
    assert.ok(label.endsWith(`"${"c".repeat(75)}..."`), label);
  });

  test("a text the mask cannot mask is not shown at all", async () => {
    const result = await containsResult(LONG, () => null);
    const shown = JSON.stringify([result.checked, result.evidence]);
    assert.equal(shown.includes(LONG.slice(0, 8)), false, shown);
  });

  test("plain text keeps its bytes, with or without the mask", async () => {
    for (const text of ["inside", "b".repeat(100), `quote " and \\ and ${"e".repeat(90)}`]) {
      const expected = `"present.txt" contains the literal text ${oldDescription(text)}`;
      assert.equal((await containsResult(text, gatewayMask([SHORT]))).checked[0], expected);
      assert.equal((await containsResult(text)).checked[0], expected);
    }
  });
});
