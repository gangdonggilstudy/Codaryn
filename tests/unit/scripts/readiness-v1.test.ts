import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { runDoctor } from "../../../src/cli/doctor.js";
import { REQUIRED_NODE_MAJOR } from "../../../src/app/doctor-checks.js";
import type { DoctorOutput } from "../../../src/contracts/index.js";
import { createSandbox } from "../../fixtures/builders.js";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const scripts = join(root, "scripts");
const entry = "dist/src/cli/main.js";
type Observation = { state: string; value?: unknown };
type Check = { id: string; status: string; reason: string; observed?: string; required?: string };
type Output = {
  schemaVersion: number; kind: string; distribution: string; purpose: string | null; status: string; exitCode: number;
  checks: Check[]; executableBinding: string; launch: string; nextAction: string;
};
type Input = {
  purpose: "build" | "run"; nodeVersion: string; platform: string; arch: string;
  manifest: Observation; lock?: Observation; entryState: string;
  packages?: Record<string, Observation>; files?: Record<string, string>;
};

async function evaluator(): Promise<(input: Input) => Output> {
  const module = await import(new URL("../../../../scripts/readiness/evaluate.mjs", import.meta.url).href) as {
    evaluateReadiness: (input: Input) => Output;
  };
  return module.evaluateReadiness;
}

const manifest = {
  name: "codaryn", version: "0.1.0", engines: { node: ">=26.0.0" }, bin: { codaryn: entry },
  devDependencies: { "@types/node": "26.6.6", typescript: "7.0.2" },
};
const types = "node_modules/@types/node";
const ts = "node_modules/typescript";
const undici = "node_modules/undici-types";
const native = "node_modules/@typescript/typescript-win32-x64";
const observed = (value: unknown): Observation => ({ state: "regular", value });

function fixtureData(platform = "win32", arch = "x64") {
  const nativeName = `@typescript/typescript-${platform}-${arch}`;
  const nativePath = `node_modules/${nativeName}`;
  const locked = {
    [types]: { version: "26.6.6", dependencies: { "undici-types": "~8.9.0" } },
    [ts]: { version: "7.0.2", bin: { tsc: "bin/tsc" }, imports: { "#getExePath": "./lib/getExePath.js" }, optionalDependencies: { [nativeName]: "7.0.2" } },
    [undici]: { version: "8.9.0" },
    [nativePath]: { version: "7.0.2", os: [platform], cpu: [arch], optional: true },
  };
  const installed = Object.fromEntries(Object.entries(locked).map(([path, data]) => [path, { name: path.slice("node_modules/".length), ...data }]));
  const fileNames = [`${ts}/bin/tsc`, `${ts}/lib/tsc.js`, `${ts}/lib/getExePath.js`, `${nativePath}/lib/tsc${platform === "win32" ? ".exe" : ""}`];
  return { locked, installed, fileNames };
}

function input(overrides: Partial<Input> = {}): Input {
  const { locked, installed, fileNames } = fixtureData();
  return {
    purpose: "build", nodeVersion: "26.0.0", platform: "win32", arch: "x64", manifest: observed(manifest),
    lock: observed({ ...manifest, lockfileVersion: 3, packages: { "": manifest, ...locked } }), entryState: "regular",
    packages: Object.fromEntries(Object.entries(installed).map(([path, value]) => [path, observed(value)])),
    files: Object.fromEntries(fileNames.map((path) => [path, "regular"])), ...overrides,
  };
}

function outcome(result: Output): unknown[] {
  return [result.status, result.exitCode, result.nextAction, ...result.checks.map(({ status, reason }) => `${status}/${reason}`)];
}

