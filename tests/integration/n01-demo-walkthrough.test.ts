/**
 * N-E (docs/work-orders/phase-4-usability.md, completion criterion 2): the keyless demo
 * `examples/demo/` followed exactly as docs/usage.md section 3 tells a first-time user:
 * fresh copy → run --config --json → report by id → revert --dry-run --json.
 * The separately documented actual revert and retained historical output are also exercised.
 * Every claim the section makes about the output is checked twice: the section still says it, and
 * the CLI still does it. The output blocks the section shows are compared line by line; only what
 * the section says differs per run is normalized (run id, local time, whole seconds of usage).
 *
 * The model is the demo's scripted script: no key, and every command runs behind the network
 * guard. Nothing here touches the repository's copy of the demo.
 */

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { DEFAULT_CONFIG_DISPLAY, REVERT_RECORD_FILE_NAME, RUNS_DIR_NAME, STATE_DIR_NAME } from "../../src/contracts/index.js";
import { createSandbox } from "../fixtures/builders.js";
import type { Sandbox } from "../fixtures/builders.js";
import { REPO_ROOT, cliEnv, expectRunResult, readRunFiles } from "../support/cli.js";
import type { CliRun } from "../support/cli.js";
import { checkOf, doctorArgs, expectDoctorOutput, expectReportOutput } from "../support/commands.js";
import { runGuarded } from "../support/fake-anthropic.js";
import { progressLines } from "../support/progress.js";
import { expectRevertOutput, parseCommandOutput, treeBytes, workspaceBytes } from "../support/repair-check.js";
import { userConfigLocation } from "../support/usability.js";

const DEMO_SOURCE = join(REPO_ROOT, "examples", "demo");
const USAGE = join(REPO_ROOT, "docs", "usage.md");
const SECTION_HEADING = "## 3. 키 없이 체험하기";

/** docs/usage.md section 3, from its heading to the next `## ` heading. */
function demoSection(): string {
  const text = readFileSync(USAGE, "utf8").replace(/\r\n/g, "\n");
  const start = text.indexOf(`${SECTION_HEADING}\n`);
  assert.ok(start >= 0, `docs/usage.md has no "${SECTION_HEADING}" section`);
  const end = text.indexOf("\n## ", start + SECTION_HEADING.length);
  return text.slice(start, end < 0 ? undefined : end);
}

/** The section still states `text`; returns it so the same words are then checked in the output. */
function documented(text: string): string {
  assert.ok(demoSection().includes(text), `docs/usage.md section 3 no longer says ${JSON.stringify(text)}`);
  return text;
}

/** Fenced blocks of the section, in order, without their fences. */
function fencedBlocks(): string[] {
  return [...demoSection().matchAll(/^```[^\n]*\n([\s\S]*?)^```$/gm)].map((match) => match[1] ?? "");
}

/** The one output block of the section that `pick` selects, as non-empty lines. */
function documentedBlock(label: string, pick: (block: string) => boolean): string[] {
  const found = fencedBlocks().filter(pick);
  assert.equal(found.length, 1, `section 3 must have exactly one ${label} block`);
  return (found[0] ?? "").split("\n").filter((line) => line.trim() !== "");
}

/**
 * Only the historical run id, local start time and usage seconds vary between executions. The run id,
 * the local start time and the seconds of the usage line ("0 s", "0.1 s" under load); nothing
 * else is loosened.
 */
function normalize(lines: readonly string[]): string[] {
  return lines.map((line) =>
    line
      .replace(/\d{8}T\d{6}Z-[0-9a-f]{8}/g, "<run id>")
      .replace(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/g, "<local time>")
      .replace(/ · \d+(?:\.\d+)? s$/, " · <seconds> s"),
  );
}

function assertSameLines(actual: readonly string[], documentedLines: readonly string[], what: string): void {
  assert.deepEqual(normalize(actual), normalize(documentedLines), `${what} is what section 3 shows`);
}

function flowBlock(actual = false): string {
  return documentedBlock(actual ? "actual revert recipe" : "first-run recipe", (block) =>
    block.includes(actual ? "$demoRevert = node " : "$demoRun = node "),
  ).join("\n");
}

/** Read native arguments, without executing arbitrary PowerShell from the guide. */
function documentedCommands(actual = false): string[][] {
  return [...flowBlock(actual).matchAll(/^\s*\$\w+ = node dist\/src\/cli\/main\.js (.+?) \| ConvertFrom-Json -ErrorAction Stop$/gm)]
    .map((match) => (match[1] ?? "").split(/\s+/));
}

type Bindings = Readonly<Record<string, unknown>>;

