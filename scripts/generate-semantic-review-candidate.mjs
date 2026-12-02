// Candidate only: never edits the independently approved report or asserts acceptance.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {loadMemberEngine} from '../tests/helpers/load-member-engine.mjs';
import {installReviewedFixtureClock,REVIEWED_FIXTURE_TIME} from '../tests/helpers/reviewed-fixture-clock.mjs';
if(process.env.MEMBER_APP_URL||process.env.MEMBER_MONITOR_FILE||process.env.QA_HTML)throw Error('Candidate uses checked-in historical fixtures only');
const restore=installReviewedFixtureClock();
try{
 const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url));
 const blob=b=>createHash('sha1').update(Buffer.from('blob '+b.length+'\\0'.replace('\\0','\0'))).update(b).digest('hex');
 const prior=JSON.parse(read('docs/quality/semantic-full-answer-review-110-20261024.json'));
 const html=read('index.html'),monitor=read('data/official-source-monitor.json');
 if(prior.rows.length!==110)throw Error('Expected 110 independently reviewed questions');
 const rows=[];
 for(const monitored of [false,true]){
  const app=loadMemberEngine();if(monitored)app.applySourceMonitor(JSON.parse(monitor));let state,domain;
  for(const row of prior.rows){if(domain!==row.domain){domain=row.domain;state=undefined;}
   const t=app.conversationTurn(row.question,state,{continuation:row.turn>1});state=t.state;
   const expected=monitored?(row.monitorVariants?.[0]||row):row;
   const sourceRefs=(t.result.sources||[]).map(x=>({title:x.title,url:x.url}));
   const changes={answer:t.result.answer!==expected.answerFull,sources:JSON.stringify(sourceRefs)!==JSON.stringify(expected.sourceRefs)};
   rows.push({monitored,domain,turn:row.turn,question:row.question,previousAnswer:expected.answerFull,answer:t.result.answer,previousSources:expected.sourceRefs,sourceRefs,actions:t.result.actions,topic:state?.topic,decision:t.result.decision,changes,reviewAccepted:false,reviewStatus:'PENDING_HUMAN_REVIEW'});
  }
 }
 fs.mkdirSync('review-evidence',{recursive:true});fs.writeFileSync('review-evidence/semantic-110-candidate.json',JSON.stringify({status:'PENDING_HUMAN_REVIEW',fixtureTime:REVIEWED_FIXTURE_TIME,runtimeIndexBlobSHA:blob(html),previousRuntimeIndexBlobSHA:prior.runtimeIndexBlobSHA,sourceMonitorBlobSHA:blob(monitor),rows,changed:rows.filter(r=>r.changes.answer||r.changes.sources).length},null,2));
 const changed=rows.filter(r=>r.changes.answer||r.changes.sources);
 console.log('SEMANTIC_CANDIDATE_SUMMARY',JSON.stringify({observations:rows.length,runtimeIndexBlobSHA:blob(html),previousRuntimeIndexBlobSHA:prior.runtimeIndexBlobSHA,sourceMonitorBlobSHA:blob(monitor),answerOrSourceDifferences:changed.length,changedRows:changed.map(r=>({monitored:r.monitored,domain:r.domain,turn:r.turn,question:r.question,changes:r.changes}))}));
 console.log('SEMANTIC_CANDIDATE',rows.length,'observations; human approval required');
}finally{restore();}