test("readiness: purpose-specific checks stay independent", async () => {
  const evaluate = await evaluator();
  const build = evaluate(input({ entryState: "absent" }));
  assert.deepEqual(outcome(build), ["ready", 0, "build_source", "confirmed/node_supported", "confirmed/required_files_match", "not_ready/entry_missing"]);
  assert.equal(build.executableBinding, "not_applicable");
  const run = evaluate(input({ purpose: "run", entryState: "absent" }));
  assert.deepEqual(outcome(run), ["blocked", 1, "build_source", "confirmed/node_supported", "not_applicable/no_runtime_dependencies", "not_ready/entry_missing"]);
  const old = evaluate(input({ purpose: "run", nodeVersion: "25.9.0" }));
  assert.deepEqual(outcome(old), ["blocked", 1, "use_supported_node", "not_ready/node_below_requirement", "not_applicable/no_runtime_dependencies", "confirmed/entry_present"]);
  const ready = evaluate(input({ purpose: "run" }));
  assert.deepEqual(outcome(ready), ["ready", 0, "verify_launch", "confirmed/node_supported", "not_applicable/no_runtime_dependencies", "confirmed/entry_present"]);
  assert.equal(ready.executableBinding, "unknown");
  assert.equal(ready.launch, "not_checked");
  assert.deepEqual(outcome(evaluate(input({ purpose: "run", entryState: "unreadable" }))), ["unknown", 3, "check_entry_access", "confirmed/node_supported", "not_applicable/no_runtime_dependencies", "unknown/entry_unconfirmed"]);
  assert.equal(evaluate(input({ purpose: "run", entryState: "wrong_type" })).checks[2]?.reason, "entry_wrong_type");
  assert.equal(evaluate(input({ purpose: "run", entryState: "refused" })).checks[2]?.status, "unknown");
});

test("readiness: unavailable evidence, incompatible versions and action priority", async () => {
  const evaluate = await evaluator();
  for (const key of [ts, native, types, undici]) {
    const setup = input();
    setup.packages![key] = { state: "absent" };
    const build = evaluate(setup);
    assert.deepEqual(outcome(build).slice(0, 3), ["blocked", 1, "install_build_dependencies"]);
    assert.equal(build.checks[1]?.reason, "required_file_missing");
    assert.equal(evaluate({ ...setup, purpose: "run" }).exitCode, 0);
  }
  const setup = input();
  setup.packages![native] = observed({ ...fixtureData().installed[native], version: "7.0.1" });
  assert.equal(evaluate(setup).checks[1]?.reason, "dependency_version_mismatch");
  assert.deepEqual(outcome(evaluate({ ...setup, nodeVersion: "26x.0.0" })).slice(0, 3), ["blocked", 1, "check_runtime_metadata"]);
  for (const lock of [{ state: "absent" }, { state: "unreadable" }, observed({ lockfileVersion: 2 }), observed({ lockfileVersion: 3, packages: { "": { ...manifest, version: "9.9.9" } } })]) {
    assert.equal(evaluate(input({ lock })).checks[1]?.reason, "dependency_evidence_unknown");
  }
  const { locked } = fixtureData();
  const wrongPlatform = { ...locked, [native]: { ...locked[native], cpu: ["arm64"] } };
  const badLock = observed({ ...manifest, lockfileVersion: 3, packages: { "": manifest, ...wrongPlatform } });
  assert.equal(evaluate(input({ lock: badLock })).checks[1]?.reason, "dependency_evidence_unknown");
  assert.equal(evaluate(input({ arch: "arm64" })).checks[1]?.status, "unknown");
  assert.equal(evaluate(input({ files: { ...input().files, [`${ts}/bin/tsc`]: "refused" } })).checks[1]?.status, "unknown");
  assert.equal(evaluate(input({ files: { ...input().files, [`${ts}/bin/tsc`]: "absent" } })).checks[1]?.reason, "required_file_missing");
  assert.equal(evaluate(input({ manifest: observed({ ...manifest, dependencies: { other: "1.0.0" } }), purpose: "run" })).checks[1]?.status, "unknown");
  const changedLayout = input();
  changedLayout.packages![ts] = observed({ ...fixtureData().installed[ts], imports: { "#getExePath": "./other.js" } });
  assert.equal(evaluate(changedLayout).checks[1]?.reason, "dependency_evidence_unknown");
});