function valueOf(token: string, bindings: Bindings): unknown {
  if (token === "$true") return true;
  if (token === "$false") return false;
  if (/^'[^']*'$/.test(token)) return token.slice(1, -1);
  if (/^\d+$/.test(token)) return Number(token);
  assert.match(token, /^\$\w+(?:\.\w+)*$/, `unsupported guide value: ${token}`);
  const [name, ...path] = token.slice(1).split(".");
  assert.ok(name !== undefined && Object.hasOwn(bindings, name), `unbound guide variable: ${token}`);
  return path.reduce<unknown>((value, key) => value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)[key] : undefined, bindings[name]);
}

/** Interpret only the guide's disjunction of simple rejection predicates, never eval/shell. */
function rejections(block: string, prefix: string, bindings: Bindings): string[] {
  const lines = block.split("\n").filter((line) => line.trim().startsWith(`if (${prefix}`));
  assert.equal(lines.length, 1, `one guide guard beginning ${prefix}`);
  const condition = /^\s*if \((.+)\) \{ throw '[^']*' \}$/.exec(lines[0] ?? "")?.[1];
  assert.ok(condition, "the guide has a supported, throwing guard");
  return condition.split(" -or ").filter((clause) => {
    const blank = /^\[string\]::IsNullOrWhiteSpace\((\$\w+)\)$/.exec(clause);
    if (blank) return String(valueOf(blank[1] ?? "", bindings) ?? "").trim() === "";
    const comparison = /^(\$\w+(?:\.\w+)*) -(ne|eq|notmatch|isnot) (.+)$/.exec(clause);
    assert.ok(comparison, `unsupported guide predicate: ${clause}`);
    const left = valueOf(comparison[1] ?? "", bindings);
    const operator = comparison[2];
    const right = comparison[3] ?? "";
    if (operator === "isnot") {
      assert.equal(right, "[pscustomobject]");
      return left === null || typeof left !== "object" || Array.isArray(left);
    }
    const expected = valueOf(right, bindings);
    if (operator === "notmatch") return !new RegExp(String(expected)).test(String(left));
    return operator === "eq" ? left === expected : left !== expected;
  });
}

function guideAccepts(variable: string, run: CliRun, extra: Bindings = {}, actual = false): Record<string, unknown> {
  const output = parseCommandOutput(run);
  const bindings = { ...extra, [variable]: output, [`${variable}Exit`]: run.exitCode };
  assert.deepEqual(rejections(flowBlock(actual), `$${variable}Exit`, bindings), [], `${variable} passes the documented guard`);
  return output as unknown as Record<string, unknown>;
}

function recipe(demo: Demo, index: number, runId = "", actual = false): string[] {
  const commands = documentedCommands(actual);
  const words = commands[index];
  assert.ok(words, `documented command ${index}`);
  const values: Record<string, string> = {
    $demoTask: demo.task, $demoConfig: demo.config, $demoWorkspace: demo.workspace, $demoRunId: runId,
  };
  return words.map((word) => {
    if (!word.startsWith("$")) return word;
    assert.ok(Object.hasOwn(values, word), `unknown recipe argument ${word}`);
    return values[word] ?? "";
  });
}

/** A deleted safety predicate must fail this test even while the happy-path CLI stays green. */
function assertGuardRejectsMutations(variable: string, run: CliRun, extra: Bindings,
  mutations: ReadonlyArray<readonly [string, unknown]>, actual = false): void {
  const output = parseCommandOutput(run);
  const baseline = { ...extra, [variable]: output, [`${variable}Exit`]: run.exitCode };
  for (const [path, value] of [[variable, null], [variable, []], [`${variable}Exit`, 9], ...mutations] as const) {
    const bindings = structuredClone(baseline) as Record<string, unknown>;
    const parts = path.split(".");
    const last = parts.pop();
    assert.ok(last);
    let target = bindings;
    for (const key of parts) target = target[key] as Record<string, unknown>;
    target[last] = value;
    assert.ok(rejections(flowBlock(actual), `$${variable}Exit`, bindings).length > 0, `guide must reject ${path}=${JSON.stringify(value)}`);
  }
}

interface Demo {
  readonly dir: string;
  readonly task: string;
  readonly config: string;
  readonly workspace: string;
  /** Workspace bytes right after the copy. */
  readonly original: Map<string, Buffer>;
  readonly cli: (args: readonly string[]) => Promise<CliRun>;
}

/** Copies examples/demo out of the repository, as the section says (`Copy-Item -Recurse`). */
function copyDemo(t: TestContext, extraEnv: Readonly<Record<string, string>> = {}): Demo {
  return copyDemoInto(createSandbox(t), extraEnv);
}

