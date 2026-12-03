import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const root=path.resolve(new URL('../',import.meta.url).pathname);
const output=path.join(root,'news-browser-evidence');
fs.mkdirSync(output,{recursive:true});
const sandbox=fs.mkdtempSync(path.join(os.tmpdir(),'coop-live-news-'));
fs.cpSync(path.join(root,'scripts'),path.join(sandbox,'scripts'),{recursive:true});
fs.mkdirSync(path.join(sandbox,'data'));
const dataPath=path.join(sandbox,'data/current-events.json');
const prior=fs.readFileSync(path.join(root,'data/current-events.json'));
const report={head:process.env.GITHUB_SHA||null,mode:'live-official-ingestion',status:'NOT_VERIFIED',items:[]};
try{
 const baseline=JSON.parse(prior.toString('utf8'));
 // Remove hand-seeded entries to prove the fetcher rediscovers each item.
 baseline.latestNews=[];
 baseline.trackingNotices=[];
 baseline.approvalIndex=[];
 fs.writeFileSync(dataPath,JSON.stringify(baseline,null,2)+'\n');
 const run=spawnSync(process.execPath,['scripts/update-current-events.mjs'],{cwd:sandbox,encoding:'utf8',timeout:300000,env:{...process.env,NEWS_PIPELINE_DIAGNOSTICS:'1',NEWS_DIAGNOSTIC_IDS:'official-4944,official-4941,official-4946'}});
 report.stdout=run.stdout?.slice(-12000);report.stderr=run.stderr?.slice(-3000);
 const diagnostic=(run.stdout||'').split('\n').find(line=>line.startsWith('NEWS_PIPELINE_DIAGNOSTICS '));
 if(diagnostic){try{report.pipeline=JSON.parse(diagnostic.slice('NEWS_PIPELINE_DIAGNOSTICS '.length));}catch{report.pipelineRaw=diagnostic.slice(0,3000);}}

 const stages=(run.stdout||'').split('\n').find(line=>line.startsWith('NEWS_PIPELINE_STAGES '));
 if(stages)report.stages=JSON.parse(stages.slice('NEWS_PIPELINE_STAGES '.length));
 const approvalDiscovery=(run.stdout||'').split('\n').find(line=>line.startsWith('APPROVAL_CANDIDATE_DIAGNOSTICS '));
 if(approvalDiscovery)report.approvalDiscovery=JSON.parse(approvalDiscovery.slice('APPROVAL_CANDIDATE_DIAGNOSTICS '.length));
 assert.equal(run.status,0,'official ingestion process failed');
 const fresh=JSON.parse(fs.readFileSync(dataPath,'utf8'));
 assert.ok(fresh.sourceHealth?.notices==='ok','official notices source unavailable');
 const expected=new Map([['official-4944','2026-10-21T09:18:07.000Z'],['official-4941','2026-10-14T02:14:23.000Z']]);
 const rows=fresh.latestNews||[];
 const discovered=new Map((report.pipeline?.focusAfterDedup||[]).map(x=>[x.id,x]));
 for(const [id,date] of expected){
  const item=rows.find(x=>x.id===id);
  const candidate=discovered.get(id);
  assert.ok(candidate,'official source not discovered: '+id);
  assert.equal(candidate.publishedAt,date,'official publication timestamp mismatch: '+id);
  if(item){
   assert.equal(item.publishedAt,date);
   assert.equal(item.sourceState,'DIRECT_VERIFIED');
   report.items.push({id,date,source:item.directSourceUrl,visibility:'latestNews'});
  }else{
   assert.equal(rows.length,5,'source disappeared before latestNews reached display capacity: '+id);
   assert.ok(rows.every(x=>Date.parse(x.publishedAt)>Date.parse(date)),'newer-than-excluded invariant violated: '+id);
   report.items.push({id,date,source:candidate.url,visibility:'discovered-but-outside-five-newest'});
  }
 }
 assert.ok(report.approvalDiscovery?.targetIndex>=0&&report.approvalDiscovery.targetIndex<120,'official loan approval 4946 must be discovered within the bounded cold-start batch');
 assert.equal(report.approvalDiscovery.target?.source,'official-loan','approval candidate must originate from the official loan index');
 const approval=fresh.approvalIndex?.find(x=>x.id==='official-4946');
 assert.ok(approval,'official loan approval 4946 not ingested into approvalIndex');
 assert.equal(approval.source,'official-loan');
 assert.equal(approval.category,'ordinary-loan');
 assert.equal(approval.sourceState,'DIRECT_VERIFIED');
 assert.equal(approval.cutOffDate,'2026-10-15','approval cut-off');
 assert.equal(approval.transferDate,'2026-10-30','scheduled transfer date');
 assert.equal(approval.firstInstallmentMonth,'2026-11-01','first installment month');
 assert.ok(approval.documentUrl?.startsWith('https://drive.google.com/'),'original member document link');
 assert.equal(approval.rulePromotion,false,'approval announcement must never promote loan rules');
 assert.equal(approval.directSourceUrl,approval.url,'direct official detail URL');
 assert.equal(approval.sourceHttpStatus,200,'official page HTTP response');
 assert.match(approval.sourceContentType,/text\/html/i,'official page content type');
 assert.match(approval.sourceContentSha256,/^[a-f0-9]{64}$/,'SHA-256 of exact official HTML response bytes');
 assert.ok(Number.isFinite(Date.parse(approval.retrievedAt)),'retrieved timestamp');
 assert.ok(Date.now()-Date.parse(approval.retrievedAt)<5*60*1000,'cold-start retrieval must be fresh');
 assert.equal(approval.lastCheckedAt,approval.retrievedAt,'last checked must bind to retrieval time');
 report.items.push({id:approval.id,category:approval.category,source:approval.directSourceUrl,httpStatus:approval.sourceHttpStatus,contentType:approval.sourceContentType,contentSha256:approval.sourceContentSha256,retrievedAt:approval.retrievedAt,visibility:'approvalIndex'});
 assert.ok(rows.every((x,i)=>i===0||Date.parse(rows[i-1].publishedAt)>=Date.parse(x.publishedAt)),'not chronologically ordered');
 assert.ok(rows.every(x=>Number.isFinite(Date.parse(x.publishedAt))&&Date.now()-Date.parse(x.publishedAt)<=30*86400000&&(!x.expiresAt||Date.parse(x.expiresAt)>Date.now())),'stale/undated/expired item');
 fs.writeFileSync(path.join(output,'live-current-events.json'),JSON.stringify(fresh,null,2)+'\n');
 report.status='PASS';
 console.log('LIVE_OFFICIAL_NEWS_INGESTION PASS',JSON.stringify(report.items));
}catch(e){report.status='FAIL';report.error=String(e);console.error('LIVE_OFFICIAL_NEWS_INGESTION FAIL',e);process.exitCode=1;}
finally{fs.writeFileSync(path.join(output,'live-ingestion-report.json'),JSON.stringify(report,null,2));fs.rmSync(sandbox,{recursive:true,force:true});}
