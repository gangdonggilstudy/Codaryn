import {gatewayPlaces, maskAndHide} from "../../../src/app/input/text-safety.js";
import assert from "node:assert/strict";
import { appendFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { createCodarynApp, listRunEventsIn } from "../../../src/app/index.js";
import { createPrivacyGateway } from "../../../src/privacy/index.js";
import { setupRun, appEnvironment, taskRequest, readJournal, runDir } from "./support.js";
const KEY = ["Qz1w7jt6v", "Rt0", "n59hdm"].join("");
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

for (const [name, separator] of [['LF','\n'],['CRLF','\r\n'],['TAB','\t'],['ZWSP','\u200b']]) {
 test('held-key direct ' + name,()=>{
  const gate=createPrivacyGateway({secrets:['Rt0']});
  const raw=KEY.slice(0,8)+separator+KEY.slice(8);const masked=gate.mask(raw);assert.ok(masked.ok);
  assert.equal(maskAndHide(masked.text,gatewayPlaces(gate),[KEY]),'[key]');
 });
 test('held-key records ' + name,async()=>{
  const {out,seq}=await page(JSON.stringify({token:KEY.slice(0,8)+separator+KEY.slice(8)}),['Rt0']);
  const row=out.records.find(r=>r.seq===seq) as unknown as {argsJson:string; result:{content:string}};assert.ok(row);
  for(const field of [row.argsJson,row.result.content]) {
   const value=JSON.parse(field).token as string;
   assert.equal(value,'[key]');assert.equal(value.replaceAll('[key]','').length,0,'no original character, including isolated single units');
  }
 });
}
test('held-key unchanged ordinary and unregistered text',()=>{
 const gate=createPrivacyGateway({secrets:['Rt0']});const masked=gate.mask(KEY);assert.ok(masked.ok);assert.equal(maskAndHide(masked.text,gatewayPlaces(gate),[KEY]),'[key]');
 assert.equal(maskAndHide('ordinary text',gatewayPlaces(gate),[KEY]),'ordinary text');
 assert.equal(maskAndHide(KEY,gatewayPlaces(createPrivacyGateway({secrets:[]})),[KEY]),'[key]');
});
test('held-key empty normalized form terminates',()=>{
 const gate=createPrivacyGateway({secrets:[]});assert.equal(maskAndHide('ordinary',gatewayPlaces(gate),['\n'.repeat(18)]),'ordinary');
});
test('held-key normalizes the key form too',()=>{
 const gate=createPrivacyGateway({secrets:['Rt0']});const masked=gate.mask(KEY);assert.ok(masked.ok);
 assert.equal(maskAndHide(masked.text,gatewayPlaces(gate),[KEY.slice(0,8)+'\t'+KEY.slice(8)]),'[key]');
});