function copyDemoInto(sb: Sandbox, extraEnv: Readonly<Record<string, string>> = {}): Demo {
  const dir = join(sb.base, `codaryn-demo-${randomUUID().replaceAll("-", "")}`);
  assert.equal(existsSync(dir), false);
  cpSync(DEMO_SOURCE, dir, { recursive: true, force: false, errorOnExist: true });
  const workspace = join(dir, "workspace");
  const config = join(dir, "demo-config.json");
  const literal = /^\s*'([^']+)' \| Set-Content -LiteralPath \$demoConfig -Encoding ascii -ErrorAction Stop$/m.exec(flowBlock())?.[1];
  assert.ok(literal, "the guide writes a minimal ASCII config in its new copy");
  assert.deepEqual(JSON.parse(literal), { schemaVersion: 1 });
  writeFileSync(config, `${literal}\n`, "ascii");
  const env = cliEnv({ extra: { ...userConfigLocation(sb).env, ...extraEnv } });
  return {
    dir,
    task: join(dir, "task.json"),
    config,
    workspace,
    original: workspaceBytes(workspace),
    cli: (args) => runGuarded(sb, args, env),
  };
}

test("N-E 체험 예시: 사용 안내 3절의 명령이 이 사례가 실행하는 명령과 같다", () => {
  assert.deepEqual(documentedCommands(), [
    ["run", "--task", "$demoTask", "--config", "$demoConfig", "--json"],
    ["report", "--workspace", "$demoWorkspace", "--run", "$demoRunId", "--json"],
    ["revert", "--workspace", "$demoWorkspace", "--run", "$demoRunId", "--dry-run", "--json"],
  ]);
  assert.deepEqual(documentedCommands(true), [["revert", "--workspace", "$demoWorkspace", "--run", "$demoRunId", "--json"]]);
  const block = flowBlock();
  for (const instruction of [
    "$demoRunId = $null; $demoPreview = $null",
    "[Guid]::NewGuid().ToString('N')",
    "if (Test-Path -LiteralPath $demo)",
    "Copy-Item -LiteralPath '.\\examples\\demo' -Destination $demo -Recurse -ErrorAction Stop",
    "$demoRunExit = $LASTEXITCODE", "$demoReportExit = $LASTEXITCODE", "$demoPreviewExit = $LASTEXITCODE",
    "$demoRunId = $demoRun.runId",
  ]) assert.ok(block.includes(instruction), `guide retains ${instruction}`);
  documented("매번 새 경로에 사본을 만들며 기존 사본을 덮거나 지우지 않는다");
  documented("실패·불명·기록 변경 표시에서는 후속 명령을 실행하지 않는다");
  assert.ok(existsSync(join(DEMO_SOURCE, "task.json")) && existsSync(join(DEMO_SOURCE, "script.json")));
});

