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
  assert.equal(selected.result.intent,'welfare_topic_navigation',label);
  assert.equal(selected.result.decision,'NAVIGATION_ONLY',label);
  assert.equal(selected.result.requiredFact,'welfareKind',label);
  assert.match(selected.result.answer,new RegExp(label));
  assert.ok(selected.result.followups.some(x=>x.includes('มีสิทธิ')));
  assert.ok(selected.result.actions.some(x=>x[1]&&x[1].includes('No=775'))||selected.result.actions.some(x=>x[1]&&x[1].includes('1V7w5-')),label);
  const follow=app.conversationTurn(label+' มีสิทธิหรือไม่',selected.state,{continuation:true});
  assert.ok(follow.result.answer.length>40,label+' eligibility follow-up must answer or evidence-lock');
  assert.ok(['EVIDENCE_LOCK','NEED_INFO','VERIFIED_RULE','NEED_RULE_EXTRACTION'].includes(follow.result.decision)||String(follow.result.intent||'').startsWith('welfare_'),label+' must remain in welfare decision path');
  assert.doesNotMatch(follow.result.answer,/เงินกู้ประเภทไหน|ต้องการสอบถามเงินกู้/,label+' wrong domain');
 }
 const scholarship=app.conversationTurn('ทุนการศึกษาบุตร',t.state,{continuation:true}).result;
 assert.ok(/scholarship|ทุน|การศึกษา/.test((scholarship.intent||'')+' '+(scholarship.answer||'')),'scholarship shortcut retained');
}
assert.ok(/^funeral/.test(app.answer('ฌาปนกิจสมัครอย่างไร').intent));
console.log('WELFARE MENU: 8 navigable categories + scholarship shortcut; pending monitor cannot block navigation; eligibility remains governed');
