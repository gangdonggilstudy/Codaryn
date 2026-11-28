/** IR2-D1: deterministic changes between planning and applying, using only synthetic files. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { MaskedText, RawText, Workspace } from "../../../src/contracts/index.js";
import { createChangeRecorder, createJournal, revertRun } from "../../../src/store/index.js";
import { applyPlan, revertRunWith } from "../../../src/store/changes.js";
import { createWorkspace } from "../../../src/workspace/index.js";

const RUN = "20261129T010203Z-00000001";
const clock = { now: () => Date.UTC(2026, 10, 29, 1, 2, 3) };
const made = "synthetic content left by the run\n";

async function fixture(t: TestContext, original?: string) {
  const temporary = await realpath(tmpdir());
  const root = await realpath(await mkdtemp(join(temporary, "codaryn-ir2-recheck-")));
  const inside = relative(temporary, root);
  assert.ok(inside && !inside.startsWith("..") && !isAbsolute(inside));
  t.after(async () => {
    assert.equal(await realpath(root), root);
    assert.equal(relative(temporary, root), inside);
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });
  const workspaceRoot = join(root, "workspace");
  await mkdir(workspaceRoot);
  const workspace = await createWorkspace({ root: workspaceRoot });
  const recorder = createChangeRecorder({ workspaceRoot, runId: RUN });
  const journal = createJournal({ workspaceRoot, runId: RUN, clock });
  for (const name of ["victim.txt", "continue.txt"]) {
    const before = name === "victim.txt" && original !== undefined ? original : null;
    if (before !== null) await writeFile(join(workspaceRoot, name), before);
    const resolved = await workspace.resolve(name, "write"); assert.ok(resolved.ok);
    await recorder.saveOriginal(resolved.path, before as RawText | null);
    const written = await workspace.writeText({ path: resolved.path, expectedHash: before === null ? null : createHash("sha256").update(before).digest("hex"), text: made as RawText });
    assert.ok(written.ok);
    await journal.append({ type: "file_changed", callId: name, path: name as MaskedText, previousHash: written.previousHash, newHash: written.newHash, created: written.created });
  }
  await journal.close();
  await writeFile(join(workspaceRoot, "unrelated.txt"), "unrelated synthetic file\n");
  const victim = join(workspaceRoot, "victim.txt");
  const request = { workspaceRoot, runId: RUN };
  return { root, workspaceRoot, victim, request };
}

async function assertSkipped(f: Awaited<ReturnType<typeof fixture>>, outcome: Awaited<ReturnType<typeof revertRun>>, reason = "changed_since_run") {
  assert.deepEqual(outcome, { reverted: [{ path: "continue.txt", action: "deleted" }], skipped: [{ path: "victim.txt", reason }] });
  await assert.rejects(lstat(join(f.workspaceRoot, "continue.txt")), { code: "ENOENT" });
  assert.equal(await readFile(join(f.workspaceRoot, "unrelated.txt"), "utf8"), "unrelated synthetic file\n");
}

for (const replacement of ["content", "same-content object", "directory"] as const) {
  test(`IR2-D1: after planning, ${replacement} replacement survives and the other recorded file continues`, async t => {
    const f = await fixture(t);
    const before = await lstat(f.victim, { bigint: true });
    let interleaved = false;
    const outcome = await revertRunWith(f.request, async (change, plan, workspace) => {
      if (change.path === "victim.txt") {
        assert.ok("action" in plan && plan.action === "deleted");
        interleaved = true;
        if (replacement === "content") await writeFile(f.victim, "the user changed this file\n");
        else {
          await rename(f.victim, join(f.workspaceRoot, "held-original.txt"));
          if (replacement === "directory") {
            await mkdir(f.victim);
            await writeFile(join(f.victim, "keep.txt"), "directory entry must survive\n");
          } else {
            await writeFile(f.victim, made);
            const after = await lstat(f.victim, { bigint: true });
            assert.ok(after.dev !== before.dev || after.ino !== before.ino, "the old object remains held, preventing identity reuse");
          }
        }
      }
      return applyPlan(change, plan, workspace);
    });
    assert.ok(interleaved);
    await assertSkipped(f, outcome);
    if (replacement === "directory") assert.equal(await readFile(join(f.victim, "keep.txt"), "utf8"), "directory entry must survive\n");
    else assert.equal(await readFile(f.victim, "utf8"), replacement === "content" ? "the user changed this file\n" : made);
    if (replacement !== "content") assert.equal(await readFile(join(f.workspaceRoot, "held-original.txt"), "utf8"), made);
  });
}

test("IR2-D1: a link introduced after planning is kept and its outside target is untouched", async t => {
  const f = await fixture(t), outside = join(f.root, "outside.txt"), probe = join(f.workspaceRoot, "link-probe.txt");
  await writeFile(outside, made);
  try { await symlink(outside, probe, "file"); }
  catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes((error as NodeJS.ErrnoException).code ?? "")) { t.skip("this OS/user cannot create a file symlink without extra privileges"); return; }
    throw error;
  }
  await rm(probe);
  let interleaved = false;
  const outcome = await revertRunWith(f.request, async (change, plan, workspace) => {
    if (change.path === "victim.txt") {
      assert.ok("action" in plan && plan.action === "deleted");
      await rename(f.victim, join(f.workspaceRoot, "held-original.txt"));
      await symlink(outside, f.victim, "file"); interleaved = true;
    }
    return applyPlan(change, plan, workspace);
  });
  assert.ok(interleaved); await assertSkipped(f, outcome);
  assert.ok((await lstat(f.victim)).isSymbolicLink());
  assert.equal(await readFile(outside, "utf8"), made);
});

test("IR2-D1: disappearance after planning remains changed_since_run and other files continue", async t => {
  const f = await fixture(t);
  const outcome = await revertRunWith(f.request, async (change, plan, workspace) => {
    if (change.path === "victim.txt") await rm(f.victim);
    return applyPlan(change, plan, workspace);
  });
  await assertSkipped(f, outcome);
  await assert.rejects(lstat(f.victim), { code: "ENOENT" });
});

test("IR2-D1: a failure while re-resolving is io_error and does not delete the file", async t => {
  const f = await fixture(t);
  const outcome = await revertRunWith(f.request, (change, plan, workspace) => {
    if (change.path !== "victim.txt") return applyPlan(change, plan, workspace);
    assert.ok(workspace);
    const failed: Workspace = { ...workspace, resolve: async () => { throw Object.assign(new Error("synthetic query failure"), { code: "EACCES" }); } };
    return applyPlan(change, plan, failed);
  });
  await assertSkipped(f, outcome, "io_error"); assert.equal(await readFile(f.victim, "utf8"), made);
});

test("IR2-D1: re-resolved relative paths must still name the planned workspace entry", async t => {
  const f = await fixture(t);
  const outcome = await revertRunWith(f.request, (change, plan, workspace) => {
    if (change.path !== "victim.txt" || !("action" in plan)) return applyPlan(change, plan, workspace);
    assert.ok(workspace);
    return applyPlan(change, plan, { ...workspace, resolve: async () => ({ ok: true, path: { ...plan.target, relative: "unrelated.txt" } }) });
  });
  await assertSkipped(f, outcome); assert.equal(await readFile(f.victim, "utf8"), made);
});

test("IR2-D1: normal created files are deleted without exposing internal identities", async t => {
  const f = await fixture(t);
  assert.deepEqual(await revertRun(f.request), { reverted: [{ path: "victim.txt", action: "deleted" }, { path: "continue.txt", action: "deleted" }], skipped: [] });
  await assert.rejects(lstat(f.victim), { code: "ENOENT" });
});

test("IR2-D1: original BOM/CRLF text is restored through the existing workspace writer", async t => {
  const original = "\ufefforiginal\r\n", f = await fixture(t, original);
  assert.deepEqual(await revertRun(f.request), { reverted: [{ path: "victim.txt", action: "restored" }, { path: "continue.txt", action: "deleted" }], skipped: [] });
  assert.deepEqual(await readFile(f.victim), Buffer.from(original));
});

async function tree(root: string, prefix = ""): Promise<unknown[]> {
  const entries = await readdir(root, { withFileTypes: true });
  return Promise.all(entries.map(async entry => {
    const file = join(root, entry.name), name = prefix + entry.name;
    return entry.isDirectory() ? [name, await tree(file, name + "/")] : [name, (await readFile(file)).toString("hex")];
  }));
}

test("IR2-D1: dryRun plans normally without applying, writing, or deleting", async t => {
  const f = await fixture(t), before = await tree(f.root);
  const outcome = await revertRunWith({ ...f.request, dryRun: true }, async () => { assert.fail("dryRun must never apply a plan"); });
  assert.deepEqual(outcome, { reverted: [{ path: "victim.txt", action: "deleted" }, { path: "continue.txt", action: "deleted" }], skipped: [] });
  assert.deepEqual(await tree(f.root), before);
});

for (const before of ["missing", "changed"] as const) {
  test(`IR2-D1: a created file ${before} before planning keeps the previous skip reason`, async t => {
    const f = await fixture(t);
    if (before === "missing") await rm(f.victim); else await writeFile(f.victim, "changed before planning\n");
    await assertSkipped(f, await revertRun(f.request), before === "missing" ? "already_reverted" : "changed_since_run");
    if (before === "changed") assert.equal(await readFile(f.victim, "utf8"), "changed before planning\n");
  });
}