test("N-E 새 체험: 문서에서 읽은 명령·성공 조건으로 새 사본 → 같은 ID 보고서 → 미리보기, 실제 되돌리기는 별도", { timeout: 120_000 }, async (t) => {
  const sb = createSandbox(t);
  const demo = copyDemoInto(sb);
  const summary = join(demo.workspace, "summary.md");
  const run = await demo.cli(recipe(demo, 0));
  const result = expectRunResult(run, "scripted");
  const runId = result.runId;
  guideAccepts("demoRun", run);
  documented("| `run`: `done/verified`, 종료 0 | 지정 검증이 통과했다. 이번 변경 여부는 `changes`도 읽는다. |");
  assert.equal(result.status, "done");
  assert.equal(result.reason, "verified");
  assert.equal(run.exitCode, 0);
  assert.equal(result.changes.length, 2);
  assert.equal(result.usage.repairAttempts, 1);
  assertSameLines(progressLines(run), documentedBlock("run", (block) => block.startsWith("codaryn: run started")), "explicit-config run stderr");
  assertGuardRejectsMutations("demoRun", run, {}, [
    ["demoRun.schemaVersion", 2], ["demoRun.kind", "report"], ["demoRun.status", "needs-input"],
    ["demoRun.reason", "no_verifier"], ["demoRun.exitCode", 3], ["demoRun.runId", "latest"],
  ]);

  const binding = { demoRunId: runId, demoWorkspace: demo.workspace };
  const report = await demo.cli(recipe(demo, 1, runId));
  const reportOutput = expectReportOutput(report, runId);
  guideAccepts("demoReport", report, binding);
  documented("| `report`: `complete`, 종료 0 | 기록을 읽었다는 뜻이다. 실행 성공은 `result.status/reason`을 따로 본다. `incomplete`(종료 3)는 미완료·불명으로 멈춘다. |");
  assert.equal(reportOutput.status, "complete");
  assert.equal(reportOutput.result?.status, "done");
  assert.equal(reportOutput.result?.reason, "verified");
  assert.equal(report.exitCode, 0);
  assert.ok(!report.stderr.includes("Chose the latest run"), "explicit ID does not select latest");
  assertGuardRejectsMutations("demoReport", report, binding, [
    ["demoReport.schemaVersion", 2], ["demoReport.kind", "run"], ["demoReport.status", "incomplete"],
    ["demoReport.exitCode", 3], ["demoReport.runId", "other"], ["demoReport.result.runId", "other"],
    ["demoReport.result.status", "needs-input"], ["demoReport.result.reason", "no_verifier"], ["demoReport.recordsChanged", true],
  ]);

  const beforePreview = treeBytes(demo.workspace);
  const preview = await demo.cli(recipe(demo, 2, runId));
  const previewOutput = expectRevertOutput(preview, runId);
  guideAccepts("demoPreview", preview, binding);
  documented("| `revert`: `complete`, `dryRun=true`, 종료 0 | 미리보기가 끝났다. `deleted`도 예정 처리이며 실제 삭제·복구는 하지 않았다. |");
  assert.equal(previewOutput.status, "complete");
  assert.equal(previewOutput.dryRun, true);
  assert.equal(preview.exitCode, 0);
  assert.deepEqual(previewOutput.reverted, [{ path: "summary.md", action: "deleted" }]);
  assert.ok(existsSync(summary), "preview's deleted action is only proposed");
  assert.deepEqual(treeBytes(demo.workspace), beforePreview, "preview changes neither files nor records");
  const previewMutations: ReadonlyArray<readonly [string, unknown]> = [
    ["schemaVersion", 2], ["kind", "run"], ["runId", "other"], ["status", "partial"],
    ["exitCode", 3], ["dryRun", false], ["recordsChanged", true],
  ];
  assertGuardRejectsMutations("demoPreview", preview, binding, previewMutations.map(([key, value]) => [`demoPreview.${key}`, value]));
  const actualBindings = { ...binding, demoPreview: previewOutput, demoPreviewExit: preview.exitCode };
  const precondition = "[string]::IsNullOrWhiteSpace";
  assert.deepEqual(rejections(flowBlock(true), precondition, actualBindings), []);
  for (const invalid of [
    { ...actualBindings, demoRunId: "" }, { ...actualBindings, demoWorkspace: " " },
    { ...actualBindings, demoPreviewExit: 3 }, { ...actualBindings, demoPreview: null },
    ...previewMutations.map(([key, value]) => ({ ...actualBindings, demoPreview: { ...previewOutput, [key]: value } })),
  ]) assert.ok(rejections(flowBlock(true), precondition, invalid).length > 0, "actual revert requires the matching successful preview");

  // The primary recipe ends here. Only the separate actual-revert recipe removes a file.
  documented("실제 되돌리기를 하기로 했을 때만");
  const revert = await demo.cli(recipe(demo, 0, runId, true));
  const reverted = expectRevertOutput(revert, runId);
  guideAccepts("demoRevert", revert, binding, true);
  assert.equal(reverted.status, "complete");
  assert.equal(revert.exitCode, 0);
  assert.notEqual(reverted.dryRun, true);
  assert.equal(existsSync(summary), false);
  assert.deepEqual(workspaceBytes(demo.workspace), demo.original);
  assert.ok(existsSync(join(demo.workspace, STATE_DIR_NAME, RUNS_DIR_NAME, runId, REVERT_RECORD_FILE_NAME)));
  assertGuardRejectsMutations("demoRevert", revert, binding, [
    ["demoRevert.schemaVersion", 2], ["demoRevert.kind", "run"], ["demoRevert.runId", "other"],
    ["demoRevert.status", "partial"], ["demoRevert.exitCode", 3], ["demoRevert.dryRun", true], ["demoRevert.recordsChanged", true],
  ], true);

  const firstCopy = treeBytes(demo.dir);
  const fresh = copyDemoInto(sb);
  assert.notEqual(fresh.dir, demo.dir);
  assert.equal(existsSync(join(fresh.workspace, "summary.md")), false);
  guideAccepts("demoRun", await fresh.cli(recipe(fresh, 0)));
  assert.deepEqual(treeBytes(demo.dir), firstCopy, "starting again preserves the previous copy");
});