test("readiness: strict version evidence and stable boundary parity with doctor", async () => {
  const evaluate = await evaluator();
  const realManifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { engines: { node: string } };
  const required = `>=${REQUIRED_NODE_MAJOR}.0.0`;
  assert.equal(realManifest.engines.node, required);
  for (const version of [`${REQUIRED_NODE_MAJOR - 1}.9.0`, `${REQUIRED_NODE_MAJOR}.0.0`, `${REQUIRED_NODE_MAJOR}.1.0`]) {
    const readiness = evaluate(input({ nodeVersion: version, manifest: observed(realManifest), purpose: "run" }));
    const result = await runDoctor({
      argv: ["doctor", "--json"], env: {}, cwd: resolve("readiness-synthetic"), nodeVersion: version,
      isDirectory: async () => true, isFile: async () => false, readFile: async () => { throw new Error("unexpected read"); },
      locateInWorkspace: async () => "outside", relatePaths: async () => "separate",
      inspectLock: async () => "none", listParkedFiles: async () => [],
    });
    assert.ok("text" in result);
    const doctor = JSON.parse(result.text) as DoctorOutput;
    const runtime = readiness.checks[0];
    assert.equal(runtime?.observed, version);
    assert.equal(runtime?.required, required);
    assert.equal(runtime?.status === "confirmed", doctor.checks.find(({ id }) => id === "node_version")?.status === "ok");
  }
  for (const version of ["26.0.0-nightly.1", "26.1.0-rc.2"]) {
    const runtime = evaluate(input({ nodeVersion: version })).checks[0];
    assert.equal(runtime?.reason, "node_prerelease");
    assert.equal(runtime?.observed, undefined);
  }
  for (const version of ["26x.0.0", "026.0.0", "26.0.0\n", "9007199254740992.0.0", "26.0.0-01"])
    assert.deepEqual(evaluate(input({ nodeVersion: version })).checks[0], { id: "runtime", status: "unknown", reason: "node_version_unknown", required: ">=26.0.0" });
  const custom = observed({ ...manifest, engines: { node: ">=27.0.0" } });
  assert.equal(evaluate(input({ manifest: custom })).checks[0]?.reason, "node_below_requirement");
  assert.equal(evaluate(input({ manifest: custom, nodeVersion: "27.0.0" })).checks[0]?.reason, "node_supported");
  const invalid = observed({ ...manifest, engines: { node: ">=26.1.0 SYNTHETIC_PRIVATE" } });
  assert.deepEqual(evaluate(input({ manifest: invalid })).checks[0], { id: "runtime", status: "unknown", reason: "node_requirement_unknown", observed: "26.0.0" });
});

