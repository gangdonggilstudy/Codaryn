import assert from "node:assert/strict";
import { appendFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { createCodarynApp, listRunEventsIn } from "../../../src/app/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { setupRun, appEnvironment, taskRequest, readJournal, runDir } from "./support.js";
const KEY = ["Zq8wAb3d", "Ef6hJ9Lm"].join("");
async function page(content: string, secrets: string[], fail = false) {
  const base = await setupRun({}, {}, [{text:"done"}]);
  const app = createCodarynApp(await appEnvironment(base));
  const started = await app.startRun(taskRequest(base)); assert.ok(started.ok); await started.handle.done;
  const seq = (await readJournal(base, started.handle.runId)).length + 1;
  const record = {runId:started.handle.runId, seq, at:"2026-11-01T12:00:00.000Z", type:"tool_result", argsJson:content, result:{callId:"made-call",tool:"read_file",ok:true,content}};
  await appendFile(path.join(runDir(base,started.handle.runId),"journal.jsonl"), JSON.stringify(record)+"\n");
  const privacy = createPrivacyGateway({secrets});
  const gate = fail ? {...privacy, mask: (text: string) => text === "fail-inside" ? {ok:false as const,code:"internal_error" as const} : privacy.mask(text)} : privacy;
  const out = await listRunEventsIn({workspaceRoot:path.join(base,"work"),privacy:gate as typeof privacy,keys:[KEY]},started.handle.runId,0,1000,null);
  assert.ok(out.ok); return {out:out.output, seq};
}
test("XO-3: valid JSON is parsed before a newly registered quote-bearing value breaks syntax", async () => {
  const raw=JSON.stringify({token:KEY.slice(0,8)+"\n"+KEY.slice(8)});
  const {out,seq}=await page(raw,['"token":']);
  const record=out.records.find(r=>r.seq===seq); assert.equal(record, undefined); assert.ok(out.skipped > 0);
});
test("XO-3: argsJson and nested content use the same order", async () => {
  const raw=JSON.stringify({inner:JSON.stringify({token:KEY.slice(0,8)+"\n"+KEY.slice(8)})});
  const {out,seq}=await page(raw,['"inner":']); assert.ok(!out.records.some(r=>r.seq===seq)); assert.ok(out.skipped > 0);
});
test("XO-3: malformed JSON remains ordinary text",async()=>{const {out,seq}=await page('{not JSON: harmless',[]);assert.ok(JSON.stringify(out.records.find(r=>r.seq===seq)).includes('harmless'));});
test("XO-3: valid JSON whose decoded strings cannot be masked is skipped",async()=>{const {out,seq}=await page(JSON.stringify({token:"fail-inside"}),[],true);assert.ok(!out.records.some(r=>r.seq===seq));assert.ok(out.skipped>0);});

test("XO-3: a fourth nested JSON text keeps the existing depth limit",async()=>{let raw=JSON.stringify({token:KEY.slice(0,8)+"\n"+KEY.slice(8)});for(let i=0;i<3;i++)raw=JSON.stringify({inner:raw});const {out,seq}=await page(raw,[]);assert.ok(out.records.some(r=>r.seq===seq));});
test("XO-3: ordinary valid JSON stays valid with the existing compact rendering",async()=>{const {out,seq}=await page(' { "token" : "ordinary" } ',[]);const row=out.records.find(r=>r.seq===seq);assert.ok(row);assert.ok(JSON.stringify(row).includes('ordinary'));});

test("XO-3: a registered value across two strings and their separator is never exempt",async()=>{
 const secret=['"madeLeft', '\",\"', 'madeRight'].join('');
 const {out,seq}=await page(JSON.stringify(['madeLeft','madeRight']),[secret]);
 assert.ok(!out.records.some(r=>r.seq===seq)); assert.ok(out.skipped>0); assert.ok(!JSON.stringify(out.records).includes(secret));
});
