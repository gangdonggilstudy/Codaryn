import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createSandbox } from "../../fixtures/builders.js";

const source = fileURLToPath(new URL("../../../../scripts/", import.meta.url));
const entry = "dist/src/cli/main.js";
const diagnostic = "check-readiness: stdout_write_failed: the output could not be written to standard output\n";
type Trace = [operation: "lstat" | "open" | "read" | "close", file: string, requestedBytes?: number];
type Fault = { file: string; operation: "lstat" | "open"; code: "EACCES" | "EPERM" };
type OutputFault = { behavior: "throw" | "event" | "both"; code: "EPIPE" | "EIO" };
type Options = { output?: OutputFault; fault?: Fault; linkedFile?: string; script?: string; preserveMain?: boolean; scope?: string };
type Output = { exitCode: number; checks: { status: string; reason: string }[] };

function fixture(t: TestContext) {
  const { workspace, base } = createSandbox(t);
  const scripts = join(workspace, "scripts");
  mkdirSync(scripts);
  const main = join(scripts, "check-readiness.mjs");
  copyFileSync(join(source, "check-readiness.mjs"), main);
  cpSync(join(source, "readiness"), join(scripts, "readiness"), { recursive: true });
  const ts = "node_modules/typescript";
  const platformName = `@typescript/typescript-${process.platform}-${process.arch}`;
  const native = `node_modules/${platformName}`;
  const devDependencies = { "@types/node": "26.6.6", typescript: "7.0.2" };
  const manifest = {
    name: "synthetic", version: "1.0.0", devDependencies, bin: { codaryn: entry },
    engines: { node: `>=${process.versions.node.split(".")[0]}.0.0` },
  };
  const packages = {
    "node_modules/@types/node": { version: "26.6.6", dependencies: { "undici-types": "~8.9.0" } },
    "node_modules/undici-types": { version: "8.9.0" },
    [ts]: { version: "7.0.2", bin: { tsc: "bin/tsc" }, imports: { "#getExePath": "./lib/getExePath.js" }, optionalDependencies: { [platformName]: "7.0.2" } },
    [native]: { version: "7.0.2", optional: true, os: [process.platform], cpu: [process.arch] },
  };
  const lock = { name: manifest.name, version: manifest.version, lockfileVersion: 3, packages: { "": manifest, ...packages } };
  const toolFiles = [`${ts}/bin/tsc`, `${ts}/lib/tsc.js`, `${ts}/lib/getExePath.js`, `${native}/lib/tsc${process.platform === "win32" ? ".exe" : ""}`];

  function write(file: string, bytes: string | Buffer) {
    const path = join(workspace, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
  function installBuildFixture() {
    write("package-lock.json", JSON.stringify(lock));
    for (const [path, data] of Object.entries(packages)) {
      write(`${path}/package.json`, JSON.stringify({ ...data, name: path.slice("node_modules/".length) }));
    }
    for (const path of toolFiles) write(path, "throw new Error('SYNTHETIC_PRIVATE');");
  }
  write("package.json", JSON.stringify(manifest));
  write(entry, "throw new Error('SYNTHETIC_PRIVATE');");

  function run(purpose: "build" | "run" | null, options: Options = {}) {
    const tracePath = join(base, "trace.json");
    const preload = join(base, "preload.mjs");
    writeFileSync(preload, `
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { isAbsolute, relative, sep } from "node:path";
const config = ${JSON.stringify({ workspace, tracePath, ...options })};
const trace = [];
const descriptors = new Map();
const original = { lstat: fs.lstatSync, open: fs.openSync, read: fs.readSync, close: fs.closeSync };
function observed(path) {
  if (typeof path !== "string") return null;
  const name = relative(config.scope ?? config.workspace, path).split(sep).join("/");
  if (isAbsolute(name) || name === ".." || name.startsWith("../") || name.startsWith("scripts/")) return null;
  return name;
}
function record(operation, file) {
  if (file === null) return;
  trace.push([operation, file]);
  if (config.fault?.file === file && config.fault.operation === operation) {
    throw Object.assign(new Error("SYNTHETIC_PRIVATE " + config.workspace), { code: config.fault.code });
  }
}
fs.lstatSync = (path, ...args) => {
  const file = observed(path);
  record("lstat", file);
  const info = original.lstat(path, ...args);
  if (config.linkedFile === file) Object.defineProperty(info, "isSymbolicLink", { value: () => true });
  return info;
};
fs.openSync = (path, ...args) => {
  const file = observed(path);
  record("open", file);
  const fd = original.open(path, ...args);
  if (file !== null) descriptors.set(fd, file);
  return fd;
};
fs.readSync = (fd, buffer, offset, length, ...args) => {
  if (descriptors.has(fd)) trace.push(["read", descriptors.get(fd), length]);
  return original.read(fd, buffer, offset, length, ...args);
};
fs.closeSync = (fd) => {
  if (descriptors.has(fd)) trace.push(["close", descriptors.get(fd)]);
  descriptors.delete(fd);
  return original.close(fd);
};
syncBuiltinESMExports();
process.on("exit", () => fs.writeFileSync(config.tracePath, JSON.stringify(trace)));
if (config.output) {
  process.stdout.write = () => {
    const error = Object.assign(new Error("SYNTHETIC_PRIVATE " + config.workspace), { code: config.output.code });
    if (config.output.behavior !== "throw") queueMicrotask(() => process.stdout.emit("error", error));
    if (config.output.behavior !== "event") throw error;
    return false;
  };
}
`);
    const command = ["--import", pathToFileURL(preload).href];
    if (options.preserveMain) command.push("--preserve-symlinks-main");
    command.push(options.script ?? main, "--json");
    if (purpose !== null) command.push("--purpose", purpose);
    const result = spawnSync(process.execPath, command, { cwd: base, env: {}, encoding: "utf8", windowsHide: true, timeout: 15_000 });
    assert.ifError(result.error);
    const { status: code, stdout, stderr } = result;
    const trace = JSON.parse(readFileSync(tracePath, "utf8")) as Trace[];
    return { code, stdout, stderr, trace };
  }

  function structured(purpose: "build" | "run", options?: Options) {
    const observed = run(purpose, options);
    assert.ok(observed.stderr === "", "stderr must be empty");
    assert.ok(/^[\x20-\x7e]+\n$/.test(observed.stdout), "expected a single ASCII JSON line");
    const privateText = ["SYNTHETIC_PRIVATE", workspace, workspace.replaceAll("\\", "/"), "package.json", "package-lock.json", entry];
    assert.ok(privateText.every((value) => !observed.stdout.includes(JSON.stringify(value).slice(1, -1))), "no input or path in JSON");
    const output = JSON.parse(observed.stdout) as Output;
    assert.equal(observed.code, output.exitCode);
    return { output, trace: observed.trace };
  }
  return { workspace, base, manifest, lock, packages, toolFiles, write, installBuildFixture, run, structured };
}

test("readiness stdout: sync throw and async EPIPE preserve each computed exit code", (t) => {
  const f = fixture(t);
  for (const behavior of ["throw", "event"] as const) {
    f.write(entry, "");
    for (const [purpose, code] of [["run", 0], ["run", 1], [null, 2], ["build", 3]] as const) {
      if (code === 1) rmSync(join(f.workspace, entry));
      const result = f.run(purpose, { output: { behavior, code: "EPIPE" } });
      assert.ok(result.stdout === "", "the broken stdout received nothing");
      assert.ok(result.stderr === "", `EPIPE ${behavior} must not report raw or fixed diagnostics`);
      assert.equal(result.code, code);
    }
  }
});

test("readiness stdout: other sync and async errors produce one fixed diagnostic", (t) => {
  const f = fixture(t);
  for (const behavior of ["throw", "event", "both"] as const) {
    const result = f.run("run", { output: { behavior, code: "EIO" } });
    assert.ok(result.stderr === diagnostic, `expected only the fixed diagnostic for ${behavior}`);
    assert.ok(result.stdout === "", "the broken stdout received nothing");
    assert.equal(result.code, 1);
  }
});

test("readiness run: filesystem calls omit both lock and dependency tree", (t) => {
  const f = fixture(t);
  f.installBuildFixture();
  const run = f.structured("run");
  assert.equal(run.output.exitCode, 0);
  assert.equal(run.output.checks[1]?.reason, "no_runtime_dependencies");
  assert.deepEqual(run.trace.filter(([operation]) => operation === "open").map(([, file]) => file), ["package.json", entry]);
  assert.ok(!run.trace.some(([, file]) => file === "package-lock.json" || /^node_modules(?:\/|$)/.test(file)));
  const build = f.structured("build");
  assert.equal(build.output.exitCode, 0);
  assert.ok(build.trace.some(([operation, file]) => operation === "open" && file === "package-lock.json"));
  assert.ok(build.trace.some(([operation, file]) => operation === "open" && file.startsWith("node_modules/")));
});

test("readiness evidence: EACCES and EPERM cannot become absence or leak a path", (t) => {
  const f = fixture(t);
  f.installBuildFixture();
  for (const [file, checkIndex, reason] of [
    ["package.json", 0, "node_requirement_unknown"], ["package-lock.json", 1, "dependency_evidence_unknown"], [entry, 2, "entry_unconfirmed"],
  ] as const) {
    for (const code of ["EACCES", "EPERM"] as const) {
      for (const operation of ["lstat", "open"] as const) {
        const { output, trace } = f.structured(file === entry ? "run" : "build", { fault: { file, operation, code } });
        assert.equal(output.exitCode, 3, `${file} ${code} ${operation}`);
        assert.deepEqual([output.checks[checkIndex]?.status, output.checks[checkIndex]?.reason], ["unknown", reason]);
        assert.ok(trace.some(([call, target]) => call === operation && target === file));
        assert.ok(!trace.some(([call, target]) => call === "read" && target === file));
      }
    }
  }
});

test("readiness evidence: strict metadata UTF-8 and exact size limits; entry contents stay unread", (t) => {
  const f = fixture(t);
  f.installBuildFixture();
  for (const [file, data, limit, checkIndex, reason] of [
    ["package.json", f.manifest, 1024 * 1024, 0, "node_requirement_unknown"],
    ["package-lock.json", f.lock, 4 * 1024 * 1024, 1, "dependency_evidence_unknown"],
  ] as const) {
    const json = JSON.stringify(data);
    for (const size of [limit - 1, limit, limit + 1]) {
      f.write(file, json.padEnd(size, " "));
      const { output, trace } = f.structured("build");
      const check = output.checks[checkIndex];
      const reads = trace.filter(([operation, target]) => operation === "read" && target === file);
      assert.ok(trace.some(([operation, target]) => operation === "close" && target === file));
      if (size > limit) {
        assert.equal(output.exitCode, 3);
        assert.equal(check?.reason, reason);
        assert.equal(reads.length, 0);
      } else {
        assert.equal(output.exitCode, 0);
        assert.equal(check?.status, "confirmed");
        assert.ok(reads.length > 0 && reads.every(([, , requested]) => requested !== undefined && requested <= limit + 1));
      }
    }
    const prefix = json.slice(0, -1) + ',"note":"SYNTHETIC_PRIVATE ';
    f.write(file, Buffer.concat([Buffer.from(prefix), Buffer.from([0xc3, 0x28]), Buffer.from('"}')]));
    const unknown = f.structured("build");
    assert.equal(unknown.output.checks[checkIndex]?.reason, reason);
    assert.ok(unknown.trace.some(([operation, target]) => operation === "close" && target === file));
    f.write(file, json);
  }
  f.write(entry, Buffer.alloc(4 * 1024 * 1024 + 1, 0xff));
  const run = f.structured("run");
  assert.equal(run.output.checks[2]?.reason, "entry_present");
  assert.deepEqual(run.trace.filter(([, file]) => file === entry).map(([operation]) => operation), ["lstat", "open", "close"]);
});

test("readiness build: each root declaration, installed version and tool entry is checked", (t) => {
  const f = fixture(t);
  f.installBuildFixture();
  for (const mismatch of [{ engines: { node: ">=1.0.0" } }, { bin: { codaryn: "dist/other.js" } }, { devDependencies: { typescript: "7.0.2" } }]) {
    f.write("package-lock.json", JSON.stringify({ ...f.lock, packages: { ...f.lock.packages, "": { ...f.manifest, ...mismatch } } }));
    const { output, trace } = f.structured("build");
    assert.equal(output.checks[1]?.reason, "dependency_evidence_unknown");
    assert.ok(!trace.some(([, file]) => /^node_modules(?:\/|$)/.test(file)));
  }
  f.write("package-lock.json", JSON.stringify(f.lock));
  for (const [path, data] of Object.entries(f.packages)) {
    const name = path.slice("node_modules/".length);
    f.write(`${path}/package.json`, JSON.stringify({ ...data, name, version: "0.0.0" }));
    assert.equal(f.structured("build").output.checks[1]?.reason, "dependency_version_mismatch");
    f.write(`${path}/package.json`, JSON.stringify({ ...data, name }));
  }
  for (const file of f.toolFiles) {
    rmSync(join(f.workspace, file));
    assert.equal(f.structured("build").output.checks[1]?.reason, "required_file_missing");
    f.write(file, "");
  }
  assert.equal(f.structured("build").output.exitCode, 0);
});

function linkOrSkip(t: TestContext, target: string, link: string, type: "file" | "dir" | "junction"): boolean {
  try {
    symlinkSync(target, link, type);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "EPERM" && code !== "EACCES" && code !== "ENOSYS" && code !== "ENOTSUP") throw error;
    t.skip(`${type} creation unavailable (${code})`);
    return false;
  }
}

for (const [file, checkIndex, reason] of [
  ["package.json", 0, "node_requirement_unknown"], ["package-lock.json", 1, "dependency_evidence_unknown"], [entry, 2, "entry_unconfirmed"],
] as const) {
  test(`readiness evidence: refuses a symlink observation for ${file} before opening it`, (t) => {
    const f = fixture(t);
    f.installBuildFixture();
    const { output, trace } = f.structured(file === entry ? "run" : "build", { linkedFile: file });
    assert.equal(output.checks[checkIndex]?.reason, reason);
    assert.deepEqual(trace.filter(([, path]) => path === file).map(([operation]) => operation), ["lstat"]);
  });
  test(`readiness evidence: refuses the ${file} file symlink before opening it`, (t) => {
    const f = fixture(t);
    f.installBuildFixture();
    const target = join(f.base, "SYNTHETIC_PRIVATE-target");
    const candidate = join(f.workspace, file);
    copyFileSync(candidate, target);
    rmSync(candidate);
    if (!linkOrSkip(t, target, candidate, "file")) return;
    const { output, trace } = f.structured(file === entry ? "run" : "build");
    assert.equal(output.checks[checkIndex]?.reason, reason);
    assert.deepEqual(trace.filter(([, path]) => path === file).map(([operation]) => operation), ["lstat"]);
  });
}

test("readiness evidence: refuses a linked entry ancestor before reaching the file", (t) => {
  const f = fixture(t);
  const target = join(f.base, "SYNTHETIC_PRIVATE-entry");
  mkdirSync(target);
  writeFileSync(join(target, "main.js"), "");
  const alias = "linked-entry";
  if (!linkOrSkip(t, target, join(f.workspace, alias), process.platform === "win32" ? "junction" : "dir")) return;
  f.write("package.json", JSON.stringify({ ...f.manifest, bin: { codaryn: `${alias}/main.js` } }));
  const { output, trace } = f.structured("run");
  assert.equal(output.checks[2]?.reason, "entry_unconfirmed");
  assert.deepEqual(trace.filter(([, file]) => file.startsWith(alias)), [["lstat", alias]]);
});

test("readiness evidence: refuses a linked root ancestor before opening manifest, lock or entry", (t) => {
  const f = fixture(t);
  f.installBuildFixture();
  const target = join(f.base, "SYNTHETIC_PRIVATE-root");
  mkdirSync(target);
  const subdir = "source";
  cpSync(f.workspace, join(target, subdir), { recursive: true });
  const alias = join(f.base, "SYNTHETIC_PRIVATE-root-alias");
  if (!linkOrSkip(t, target, alias, process.platform === "win32" ? "junction" : "dir")) return;
  const { output, trace } = f.structured("build", { script: join(alias, subdir, "scripts", "check-readiness.mjs"), preserveMain: true, scope: alias });
  assert.equal(output.exitCode, 3);
  assert.deepEqual(output.checks.map(({ status }) => status), ["unknown", "unknown", "unknown"]);
  assert.deepEqual(trace.filter(([, file]) => !file.startsWith(`${subdir}/scripts/`)), [["lstat", ""]]);
});
