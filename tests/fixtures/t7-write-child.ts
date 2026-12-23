/**
 * T7 child (tests/integration/s03-t7-kill-during-write.test.ts): replaces or creates one file through the
 * product's workspace writeText (a temporary file beside the target, fsync, then rename or a hard link), so the
 * test can end this process while it writes. Prints "writing" right before the write and "done <ok>" after it,
 * then exits. Usage: node t7-write-child.js <workspace root> <relative path> <fill character> <length>.
 * Made-up content only.
 */

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { asRawText } from "../../src/contracts/index.js";
import { createWorkspace } from "../../src/workspace/index.js";

const [root, relative, fill, length] = process.argv.slice(2);
if (root === undefined || relative === undefined || fill === undefined || length === undefined) {
  process.stderr.write("usage: t7-write-child <root> <relative path> <fill> <length>\n");
  process.exit(2);
}

const workspace = await createWorkspace({ root });
const resolved = await workspace.resolve(relative, "write");
if (!resolved.ok) {
  process.stderr.write(`cannot resolve ${relative}: ${resolved.code}\n`);
  process.exit(3);
}
let expectedHash: string | null = null;
try {
  expectedHash = createHash("sha256").update(await readFile(path.join(root, relative))).digest("hex");
} catch {
  expectedHash = null;
}
const text = asRawText(fill.repeat(Number(length)));
process.stdout.write("writing\n");
const outcome = await workspace.writeText({ path: resolved.path, expectedHash, text });
process.stdout.write(`done ${String(outcome.ok)}\n`);