test("N-E 결과 표: 실제 실패·불명·부분 결과는 안내의 성공 조건을 통과하지 않는다", { timeout: 120_000 }, async (t) => {
  await t.test("no_verifier: needs-input/3, report complete는 실행 성공과 별개", async (t) => {
    const demo = copyDemo(t);
    const task = JSON.parse(readFileSync(demo.task, "utf8"));
    task.verifiers = [];
    writeFileSync(demo.task, JSON.stringify(task));
    const run = await demo.cli(recipe(demo, 0));
    const output = parseCommandOutput(run);
    assert.equal(output.kind, "run");
    assert.equal(output.status, "needs-input");
    assert.equal("reason" in output && output.reason, "no_verifier");
    assert.equal(run.exitCode, 3);
    documented("| `needs-input/no_verifier`, 종료 3 | 검증기가 없어 성공으로 취급하지 않는다. 후속을 멈추고 검증 지정을 확인한다. |");
    assert.ok(rejections(flowBlock(), "$demoRunExit", { demoRun: output, demoRunExit: run.exitCode }).length > 0);
    // A deliberate contract probe, not continuation of the rejected guided flow.
    const report = await demo.cli(recipe(demo, 1, output.runId));
    const reported = expectReportOutput(report, output.runId);
    assert.equal(reported.status, "complete");
    assert.equal(report.exitCode, 0);
    assert.equal(reported.result?.status, "needs-input");
    assert.ok(rejections(flowBlock(), "$demoReportExit", { demoReport: reported, demoReportExit: report.exitCode, demoRunId: output.runId }).length > 0);
  });
  await t.test("usage_unknown: 유한 토큰 한도에서 usage가 없으면 budget-exhausted/4", async (t) => {
    const demo = copyDemo(t);
    const path = join(demo.dir, "script.json");
    const script = JSON.parse(readFileSync(path, "utf8"));
    delete script.steps[0].usage;
    writeFileSync(path, JSON.stringify(script));
    const run = await demo.cli(recipe(demo, 0));
    const output = parseCommandOutput(run);
    assert.equal(output.kind, "run");
    assert.equal(output.status, "budget-exhausted");
    assert.equal("reason" in output && output.reason, "usage_unknown");
    assert.equal(run.exitCode, 4);
    documented("| `budget-exhausted/usage_unknown`, 종료 4 | 유한 토큰 한도인데 응답 사용량이 불명이다. 후속을 멈춘다. scripted의 `usage`는 아래에서 설명한다. |");
    assert.ok(rejections(flowBlock(), "$demoRunExit", { demoRun: output, demoRunExit: run.exitCode }).length > 0);
  });
  await t.test("report incomplete/3: 결과 기록이 없으면 후속 중단", async (t) => {
    const demo = copyDemo(t);
    const result = expectRunResult(await demo.cli(recipe(demo, 0)), "scripted");
    rmSync(join(demo.workspace, STATE_DIR_NAME, RUNS_DIR_NAME, result.runId, "result.json"));
    const run = await demo.cli(recipe(demo, 1, result.runId));
    const output = expectReportOutput(run, result.runId);
    assert.equal(output.status, "incomplete");
    assert.equal(run.exitCode, 3);
    assert.ok(rejections(flowBlock(), "$demoReportExit", { demoReport: output, demoReportExit: run.exitCode, demoRunId: result.runId }).length > 0);
  });
  await t.test("preview 뒤 파일이 바뀌면 preview와 실제 revert 모두 partial/3, skipped 이유 확인", async (t) => {
    const demo = copyDemo(t);
    const result = expectRunResult(await demo.cli(recipe(demo, 0)), "scripted");
    const initialPreview = await demo.cli(recipe(demo, 2, result.runId));
    guideAccepts("demoPreview", initialPreview, { demoRunId: result.runId });
    const summary = join(demo.workspace, "summary.md");
    writeFileSync(summary, "changed after preview\n");
    const before = treeBytes(demo.workspace);
    const preview = await demo.cli(recipe(demo, 2, result.runId));
    const output = expectRevertOutput(preview, result.runId);
    documented("| `revert`: `partial`, 종료 3 | 실제 처리나 미리보기에서 일부 대상을 다루지 못했다. `skipped[].reason`을 확인하고 전체 성공으로 바꾸어 읽지 않는다. |");
    documented("미리보기 뒤 파일이 바뀌면 실제 결과는 달라질 수 있으며 `partial`·`skipped`를 확인한다");
    assert.equal(output.status, "partial");
    assert.equal(preview.exitCode, 3);
    assert.equal(output.dryRun, true);
    assert.deepEqual(output.skipped, [{ path: "summary.md", reason: "changed_since_run" }]);
    assert.deepEqual(treeBytes(demo.workspace), before);
    assert.ok(rejections(flowBlock(), "$demoPreviewExit", { demoPreview: output, demoPreviewExit: preview.exitCode, demoRunId: result.runId }).length > 0);
    // Simulate the separately described race after a previously successful preview.
    const actual = await demo.cli(recipe(demo, 0, result.runId, true));
    const reverted = expectRevertOutput(actual, result.runId);
    assert.equal(reverted.status, "partial");
    assert.equal(actual.exitCode, 3);
    assert.deepEqual(reverted.skipped, output.skipped);
    assert.equal(readFileSync(summary, "utf8"), "changed after preview\n");
    assert.ok(rejections(flowBlock(true), "$demoRevertExit", { demoRevert: reverted, demoRevertExit: actual.exitCode, demoRunId: result.runId }).length > 0);
  });
});

