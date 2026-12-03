import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {runHistoricalSuite,historicalSuites} from '../tests/helpers/run-historical-suite.mjs';
const root=new URL('../',import.meta.url),tests=fs.readdirSync(new URL('../tests/',import.meta.url)).filter(x=>/\.(?:mjs|cjs)$/.test(x)).sort();
const results=[];
const candidate=spawnSync(process.execPath,['scripts/generate-semantic-review-candidate.mjs'],{cwd:fileURLToPath(root),stdio:'inherit'});
results.push({script:'scripts/generate-semantic-review-candidate.mjs',fixture:true,status:candidate.status,signal:candidate.signal,error:candidate.error?.message,passed:!candidate.error&&candidate.status===0});
console.log('RELEASE_SUITE_RESULT',JSON.stringify(results.at(-1)));
for(const [script,args]of [['scripts/sync-rule-authority.mjs',['--check']],['scripts/sync-official-runtime.mjs',['--check']],['scripts/sync-service-evidence.mjs',['--check']],...tests.map(x=>['tests/'+x,[]])]){
 const result=runHistoricalSuite(script,args,{cwd:root,stdio:'inherit'});
 const passed=!result.error&&result.status===0;
 results.push({script,fixture:historicalSuites.has(script)&&!process.env.MEMBER_MONITOR_FILE&&!process.env.QA_HTML&&!process.env.MEMBER_APP_URL,status:result.status,signal:result.signal,error:result.error?.message,passed});
 console.log('RELEASE_SUITE_RESULT',JSON.stringify(results.at(-1)));
}
const failures=results.filter(x=>!x.passed);
console.log('RELEASE_GATE_SUMMARY',JSON.stringify({total:results.length,failed:failures.length,failures}));
if(process.env.RELEASE_REPORT_PATH)fs.writeFileSync(process.env.RELEASE_REPORT_PATH,JSON.stringify({results,failures},null,2));
if(failures.length)process.exitCode=1;
else console.log('RELEASE GATE: '+tests.length+' suites passed; none skipped');
