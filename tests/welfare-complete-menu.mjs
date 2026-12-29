import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadMemberEngine} from './helpers/load-member-engine.mjs';
const app=loadMemberEngine();
// Apply the same published monitor snapshot used by the runtime so pending welfare
// documents are present while public navigation is exercised.
const monitor=JSON.parse(fs.readFileSync(new URL('../data/official-source-monitor.json',import.meta.url),'utf8'));
app.applySourceMonitor(monitor);
const choices=[
 ['สวัสดิการเพื่อการคลอดบุตร','welfare_childbirth'],
 ['สวัสดิการเพื่อการสมรส','welfare_marriage'],
 ['สวัสดิการเพื่อการศาสนา','welfare_religion'],
 ['สวัสดิการเพื่อการสำเร็จการศึกษา','welfare_graduation'],
 ['สวัสดิการบำเหน็จสมาชิก','welfare_gratuity'],
 ['เงินสงเคราะห์กรณีสมาชิกถึงแก่กรรม','welfare_member_death'],
 ['เงินสงเคราะห์กรณีบุคคลในครอบครัวถึงแก่กรรม','welfare_family_death'],
 ['เงินสงเคราะห์กรณีผู้ประสบภัย','welfare_disaster']
];
for(const q of ['สวัสดิการ','สวัสดิการมีกี่ประเภท','สวัสดิการมีกี่แบบ']){
 const t=app.conversationTurn(q);
 assert.equal(t.result.intent,'welfare_all',q);
 assert.equal(t.result.decision,'NAVIGATION_ONLY',q);
 assert.deepEqual(Array.from(t.result.followups),[...choices.map(x=>x[0]),'ทุนการศึกษาบุตร']);
 assert.match(t.result.answer,/8 ประเภท|8/);
 assert.ok(!t.result.actions.some(x=>/ฌาปนกิจ/.test(x[0])));
 for(const [label] of choices){
  const selected=app.conversationTurn(label,t.state,{continuation:true});
  assert.ok(String(selected.result.intent||'').startsWith('welfare_')||selected.result.decision==='EVIDENCE_LOCK',label+' must enter the welfare answer path');
  assert.notEqual(selected.result.decision,'NAVIGATION_ONLY',label+' must not return another navigation-only response');
  assert.match(selected.result.answer,new RegExp(label),label+' topic must remain visible');
  assert.ok((selected.result.sources||[]).length>0,label+' must retain official source evidence');
  if(selected.result.decision==='NEED_INFO'){
   assert.ok(selected.result.flowId,label+' follow-up must preserve welfare flow context');
   const follow=app.conversationTurn('สมาชิกสามัญ',selected.state,{continuation:true});
   assert.equal(follow.result.flowId,selected.result.flowId,label+' follow-up flow must remain unchanged');
   assert.match(follow.result.answer,new RegExp(label),label+' follow-up must retain selected topic');
  }
  assert.doesNotMatch(selected.result.answer,/เงินกู้ประเภทไหน|ต้องการสอบถามเงินกู้/,label+' wrong domain');
 }
 const scholarship=app.conversationTurn('ทุนการศึกษาบุตร',t.state,{continuation:true}).result;
 assert.ok(/scholarship|ทุน|การศึกษา/.test((scholarship.intent||'')+' '+(scholarship.answer||'')),'scholarship shortcut retained');
}
assert.ok(/^funeral/.test(app.answer('ฌาปนกิจสมัครอย่างไร').intent));
console.log('WELFARE MENU: 8 navigable categories + scholarship shortcut; pending monitor cannot block navigation; eligibility remains governed');