test("N-E 체험 예시: 문서에 남긴 과거 doctor·목록·latest·되돌리기 출력도 실제 CLI와 같다(키·네트워크 없음)", { timeout: 120_000 }, async (t) => {
  const demo = copyDemo(t);
  const summaryPath = join(demo.workspace, "summary.md");
  const latest = ["--workspace", demo.workspace, "--run", "latest"];
  let runId = "";

  await t.test("doctor: 모든 항목이 ok 또는 skipped, 종료 0, API key와 기본 설정 없음은 건너뜀", async () => {
    documented("모든 항목이 `ok`이거나 `skipped`였고 종료 코드는 0이었다");
    const text = await demo.cli(doctorArgs({ task: demo.task, json: false }));
    assert.equal(text.exitCode, 0, `doctor text exit; stdout ${text.stdout.slice(0, 1000)}`);
    const output = expectDoctorOutput(await demo.cli(doctorArgs({ task: demo.task })));
    assert.equal(output.exitCode, 0);
    for (const check of output.checks) assert.ok(["ok", "skipped"].includes(check.status), `${check.id}: ${check.status} ${check.message}`);
    const apiKey = checkOf(output, "api_key");
    assert.equal(apiKey.status, "skipped");
    assert.equal(apiKey.message, documented("the task uses the scripted model; no key is needed"));
    documented("당시 기본 설정 파일이 없어서 `config file`도 건너뛰었다");
    assert.equal(checkOf(output, "config_file").status, "skipped");
  });

  await t.test("run: stderr가 문서의 블록(진행 줄과 끝 요약)과 같고, 결과는 done/verified, JSON은 ASCII", async () => {
    const run = await demo.cli(["run", "--task", demo.task]);
    const result = expectRunResult(run, "scripted");
    runId = result.runId;
    readRunFiles(demo.workspace, result);
    documented("stderr에는 진행 줄과 끝 요약이 따로 나온다");
    assertSameLines(progressLines(run), documentedBlock("run", (block) => block.startsWith("codaryn: run started")), "the run's stderr");
    assert.ok(run.stderr.includes(`Run id: ${result.runId}`), "the summary names this run");
    // U-104: of the five protected-material checks that found nothing, only the first is a progress
    // line; the end summary counts all five.
    documented("바뀐 것이 없으면 진행 줄에는 첫 확인만 나오고");
    assert.equal(progressLines(run).filter((line) => line.startsWith("codaryn: protected material check")).length, 1);
    assert.ok(progressLines(run).includes(documented("Protected material checks that found no change: 5")), "the summary counts the checks");

    documented("stdout JSON은 `status` `done`, `reason` `verified`, `exitCode` 0이었다");
    assert.equal(result.status, "done");
    assert.equal(result.reason, "verified");
    assert.equal(run.exitCode, 0);
    documented("`changes`에는 `summary.md`의 생성과 변경 두 건, `usage.repairAttempts`는 1이었다");
    assert.deepEqual(
      result.changes.map((change) => [change.path, change.created]),
      [
        ["summary.md", true],
        ["summary.md", false],
      ],
    );
    assert.equal(result.usage.repairAttempts, 1);
    documented("JSON의 한글은 `\\uXXXX`로 나오며 파싱하면 원래 문자열이다");
    assert.ok([...run.stdout].every((char) => char.charCodeAt(0) < 0x80), "stdout is ASCII only (N-19)");

    const written = readFileSync(summaryPath, "utf8");
    assert.ok(written.includes("## 결정 사항") && written.includes("## 할 일"));
    assert.deepEqual(readFileSync(join(demo.workspace, "notes.md")), demo.original.get("notes.md"), "notes.md is protected and unchanged");
  });

  await t.test("runs: 실행 목록이 문서의 블록과 같다", async () => {
    assert.notEqual(runId, "", "the run step must pass first");
    const run = await demo.cli(["runs", "--workspace", demo.workspace]);
    assert.equal(run.exitCode, 0);
    assertSameLines(progressLines({ ...run, stderr: run.stdout }), documentedBlock("runs", (block) => block.startsWith("run id")), "the runs table");
    assert.ok(run.stdout.includes(runId));
  });

  await t.test("report --run latest: 고른 실행을 stderr에 먼저 보이고, 문서가 인용한 줄이 Markdown에 있다", async () => {
    assert.notEqual(runId, "", "the run step must pass first");
    const markdown = await demo.cli(["report", ...latest]);
    assert.equal(markdown.exitCode, 0);
    assertSameLines(
      progressLines(markdown),
      documentedBlock("report", (block) => block.trim().startsWith("codaryn: Chose the latest run:") && !block.includes("\n  ")),
      "report's stderr",
    );
    assert.ok(markdown.stderr.includes(runId), "the chosen run is this run");
    // The section quotes the report as Markdown renders it: inline code marks are not part of the
    // quote (the report prints "Provider: `scripted` (...)", the section "Provider: scripted (...)").
    const rendered = markdown.stdout.replace(/`/g, "");
    for (const quoted of ["Provider: scripted (scripted model; no API was called)", "Repairs started: 1", "Tool calls: 3 of 8 (denied: 1)"]) {
      assert.ok(rendered.includes(documented(quoted)), `the report lacks ${JSON.stringify(quoted)}`);
    }
    // N-24 (a): the Markdown names a verifier by its number, never by its id; `--json` keeps the id.
    documented("보고서도 검증기를 순번(`verifier 1`)으로 쓰고 id는 `--json`에만 있다");
    assert.match(rendered, /^- verifier 1 \(file_rules\): \*\*pass\*\*$/m);
    assert.ok(!/^- summary \(file_rules\)/m.test(rendered), "the report does not print the verifier id");
    const output = expectReportOutput(await demo.cli(["report", ...latest, "--json"]), runId);
    assert.deepEqual(
      output.journal.lastRound.map((verifier) => [verifier.id, verifier.outcome]),
      [["summary", "pass"]],
    );
    documented("보호 대상 확인 5회와 변경 없음");
    assert.equal(output.journal.integrityChecks.length, 5);
    assert.ok(output.journal.integrityChecks.every((check) => check.changed.length === 0));
    documented("변경 두 건");
    assert.equal(output.journal.changes.length, 2);
  });

  await t.test("revert --dry-run: 문서의 stderr, dryRun JSON, 종료 0, 아무것도 바꾸지 않음", async () => {
    assert.notEqual(runId, "", "the run step must pass first");
    const before = workspaceBytes(demo.workspace);
    const run = await demo.cli(["revert", ...latest, "--dry-run"]);
    const output = expectRevertOutput(run, runId);
    documented("`dryRun:true`가 있어야 미리보기로 읽는다");
    documented("`complete`(0)와 `partial`(3) 모두 미리보기에서도 나올 수 있다");
    assert.equal(output.dryRun, true);
    assert.equal(run.exitCode, 0);
    assertSameLines(progressLines(run), documentedBlock("dry run", (block) => block.includes("Files to revert")), "the dry run's stderr");
    assert.deepEqual(workspaceBytes(demo.workspace), before);
    assert.equal(existsSync(join(demo.workspace, STATE_DIR_NAME, RUNS_DIR_NAME, runId, REVERT_RECORD_FILE_NAME)), false);
  });

  await t.test("revert: summary.md를 지우고 complete, 종료 0, .codaryn은 남는다, 문서의 stderr", async () => {
    assert.notEqual(runId, "", "the run step must pass first");
    documented('`"status":"complete"`, `"reverted":[{"path":"summary.md","action":"deleted"}]`, 종료 0이었다');
    const run = await demo.cli(["revert", ...latest]);
    const output = expectRevertOutput(run, runId);
    assert.equal(output.status, "complete");
    assert.equal(run.exitCode, 0);
    assert.deepEqual(output.reverted, [{ path: "summary.md", action: "deleted" }]);
    assertSameLines(progressLines(run), documentedBlock("revert", (block) => block.includes("Files reverted: 1")), "the revert's stderr");
    assert.deepEqual(workspaceBytes(demo.workspace), demo.original, "the workspace is back to the copied bytes");
    documented("`.codaryn/`의 기록은 남았다");
    assert.ok(existsSync(join(demo.workspace, STATE_DIR_NAME)));
  });

  await t.test("같은 실행을 다시 되돌리면 already_reverted, complete, 종료 0, revertedBefore, 목록에 표시(N-22)", async () => {
    assert.notEqual(runId, "", "the run step must pass first");
    documented("`complete`, 종료 0이고 `skipped[].reason`은 `already_reverted`, 결과에 이전 되돌리기의 시각과 상태(`revertedBefore`)가 붙는다");
    const run = await demo.cli(["revert", ...latest]);
    const output = expectRevertOutput(run, runId);
    assert.equal(output.status, "complete");
    assert.equal(run.exitCode, 0);
    assert.deepEqual(output.reverted, []);
    assert.deepEqual(output.skipped, [{ path: "summary.md", reason: "already_reverted" }]);
    assert.equal(output.revertedBefore?.status, "complete");
    assertSameLines(progressLines(run), documentedBlock("second revert", (block) => block.includes("already_reverted")), "the second revert's stderr");
    assert.deepEqual(workspaceBytes(demo.workspace), demo.original);
    const runs = await demo.cli(["runs", "--workspace", demo.workspace]);
    const row = runs.stdout.split(/\r?\n/).find((line) => line.startsWith(runId)) ?? "";
    assert.ok(row.endsWith(documented("· reverted (complete)")), `the runs row says it was reverted: ${JSON.stringify(row)}`);
  });
});

test("N-E 체험 예시: 과거 기본 설정 경로에서는 두 줄 추가, 새 명시 config 흐름에서는 사용하지 않음", { timeout: 120_000 }, async (t) => {
  const sb = createSandbox(t);
  const user = userConfigLocation(sb);
  const demo = copyDemoInto(sb, user.env);
  const init = await runGuarded(sb, ["init", "--json"], cliEnv({ extra: user.env }));
  assert.equal(init.exitCode, 0, `init: ${init.stdout}`);
  // The section shows the Windows symbol; elsewhere the same line carries the XDG one.
  const symbol = (line: string): string => line.split(DEFAULT_CONFIG_DISPLAY.windows).join(user.display);
  const progressLine = symbol(documented(`codaryn: using the config file in the default location: ${DEFAULT_CONFIG_DISPLAY.windows}`));
  const summaryLine = symbol(documented(`Used the config file in the default location: ${DEFAULT_CONFIG_DISPLAY.windows}`));
  const run = await demo.cli(["run", "--task", demo.task]);
  const lines = progressLines(run);
  assert.ok(lines.includes(progressLine), `the progress line: ${JSON.stringify(lines.slice(0, 3))}`);
  assert.ok(lines.includes(summaryLine), "the summary line");
  documented("`init`의 기본 한도는 이 예시의 한도보다 크므로 실행 결과는 같다");
  assert.equal(expectRunResult(run, "scripted").status, "done");

  const explicit = copyDemoInto(sb, user.env);
  const explicitRun = await explicit.cli(recipe(explicit, 0));
  guideAccepts("demoRun", explicitRun);
  documented("위 블록처럼 `--config`를 명시하면 기본 설정을 쓰지 않으므로 이 두 줄은 나오지 않는다");
  assert.equal(expectRunResult(explicitRun, "scripted").status, "done");
  assert.ok(!progressLines(explicitRun).includes(progressLine), "--config does not load the default config even after init");
  assert.ok(!progressLines(explicitRun).includes(summaryLine));
  const doctor = expectDoctorOutput(await explicit.cli(doctorArgs({ task: explicit.task, config: explicit.config })));
  assert.equal(doctor.exitCode, 0);
  assert.equal(checkOf(doctor, "config_file").status, "ok");
});

test("N-E 체험 예시: 되돌리지 않고 다시 실행하면 첫 write_file이 conflict, changes가 빈 done", { timeout: 120_000 }, async (t) => {
  const demo = copyDemo(t);
  expectRunResult(await demo.cli(["run", "--task", demo.task]), "scripted");
  const afterFirst = workspaceBytes(demo.workspace);

  documented("첫 쓰기가 `conflict`로 거부되고, 이전 파일로 검증이 통과해 `changes`가 빈 `done`이 된 기록이 있다");
  const run = await demo.cli(["run", "--task", demo.task]);
  const result = expectRunResult(run, "scripted");
  const { records } = readRunFiles(demo.workspace, result);
  assert.equal(result.status, "done");
  assert.deepEqual(result.changes, []);
  const writes = records.flatMap((record) => (record.type === "tool_result" && record.result.tool === "write_file" ? [record.result] : []));
  assert.ok(writes.length > 0, "the script calls write_file");
  assert.equal(writes[0]?.ok, false);
  assert.equal(writes[0]?.errorCode, "conflict");
  assert.deepEqual(workspaceBytes(demo.workspace), afterFirst, "the second run changed nothing");
});
