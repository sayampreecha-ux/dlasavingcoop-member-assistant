import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {historicalSuites,runHistoricalSuite} from './helpers/run-historical-suite.mjs';
const before=Date.now();
assert.ok(!historicalSuites.has('tests/stale-evidence-boundary.mjs'));
assert.ok(historicalSuites.has('tests/live-monitor-member-journey.mjs'));
assert.ok(historicalSuites.has('tests/production-member-concerns-20261023.mjs'));
const r=runHistoricalSuite('tests/stale-evidence-boundary.mjs',[],{encoding:'utf8'});
assert.equal(r.status,0,r.stderr);assert.doesNotMatch(r.stdout,/HISTORICAL_FIXTURE_CLOCK/);
assert.ok(Date.now()>=before,'parent clock must remain real');
console.log('PASS historical clock isolation and stale evidence boundary');

for(const key of ['MEMBER_MONITOR_FILE','QA_HTML','MEMBER_APP_URL']){
 const p=spawnSync(process.execPath,['--import','./tests/helpers/historical-fixture-preload.mjs','-e','throw Error("must not run")'],{env:{...process.env,[key]:'external'},encoding:'utf8'});
 assert.notEqual(p.status,0);assert.match(p.stderr,/Historical clock forbidden with external evidence/);
}