function cliFixture(t: TestContext) {
  const { workspace, base } = createSandbox(t);
  const destination = join(workspace, "scripts");
  mkdirSync(destination);
  copyFileSync(join(scripts, "check-readiness.mjs"), join(destination, "check-readiness.mjs"));
  cpSync(join(scripts, "readiness"), join(destination, "readiness"), { recursive: true });
  function write(path: string, text: string) {
    const file = join(workspace, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  const json = (path: string, value: unknown) => write(path, JSON.stringify(value));
  const major = process.versions.node.split(".")[0];
  const pkg = { ...manifest, engines: { node: `>=${major}.0.0` } };
  json("package.json", pkg);
  function launch(...args: string[]) {
    const result = spawnSync(process.execPath, [join(destination, "check-readiness.mjs"), ...args], { cwd: base, env: {}, encoding: "utf8", windowsHide: true });
    assert.ifError(result.error);
    assert.equal(result.stderr, "");
    return { code: result.status, stdout: result.stdout };
  }
  function structured(...args: string[]): Output {
    const { code, stdout } = launch(...args, "--json");
    assert.match(stdout, /^[\x20-\x7e]+\n$/);
    assert.ok(!stdout.includes("SYNTHETIC_PRIVATE"));
    const answer = JSON.parse(stdout) as Output;
    assert.equal(code, answer.exitCode);
    return answer;
  }
  return { workspace, base, pkg, json, write, launch, structured };
}

test("readiness CLI: clean source, local build evidence and a never-launched entry", (t) => {
  const f = cliFixture(t);
  assert.equal(f.structured("--purpose", "run").exitCode, 1);
  assert.equal(f.structured("--purpose", "build").exitCode, 3);
  const { locked, installed, fileNames } = fixtureData(process.platform, process.arch);
  f.json("package-lock.json", { ...f.pkg, lockfileVersion: 3, packages: { "": f.pkg, ...locked } });
  assert.equal(f.structured("--purpose", "build").checks[1]?.reason, "required_file_missing");
  for (const [path, pkg] of Object.entries(installed)) f.json(`${path}/package.json`, pkg);
  for (const file of fileNames) f.write(file, "throw new Error('SYNTHETIC_PRIVATE');");
  assert.equal(f.structured("--purpose", "build").exitCode, 0);
  f.write(entry, "throw new Error('SYNTHETIC_PRIVATE');");
  rmSync(join(f.workspace, "package-lock.json"));
  const run = f.structured("--purpose", "run");
  assert.equal(run.exitCode, 0);
  assert.equal(run.checks[1]?.reason, "no_runtime_dependencies");
  assert.equal(run.executableBinding, "unknown");
  assert.equal(run.launch, "not_checked");
});

test("readiness CLI: fixed language, one JSON line and invalid arguments", (t) => {
  const f = cliFixture(t);
  assert.equal(f.launch("--purpose", "run").stdout, [
    "Readiness (run): Blocked", "Runtime [Confirmed]: Supported Node.js version.", "Dependencies [Not applicable]: No runtime dependencies are declared.",
    "Executable [Not ready]: Entry file is missing.", "Next: Build from source.", "Executable binding: Not applicable.", "Launch: Not checked.", "",
  ].join("\n"));
  assert.equal(f.launch("--purpose", "run", "--lang", "ko").stdout, [
    "준비 점검 (실행): 준비 안 됨", "런타임 [확인됨]: 지원되는 Node.js 버전입니다.", "의존성 [해당 없음]: 선언된 실행 의존성이 없습니다.",
    "실행체 [준비 안 됨]: 진입 파일이 없습니다.", "다음: 소스에서 빌드하세요.", "실행체 판본 결속: 해당 없음.", "기동: 점검하지 않았습니다.", "",
  ].join("\n"));
  const expected = { schemaVersion: 1, kind: "readiness", distribution: "source", purpose: null, status: "invalid_arguments", exitCode: 2, checks: [], executableBinding: "not_applicable", launch: "not_checked", nextAction: "fix_arguments" };
  for (const args of [[], ["--purpose"], ["--purpose", "SYNTHETIC_PRIVATE"], ["--purpose", "run", "--purpose", "build"],
    ["--purpose", "run", "--json"], ["--purpose", "run", "--lang", "jp"], ["--purpose", "run", "--lang", "en", "--lang", "ko"],
    ["--purpose", "run", "--unknown"]]) assert.deepEqual(f.structured(...args), expected);
  assert.equal(f.structured("--lang", "ko", "--purpose", "run").purpose, "run");
  const invalidKorean = f.launch("--lang", "ko");
  assert.equal(invalidKorean.code, 2);
  assert.match(invalidKorean.stdout, /^준비 점검: 인자 오류\n/);
});

test("readiness CLI: bounded metadata, untrusted paths, and links stay unconfirmed", (t) => {
  const f = cliFixture(t);
  for (const bad of ["../SYNTHETIC_PRIVATE", "C:/SYNTHETIC_PRIVATE", "//example.invalid/SYNTHETIC_PRIVATE", "\\\\?\\C:\\SYNTHETIC_PRIVATE", "dist/NUL.txt", "dist/CONIN$", "dist/sub/../x.js", ".private/example.js", "node_modules/example.js"]) {
    f.json("package.json", { ...f.pkg, bin: { codaryn: bad } });
    assert.equal(f.structured("--purpose", "run").checks[2]?.reason, "entry_unconfirmed");
  }
  f.write("package.json", "{SYNTHETIC_PRIVATE");
  assert.deepEqual(f.structured("--purpose", "run").checks.map(({ status }) => status), ["unknown", "unknown", "unknown"]);
  f.write("package.json", " ".repeat(1024 * 1024) + JSON.stringify(f.pkg));
  assert.equal(f.structured("--purpose", "run").checks[0]?.reason, "node_requirement_unknown");
  f.json("package.json", f.pkg);
  mkdirSync(join(f.workspace, entry), { recursive: true });
  assert.equal(f.structured("--purpose", "run").checks[2]?.reason, "entry_wrong_type");

  const outside = join(f.base, "outside");
  mkdirSync(outside);
  writeFileSync(join(outside, "main.js"), "throw new Error('SYNTHETIC_PRIVATE');");
  const linked = join(f.workspace, "linked");
  symlinkSync(outside, linked, process.platform === "win32" ? "junction" : "dir");
  f.json("package.json", { ...f.pkg, bin: { codaryn: "linked/main.js" } });
  assert.equal(f.structured("--purpose", "run").checks[2]?.reason, "entry_unconfirmed");
  symlinkSync(outside, join(f.workspace, "node_modules"), process.platform === "win32" ? "junction" : "dir");
  f.json("package.json", f.pkg);
  const { locked } = fixtureData(process.platform, process.arch);
  f.json("package-lock.json", { ...f.pkg, lockfileVersion: 3, packages: { "": f.pkg, ...locked } });
  assert.equal(f.structured("--purpose", "run").checks[1]?.status, "not_applicable");
  assert.equal(f.structured("--purpose", "build").checks[1]?.status, "unknown");
});
