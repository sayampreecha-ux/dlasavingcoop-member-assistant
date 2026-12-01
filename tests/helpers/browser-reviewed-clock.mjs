import {REVIEWED_FIXTURE_TIME} from './reviewed-fixture-clock.mjs';
// Only explicit local historical acceptance tests may use this helper.
export async function setLocalReviewedClock(page,url,{monitor='official-source-registry.json'}={}){
 if(process.env.MEMBER_APP_URL||process.env.CONTINUITY_BASE_URL||process.env.QA_HTML||process.env.MEMBER_MONITOR_FILE)return;
 const u=new URL(url);if(u.protocol!=='http:'||u.hostname!=='127.0.0.1')return;
 // Historical fixture only; page-level failure/change routes retain precedence.
 await page.context().route('**/official-source-monitor.json',async route=>{
  const origin=new URL(route.request().url()).origin;
  if(origin!==u.origin&&origin!=='https://raw.githubusercontent.com')return route.fallback();
  await route.fulfill({path:new URL('../../data/'+monitor,import.meta.url).pathname,contentType:'application/json',headers:{'access-control-allow-origin':u.origin}});
 });
 await page.clock.setFixedTime(new Date(REVIEWED_FIXTURE_TIME));
 console.log('LOCAL_HISTORICAL_BROWSER_CLOCK',REVIEWED_FIXTURE_TIME);
}
