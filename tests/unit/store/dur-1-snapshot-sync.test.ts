/** DUR-D1: fs ordering/failures only; synthetic POSIX directory handles, no power-loss experiment. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { asRawText } from "../../../src/contracts/index.js";
import { changeRecorderWith } from "../../../src/store/changes.js";
import { replaceAtomically, sha256Hex } from "../../../src/store/common.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { createToolRunner } from "../../../src/tools/index.js";
import { createWorkspace } from "../../../src/workspace/index.js";

const real = { open: fs.open, rename: fs.rename, mkdir: fs.mkdir, rm: fs.rm };
const RUN = "20260101T040000Z-0000000d";
const ORIGINAL = "synthetic original\r\n";
type Step = "open" | "write" | "sync" | "close" | "rename" | "d-open" | "d-sync" | "d-close";
interface Fault { file: number; step: Step }
async function fixture(t: TestContext, fresh = false) {
  const root = await fs.realpath(await fs.mkdtemp(path.join(tmpdir(), "codaryn-dur-1-")));
  t.after(async () => { await real.rm(root, { recursive: true, force: true }); });
  const snapshots = path.join(root, ".codaryn/runs", RUN, "snapshots");
  if (!fresh) await real.mkdir(snapshots, { recursive: true });
  await fs.writeFile(path.join(root, "report.txt"), ORIGINAL);
  const workspace = await createWorkspace({ root });
  const resolved = await workspace.resolve("report.txt", "write"), next = await workspace.resolve("new.txt", "write");
  assert.ok(resolved.ok && next.ok);
  return { root, snapshots, workspace, original: resolved.path, next: next.path };
}
// The internal recorder's optional platform choice is supplied without widening the public contract.
const recorder = (root: string, platform: NodeJS.Platform) => changeRecorderWith({ ...{ workspaceRoot: root, runId: RUN }, ...{ platform } });

function observe(t: TestContext, root: string, fault?: Fault, unsupported?: { step: "d-open" | "d-sync"; code: string }) {
  const events: string[] = [], temporary = new Map<string, number>();
  let count = 0, published = 0;
  const injected = Object.assign(new Error("synthetic durability failure"), { code: "EIO" });
  const relative = (file: string) => path.relative(root, file).split(path.sep).join("/") || ".";
  const dirs = new Set([root, path.join(root, ".codaryn"), path.join(root, ".codaryn/runs"), path.join(root, ".codaryn/runs", RUN), path.join(root, ".codaryn/runs", RUN, "snapshots")]);
  const fail = (file: number, step: Step) => { if (fault?.file === file && fault.step === step) throw injected; };
  const dirStep = (step: "d-open" | "d-sync" | "d-close", file: string) => {
    events.push(`${step}:${relative(file)}`); fail(published, step);
    if (unsupported?.step === step) throw Object.assign(new Error("synthetic unsupported directory sync"), { code: unsupported.code });
  };
  fs.open = (async (...args: Parameters<typeof fs.open>) => {
    const file = String(args[0]);
    if (args[1] === "r" && dirs.has(file)) {
      dirStep("d-open", file);
      return { sync: async () => dirStep("d-sync", file), close: async () => dirStep("d-close", file) } as unknown as Awaited<ReturnType<typeof fs.open>>;
    }
    if (args[1] !== "wx" || !file.startsWith(root) || !file.endsWith(".tmp")) return real.open(...args);
    const id = ++count; temporary.set(file, id); events.push(`open:${id}`); fail(id, "open");
    const handle = await real.open(...args);
    const write = handle.writeFile.bind(handle), sync = handle.sync.bind(handle), close = handle.close.bind(handle);
    handle.writeFile = (async (...writeArgs: Parameters<typeof handle.writeFile>) => { events.push(`write:${id}`); await write(...writeArgs); fail(id, "write"); }) as typeof handle.writeFile;
    handle.sync = async () => { events.push(`sync:${id}`); await sync(); fail(id, "sync"); };
    handle.close = async () => { events.push(`close:${id}`); await close(); fail(id, "close"); };
    return handle;
  }) as typeof fs.open;
  fs.rename = (async (...args: Parameters<typeof fs.rename>) => {
    const id = temporary.get(String(args[0]));
    if (id !== undefined) { events.push(`rename:${path.basename(String(args[1]))}`); fail(id, "rename"); }
    await real.rename(...args); if (id !== undefined) published = id;
  }) as typeof fs.rename;
  fs.mkdir = (async (...args: Parameters<typeof fs.mkdir>) => {
    const value = await real.mkdir(...args); events.push(`mkdir:${relative(String(args[0]))}`); return value;
  }) as typeof fs.mkdir;
  syncBuiltinESMExports();
  t.after(() => { Object.assign(fs, real); syncBuiltinESMExports(); });
  return { events, injected };
}
async function noTemporaries(dir: string): Promise<void> {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    assert.equal(entry.name.endsWith(".tmp"), false, "owned temporary cleaned");
    if (entry.isDirectory()) await noTemporaries(path.join(dir, entry.name));
  }
}

for (const platform of ["win32", "linux"] as const) {
  test(`DUR1 exact original/index publish order (${platform})`, async (t) => {
    const f = await fixture(t), spy = observe(t, f.root);
    await recorder(f.root, platform).saveOriginal(f.original, asRawText(ORIGINAL));
    const directory = `.codaryn/runs/${RUN}/snapshots`;
    const expected = ["1.orig", "index.json"].flatMap((name, i) => [
      `open:${i + 1}`, `write:${i + 1}`, `sync:${i + 1}`, `close:${i + 1}`, `rename:${name}`,
      ...(platform === "win32" ? [] : [`d-open:${directory}`, `d-sync:${directory}`, `d-close:${directory}`]),
    ]);
    assert.deepEqual(spy.events.filter((event) => !event.startsWith("mkdir:")), expected);
  });
}

test("DUR1 new POSIX state directories sync their parent links before the snapshot", async (t) => {
  const f = await fixture(t, true), spy = observe(t, f.root);
  await recorder(f.root, "linux").saveOriginal(f.original, asRawText(ORIGINAL));
  const expected = [".codaryn", ".codaryn/runs", `.codaryn/runs/${RUN}`, `.codaryn/runs/${RUN}/snapshots`].flatMap((dir) => {
    const parent = path.posix.dirname(dir);
    return [`mkdir:${dir}`, `d-open:${parent}`, `d-sync:${parent}`, `d-close:${parent}`];
  });
  assert.deepEqual(spy.events.slice(0, expected.length), expected);
});

test("DUR1 new Windows state directories never request directory sync", async (t) => {
  const f = await fixture(t, true), spy = observe(t, f.root);
  await recorder(f.root, "win32").saveOriginal(f.original, asRawText(ORIGINAL));
  assert.equal(spy.events.some((event) => event.startsWith("d-")), false);
  assert.equal(spy.events.filter((event) => event.startsWith("sync:")).length, 2);
});

test("DUR1 parent-link sync failure blocks write_file before any workspace write", async (t) => {
  const f = await fixture(t, true); observe(t, f.root, { file: 0, step: "d-sync" });
  const tools = createToolRunner({ workspace: f.workspace, privacy: createPrivacyGateway({ secrets: [] }), changeRecorder: recorder(f.root, "linux") });
  const out = await tools.execute({ id: "w", name: "write_file", args: { path: "report.txt", expectedHash: sha256Hex(ORIGINAL), change: { kind: "replace_all", content: "NEW\n" } } }, new AbortController().signal);
  assert.equal(await fs.readFile(f.original.absolute, "utf8"), ORIGINAL);
  assert.ok(!out.ok && out.code === "io_error"); await noTemporaries(f.root);
});

for (const file of [1, 2]) for (const step of ["open", "write", "sync", "close", "rename", "d-open", "d-sync", "d-close"] as const) {
  for (const route of ["recorder", "write_file"] as const) {
    test(`DUR1 ${route}: file ${file} ${step} rejects before workspace mutation`, async (t) => {
      const f = await fixture(t), spy = observe(t, f.root, { file, step });
      const changes = recorder(f.root, "linux");
      if (route === "recorder") await assert.rejects(changes.saveOriginal(f.original, asRawText(ORIGINAL)), (error: unknown) => error === spy.injected);
      else {
        const tools = createToolRunner({ workspace: f.workspace, privacy: createPrivacyGateway({ secrets: [] }), changeRecorder: changes });
        const out = await tools.execute({ id: "w", name: "write_file", args: { path: "report.txt", expectedHash: sha256Hex(ORIGINAL), change: { kind: "replace_all", content: "NEW\n" } } }, new AbortController().signal);
        assert.equal(await fs.readFile(f.original.absolute, "utf8"), ORIGINAL);
        assert.deepEqual(out, { ok: false, code: "io_error", message: asRawText("keeping the original for revert failed; nothing was written") });
      }
      assert.equal(await fs.readFile(f.original.absolute, "utf8"), ORIGINAL);
      await noTemporaries(f.root);
    });
  }
}

for (const step of ["d-open", "d-sync"] as const) for (const code of ["EISDIR", "EPERM", "EINVAL"]) {
  test(`DUR1 unsupported directory ${step} ${code} does not fail the write`, async (t) => {
    const f = await fixture(t), spy = observe(t, f.root, undefined, { step, code });
    await recorder(f.root, "linux").saveOriginal(f.original, asRawText(ORIGINAL));
    assert.ok(spy.events.some((event) => event.startsWith("d-open:")), "directory sync boundary reached");
    assert.equal(await fs.readFile(path.join(f.snapshots, "1.orig"), "utf8"), ORIGINAL);
  });
}

test("DUR1 first original stays; a new file has only a synchronized index entry", async (t) => {
  const f = await fixture(t), spy = observe(t, f.root), changes = recorder(f.root, "win32");
  await changes.saveOriginal(f.original, asRawText(ORIGINAL)); const before = spy.events.length;
  await changes.saveOriginal(f.original, asRawText("not the first original")); assert.equal(spy.events.length, before);
  await changes.saveOriginal(f.next, null);
  assert.equal(await fs.readFile(path.join(f.snapshots, "1.orig"), "utf8"), ORIGINAL);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.snapshots, "index.json"), "utf8")), { schemaVersion: 1, entries: [{ path: "report.txt", existed: true, file: "1.orig" }, { path: "new.txt", existed: false }] });
  assert.equal(spy.events.filter((event) => event.startsWith("sync:")).length, 3);
});

test("DUR1 shown forms remain unsynchronized", async (t) => {
  const f = await fixture(t), spy = observe(t, f.root), changes = recorder(f.root, "win32");
  await changes.saveOriginal(f.original, asRawText(ORIGINAL), sha256Hex("shown"));
  assert.ok(changes.saveNext);
  await changes.saveNext(f.original, sha256Hex("next"), sha256Hex("parts"));
  assert.deepEqual(spy.events.filter((event) => event.startsWith("sync:")), ["sync:1", "sync:2"]);
  assert.equal(spy.events.filter((event) => event.startsWith("rename:shown-")).length, 2);
});

test("DUR1 replaceAtomically default does not sync any record", async (t) => {
  const f = await fixture(t), spy = observe(t, f.root);
  await replaceAtomically(path.join(f.root, "record.json"), "{}\n");
  assert.equal(spy.events.some((event) => event.startsWith("sync:") || event.startsWith("d-")), false);
});
