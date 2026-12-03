import assert from 'node:assert/strict';
import fs from 'node:fs';
import F from '../scripts/official-freshness.js';
const r=JSON.parse(fs.readFileSync(new URL('../data/official-source-registry.json',import.meta.url),'utf8'));
const check=new Date(Math.min(...r.monitors.map(m=>Date.parse(m.lastSuccessfulCheck))));
const stale=new Date(check.getTime()+(r.policy.maxIndexAgeHours+1)*3600000);
assert.equal(F.gate(r,'กู้สามัญ',{now:stale}).allowed,false,'expired evidence must stay locked');
assert.equal(F.gate(r,'กู้สามัญ',{now:stale}).reason,'STALE_SOURCE');
assert.equal(F.gate(r,'ยอดหุ้นของผม',{now:stale,personal:true}).allowed,true);
console.log('PASS: stale-source boundary and private handoff');

const baseScopeRegistry={...r,documents:r.documents.filter(d=>d.id!=='doc-a026f3761886f3c5706d')};
const pendingDoc=(id,title)=>({id,title,affects:['welfare'],status:'PENDING',mayAffectRules:true,originalUrl:'https://drive.google.com/file/d/'+id+'/view',officialIndexUrl:'https://dlasavingcoop.com/show.php?No=2700',linkVerified:true,pendingReason:'NEW_OFFICIAL_DOCUMENT'});
const childbirthPending={...baseScopeRegistry,documents:[...baseScopeRegistry.documents,pendingDoc('pending-childbirth','หลักเกณฑ์สวัสดิการเพื่อการคลอดบุตร')]};
assert.equal(F.gate(childbirthPending,'สวัสดิการคลอดบุตร',{now:check}).allowed,false,'childbirth criteria must lock childbirth');
assert.equal(F.gate(childbirthPending,'สวัสดิการเพื่อการสมรส',{now:check}).allowed,true,'childbirth criteria must not lock marriage');
const marriagePending={...baseScopeRegistry,documents:[...baseScopeRegistry.documents,pendingDoc('pending-marriage','หลักเกณฑ์สวัสดิการเพื่อการสมรส')]};
assert.equal(F.gate(marriagePending,'สวัสดิการเพื่อการสมรส',{now:check}).allowed,false,'marriage criteria must lock marriage');
assert.equal(F.gate(marriagePending,'สวัสดิการคลอดบุตร',{now:check}).allowed,true,'marriage criteria must not lock childbirth');
const generalFormPending={...baseScopeRegistry,documents:[...baseScopeRegistry.documents,pendingDoc('pending-general-form','แบบฟอร์มขอรับเงินสวัสดิการต่างๆ และเงินสงเคราะห์สมาชิก')]};
assert.equal(F.gate(generalFormPending,'สวัสดิการคลอดบุตรได้เท่าไร',{now:check}).allowed,true,'general forms must not lock entitlement amount');
assert.equal(F.gate(generalFormPending,'สวัสดิการคลอดบุตรใช้เอกสารอะไร',{now:check}).allowed,false,'general forms may lock document checklist until verified');

