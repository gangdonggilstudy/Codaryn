/** IR19-D2b: the real file layer owns cleanup after write, sync and close failures. Synthetic fs errors only. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { asRawText } from "../../../src/contracts/index.js";
import { nodeFileLayer } from "../../../src/workspace/file-layer.js";
import { createWorkspace } from "../../../src/workspace/index.js";

const real = { open: fs.open, unlink: fs.unlink, rm: fs.rm };
const ORIGINAL = "synthetic original\n";
const NEXT = "synthetic replacement\n";
const OTHER = "SOMEONE ELSE\n";
type Stage = "write" | "sync" | "close" | "collision";

async function fixture(t: TestContext, route: "layer" | "workspace") {
  const root = await fs.realpath(await fs.mkdtemp(join(tmpdir(), "codaryn-ir19-2-close-")));
  t.after(async () => { await real.rm(root, { recursive: true, force: true }); });
  const target = join(root, "data.txt");
  await fs.writeFile(target, ORIGINAL);
  const workspace = await createWorkspace({ root });
  const path = await workspace.resolve("data.txt", "write");
  assert.ok(path.ok);
  const run = () => route === "layer"
    ? nodeFileLayer.writeNewFile(join(root, ".owned.codaryn-tmp"), Buffer.from(NEXT))
    : workspace.writeText({ path: path.path, expectedHash: createHash("sha256").update(ORIGINAL).digest("hex"), text: asRawText(NEXT) });
  return { root, target, run };
}

function inject(t: TestContext, stage: Stage, cleanupFails = false) {
  const failure = Object.assign(new Error(`synthetic ${stage} failure`), { code: "EIO" });
  const events: string[] = [];
  let temporary: string | undefined;
  let openError: unknown;
  let unlinks = 0;
  fs.open = (async (...args: Parameters<typeof fs.open>) => {
    if (args[1] !== "wx" || typeof args[0] !== "string" || !args[0].endsWith(".codaryn-tmp")) return real.open(...args);
    temporary = args[0];
    if (stage === "collision") await fs.writeFile(temporary, OTHER, { flag: "wx" });
    let handle;
    try { handle = await real.open(...args); }
    catch (error) { openError = error; throw error; }
    const write = handle.writeFile.bind(handle);
    const sync = handle.sync.bind(handle);
    const close = handle.close.bind(handle);
    let closeFailed = false;
    handle.writeFile = (async (...writeArgs: Parameters<typeof handle.writeFile>) => {
      events.push("write"); await write(...writeArgs); if (stage === "write") throw failure;
    }) as typeof handle.writeFile;
    handle.sync = async () => { events.push("sync"); await sync(); if (stage === "sync") throw failure; };
    handle.close = async () => {
      events.push("close"); await close(); // Release the actual Windows handle before injecting the close error.
      if (stage === "close" && !closeFailed) { closeFailed = true; throw failure; }
    };
    return handle;
  }) as typeof fs.open;
  fs.unlink = (async (...args: Parameters<typeof fs.unlink>) => {
    if (args[0] === temporary) {
      unlinks++;
      if (cleanupFails) throw Object.assign(new Error("synthetic cleanup failure"), { code: "EACCES" });
    }
    return real.unlink(...args);
  }) as typeof fs.unlink;
  t.after(() => { fs.open = real.open; fs.unlink = real.unlink; });
  return { failure, events, openError: () => openError, unlinks: () => unlinks, temporary: () => { assert.ok(temporary); return temporary; } };
}

for (const route of ["layer", "workspace"] as const) {
  for (const stage of ["write", "sync", "close", "collision"] as const) {
    test(`IR19-2b ${route}: ${stage} preserves the original and respects temporary ownership`, async (t) => {
      const f = await fixture(t, route);
      const injected = inject(t, stage);
      if (route === "layer") {
        await assert.rejects(f.run, (error: unknown) => error === (stage === "collision" ? injected.openError() : injected.failure));
      } else assert.deepEqual(await f.run(), { ok: false, code: "io_error" });
      assert.equal(await fs.readFile(f.target, "utf8"), ORIGINAL);
      const temporary = injected.temporary();
      if (stage === "collision") {
        assert.equal((injected.openError() as NodeJS.ErrnoException).code, "EEXIST");
        assert.equal(await fs.readFile(temporary, "utf8"), OTHER);
        assert.equal(injected.unlinks(), 0);
        assert.deepEqual(injected.events, []);
      } else {
        assert.equal(injected.events[0], "write");
        if (stage === "close") assert.deepEqual(injected.events.slice(0, 3), ["write", "sync", "close"]);
        assert.equal(await fs.lstat(temporary).then(() => true, () => false), false, "owned temporary must be absent after failure");
        assert.equal(injected.unlinks(), 1);
      }
      assert.deepEqual((await fs.readdir(f.root)).sort(), stage === "collision" ? [temporary.slice(f.root.length + 1), "data.txt"].sort() : ["data.txt"]);
    });
  }
}

for (const stage of ["write", "sync", "close"] as const) {
  test(`IR19-2b layer: cleanup failure preserves the original ${stage} error object`, async (t) => {
    const f = await fixture(t, "layer");
    const injected = inject(t, stage, true);
    await assert.rejects(f.run, (error: unknown) => error === injected.failure);
    assert.equal(injected.unlinks(), 1, "owned cleanup was attempted");
    assert.equal(await fs.readFile(injected.temporary(), "utf8"), NEXT, "best-effort cleanup can leave the owned file");
    assert.equal(await fs.readFile(f.target, "utf8"), ORIGINAL);
  });
}
