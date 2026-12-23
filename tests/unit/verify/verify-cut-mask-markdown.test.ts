/**
 * verify-cut-mask (T-6, privacy.md 5 "masked, then cut"): the Markdown rules list headings (the rule's
 * text) and link targets (the document's text) cut at MAX_MARKDOWN_EVIDENCE_ITEM_CHARS code points.
 * With the run's mask each item is masked first and cut after, never inside a privacy token, so a
 * registered value at the cut leaves no raw head in `checked` or the evidence. Plain items keep their
 * bytes (the cuts of tests/unit/contracts/g-u116-markdown-rules.test.ts). Real workspace, synthetic values.
 */
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";

import type { FileRule, Workspace } from "../../../src/contracts/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { createVerifierRunner } from "../../../src/verify/index.js";
import type { CommandRunner } from "../../../src/verify/index.js";
import { createWorkspace } from "../../../src/workspace/index.js";

const SHORT = "fake-secret-VALUE-0042";
const LONG = ["fake", "long", "secret", "VALUE", "alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india", "juliet", "kilo"].join("-");
const TOKEN = /\[\[CODARYN_SECRET:[0-9a-f]{16}\]\]/;
const BROKEN_TOKEN = /\[\[(?!CODARYN_SECRET:[0-9a-f]{16}\]\])/;

async function withWorkspace(files: Record<string, string>, body: (workspace: Workspace) => Promise<void>): Promise<void> {
  const base = await mkdtemp(join(tmpdir(), "verify-cut-md-"));
  const root = join(base, "ws");
  await mkdir(root, { recursive: true });
  try {
    for (const [name, content] of Object.entries(files)) await writeFile(join(root, name), content, "utf8");
    await body(await createWorkspace({ root }));
  } finally {
    await rm(base, { recursive: true, force: true });
  }
}

const noCommands: CommandRunner = {
  async run() {
    throw new Error("no command in these tests");
  },
};

function gatewayMask(secrets: readonly string[]): (text: string) => string | null {
  const privacy = createPrivacyGateway({ secrets: [...secrets] });
  return (text) => {
    const masked = privacy.mask(text);
    return masked.ok ? masked.text : null;
  };
}

async function run(workspace: Workspace, rules: FileRule[], mask?: (text: string) => string | null) {
  const runner = createVerifierRunner({ workspace, commandRunner: noCommands, ...(mask === undefined ? {} : { mask }) });
  return runner.run({ id: "doc", kind: "file_rules", rules }, new AbortController().signal);
}

describe("verify-cut-mask: Markdown rule items are masked before they are cut", () => {
  test("a heading of the rule (configuration text) whose registered value crosses the cut", async () => {
    const heading = `${"h".repeat(70)}${SHORT}`;
    await withWorkspace({ "doc.md": "# Other\n" }, async (workspace) => {
      const result = await run(workspace, [{ type: "markdown_headings", path: "doc.md", headings: [{ text: heading }] }], gatewayMask([SHORT]));
      const shown = JSON.stringify([result.checked, result.evidence]);
      assert.equal(result.outcome, "fail");
      assert.equal(shown.includes(SHORT.slice(0, 8)), false, shown);
      for (const text of [...result.checked, result.evidence]) assert.equal(BROKEN_TOKEN.test(text), false, text);
      assert.ok((result.checked[0] ?? "").includes(`"${"h".repeat(70)}…"`), String(result.checked[0]));
    });
  });

  test("a link target of the document (file content) holding a long registered value", async () => {
    await withWorkspace({ "doc.md": `See [it](missing-${LONG}.md).\n` }, async (workspace) => {
      const result = await run(workspace, [{ type: "markdown_links", path: "doc.md" }], gatewayMask([LONG]));
      assert.equal(result.outcome, "fail");
      assert.equal(result.evidence.includes(LONG.slice(0, 16)), false, result.evidence);
      assert.match(result.evidence, TOKEN);
    });
  });

  test("an item the mask cannot mask is not shown", async () => {
    await withWorkspace({ "doc.md": `See [it](missing-${LONG}.md).\n` }, async (workspace) => {
      const result = await run(workspace, [{ type: "markdown_links", path: "doc.md" }], () => null);
      assert.equal(result.evidence.includes(LONG.slice(0, 8)), false, result.evidence);
    });
  });

  test("plain items keep their bytes, with or without the mask", async () => {
    const files = { "doc.md": `# Other\n\nSee [it](${"x".repeat(100)}.md) and [that](${"😀".repeat(90)}.md).\n` };
    await withWorkspace(files, async (workspace) => {
      const rules: FileRule[] = [
        { type: "markdown_headings", path: "doc.md", headings: [{ text: "가".repeat(100) }, { text: "x".repeat(80), level: 2 }] },
        { type: "markdown_links", path: "doc.md" },
      ];
      const plain = await run(workspace, rules);
      const masked = await run(workspace, rules, gatewayMask([SHORT]));
      assert.deepEqual([masked.checked, masked.evidence], [plain.checked, plain.evidence]);
      assert.ok((plain.checked[0] ?? "").includes(`"${"가".repeat(79)}…"`), String(plain.checked[0]));
    });
  });
});
