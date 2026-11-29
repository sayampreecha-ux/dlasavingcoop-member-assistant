// Explicit allowlist of checked-in historical suites. No browser or live jobs use this clock.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export const historicalSuites=new Set([
  "tests/debt-specific-loans-2569.mjs",
  "tests/deposit-navigation.mjs",
  "tests/direct-source.mjs",
  "tests/e2e-member-answer-engine.mjs",
  "tests/education-disaster-services.mjs",
  "tests/evidence-answer-quality.mjs",
  "tests/final-acceptance-conversation.mjs",
  "tests/four-gates-evidence-regression.mjs",
  "tests/full-conversation-continuity-diagnostic.mjs",
  "tests/full-conversation-semantic-acceptance.mjs",
  "tests/legacy-line-69-runtime.mjs",
  "tests/leisure-loan-acceptance.mjs",
  "tests/leisure-source-specific-gate.mjs",
  "tests/loan-eligibility-t07-t09.mjs",
  "tests/loan-product-scope-20261024.mjs",
  "tests/loan-scenarios.mjs",
  "tests/loan-spoken-installments.mjs",
  "tests/mass-member-routing-regression.mjs",
  "tests/member-language-qa.mjs",
  "tests/member-language-quality.mjs",
  "tests/member-real-questions.mjs",
  "tests/membership-primary-form-20261025.mjs",
  "tests/no-api-loan-phase1.mjs",
  "tests/openchat-gold-regression.mjs",
  "tests/ordinary-answer-first-100.mjs",
  "tests/real-member-simulation.mjs",
  "tests/realistic-member-journey.mjs",
  "tests/reviewed-index-metadata.mjs",
  "tests/scholarship-answers-2569.mjs",
  "tests/scholarship-direct-source.mjs",
  "tests/scoped-conversation-routing-20261024.mjs",
  "tests/scoped-procedure-and-notice-20261024.mjs",
  "tests/semantic-110-review-contract.mjs",
  "tests/share-backed-loan-2569.mjs",
  "tests/share-five-evidence-gate.mjs",
  "tests/share-member-acceptance.mjs",
  "tests/share-navigation.mjs",
  "tests/special-deposit-acceptance.mjs",
  "tests/special-deposit-authority.mjs",
  "tests/special-deposit-mass-acceptance.mjs",
  "tests/special-deposit-release.mjs",
  "tests/verified-product-coverage.mjs",
  "tests/welfare-complete-menu.mjs",
  "tests/official-freshness.mjs",
  "tests/live-monitor-member-journey.mjs",
  "tests/production-member-concerns-20261023.mjs"
]);
export function runHistoricalSuite(script,args=[],options={}){
 const fixture=historicalSuites.has(script)&&!process.env.MEMBER_MONITOR_FILE&&!process.env.QA_HTML&&!process.env.MEMBER_APP_URL;
 const preload=fileURLToPath(new URL('./historical-fixture-preload.mjs',import.meta.url));
 return spawnSync(process.execPath,[...(fixture?['--import',preload]:[]),script,...args],options);
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [script,...args]=process.argv.slice(2);if(!historicalSuites.has(script))throw Error('Not a reviewed historical suite: '+script);
 const r=runHistoricalSuite(script,args,{stdio:'inherit'});if(r.error)throw r.error;process.exitCode=r.status??1;
}
