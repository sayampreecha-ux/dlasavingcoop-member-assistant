import {setLocalReviewedClock} from '../tests/helpers/browser-reviewed-clock.mjs';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(new URL('../',import.meta.url).pathname);
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;let file=path.resolve(root,'.'+pathname);if(file===root)file=path.join(root,'index.html');if(!file.startsWith(root+'/')){res.writeHead(403);return res.end();}try{res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.json')?'application/json':'text/javascript');res.end(fs.readFileSync(file));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const localUrl='http://127.0.0.1:'+server.address().port;
let browser;const rows=[],fullRows=[],selectedRows=[],crossRows=[];
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of [390,430,1365,1920]){
  const page=await browser.newPage({viewport:{width,height:900}});
  await setLocalReviewedClock(page,localUrl);await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'domcontentloaded'});
  const scripted=[
   ['เงินกู้สามัญกู้ได้ไหม',null],
   ['คุณสมบัติอะไรบ้าง',null],
   ['วงเงินสูงสุดเท่าไร',null],
   ['ผ่อนได้กี่งวด',/240[ ]*งวด/],
   ['สวัสดิการคลอดบุตร',null],
   ['ได้รับเท่าไร',/กำลังยืนยัน|ยังตรวจสอบ|ยังยืนยัน/],
   ['ทุนการศึกษาบุตรสมาชิก',null],
   ['ได้ทุนเท่าไร',/ทุน|การศึกษา|เกณฑ์|ประกาศ/],
   ['การส่งหุ้นรายเดือน',null],
   ['ใช้เอกสารอะไร',/หุ้น/],
   ['สมัครสมาชิกสหกรณ์',null],
   ['คุณสมบัติอะไรบ้าง',/สมาชิก/],
   ['สมาคมฌาปนกิจสงเคราะห์',null],
   ['สมัครอย่างไร',/ฌาปนกิจ/],
   ['ใช้เอกสารอะไร',/ฌาปนกิจ/],
   ['ลาออกได้ไหม',null],
   ['ถ้ามีหนี้อยู่ทำอย่างไร',/หนี้|ภาระค้ำประกัน/],
  ];
  for(const [question,expected] of scripted){
   await page.locator('#q').fill(question);
   await page.locator('#form').evaluate(el=>el.requestSubmit());
   const answer=await page.locator('#out .body').innerText();
   assert.ok(answer.trim(),question+' empty');
   if(expected)assert.match(answer,expected,question);
   assert.doesNotMatch(answer,/เป็นเงินกู้ประเภทไหนครับ/,question+' misrouted to loan');
   rows.push({width,question,answer:answer.slice(0,180),status:'PASS'});
  }
  await page.close();
  // Preserve the original34 UI assertions, then exercise all110 reviewed turns.
  const reviewed=JSON.parse(fs.readFileSync(path.join(root,'docs/quality/semantic-full-answer-review-110-20261024.json'),'utf8'));
  const norm=s=>s.replace(/\s+/g,' ').trim();
  let reviewPage,domain;
  for(const row of reviewed.rows){
   if(domain!==row.domain){
    if(reviewPage)await reviewPage.close();
    reviewPage=await browser.newPage({viewport:{width,height:900}});domain=row.domain;
    await setLocalReviewedClock(reviewPage,localUrl,{monitor:'official-source-monitor.json'});await reviewPage.goto(process.env.CONTINUITY_BASE_URL||'http://127.0.0.1:'+server.address().port,{waitUntil:'domcontentloaded'});
    await reviewPage.waitForFunction(()=>typeof sourceMonitorFetchedAt!=='undefined'&&sourceMonitorFetchedAt>0,{},{timeout:12000});
   }
   await reviewPage.locator('#q').fill(row.question);
   await reviewPage.locator('#form').evaluate(el=>el.requestSubmit());
   const actual=await reviewPage.locator('#out .body').innerText();
   if(domain==='notices'){
    // Real UI may load the live official announcement index; offline VM does not.
    assert.match(actual,/ประกาศ|อนุมัติ|เอกสาร|สินเชื่อ|สถานะ/,domain+'/'+row.turn);
    assert.doesNotMatch(actual,/คุณได้รับอนุมัติแล้ว|โอนให้คุณแล้ว/);
   }
   const childbirthEvidenceLocked=domain==='welfare'&&(row.topic==='welfare:childbirth'||/คลอดบุตร|คลอดลูก/.test(row.question)||String(row.intent||'').includes('childbirth'));
   if(childbirthEvidenceLocked){
    if(row.intent==='scoped_application_tracking_handoff'){
     assert.match(actual,/ติดตามคำขอสวัสดิการคลอดบุตร/,domain+'/'+row.turn+' tracking handoff missing');
     assert.ok(await reviewPage.locator('#out a[href*="contact"]').count(),domain+'/'+row.turn+' official contact link missing');
    }else{
     assert.match(actual,/ยังตรวจสอบ|ยังอยู่ระหว่างตรวจสอบ|ยังยืนยัน|กำลังยืนยัน|ยังไม่พอ|ยังต้องตรวจ|ต้องให้ฝ่ายสวัสดิการยืนยัน/,domain+'/'+row.turn+' childbirth evidence lock missing');
     assert.doesNotMatch(actual,/1,000 บาท|120 วัน|ไม่เกิน 3 คน/,domain+'/'+row.turn+' unsupported legacy childbirth rule');
     assert.ok(await reviewPage.locator('#out a[href*="No=2700"]').count(),domain+'/'+row.turn+' current official welfare index missing');
    }
   }else{
    const accepted=[row.answerFull,...(row.monitorVariants||[]).map(x=>x.answerFull)];
    assert.ok(accepted.some(expected=>norm(actual).includes(norm(expected))),domain+'/'+row.turn+' FULL visible answer mismatch: '+actual);
   }
   assert.ok(await reviewPage.locator('#out a').count(),domain+'/'+row.turn+' official links missing');
   assert.ok(await reviewPage.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),domain+'/'+row.turn+' horizontal overflow');
   fullRows.push({width,domain,turn:row.turn,question:row.question,actualAnswer:actual,semanticDisposition:childbirthEvidenceLocked?'EVIDENCE_LOCK':row.status,status:'PASS'});
  }
  await reviewPage.close();
  // Separate live-index path: all9 selected-notice follow-ups retain the round.
  const noticePage=await browser.newPage({viewport:{width,height:900}});
  await noticePage.goto(process.env.CONTINUITY_BASE_URL||'http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
  await noticePage.locator('#q').fill('ประกาศผลอนุมัติเงินกู้สามัญล่าสุด');
  await noticePage.locator('#form').evaluate(el=>el.requestSubmit());
  const latestOrdinaryUrl=await noticePage.evaluate(async()=>{
   const response=await fetch('./data/current-events.json');
   if(!response.ok)throw Error('Official approval feed HTTP '+response.status);
   const feed=await response.json();
   return feed.approvalIndex.filter(record=>record.category==='ordinary-loan'&&record.sourceState==='DIRECT_VERIFIED')
    .sort((a,b)=>Date.parse(b.publishedAt||b.cutOffDate)-Date.parse(a.publishedAt||a.cutOffDate))[0]?.directSourceUrl;
  });
  assert.ok(latestOrdinaryUrl,'latest verified ordinary loan notice missing');
  await noticePage.waitForFunction(url=>Array.from(document.querySelectorAll('#out a')).some(link=>link.href===url),latestOrdinaryUrl);
  await noticePage.locator('#q').fill('ประกาศผลอนุมัติเงินกู้สามัญ ตัดเอกสาร 15 ตุลาคม 2569');
  await noticePage.locator('#form').evaluate(el=>el.requestSubmit());
  await noticePage.waitForFunction(()=>Array.from(document.querySelectorAll('#out a')).some(link=>link.href==='https://www.dlasavingcoop.com/show.php?No=4946'));
  assert.match(await noticePage.locator('#out .body').innerText(),/15 ตุลาคม 2569/);
  for(const [question,expected]of [['เป็นรอบไหน',/15 ตุลาคม 2569/],['วันโอนเมื่อไร',/30 ตุลาคม 2569/],['งวดแรกเมื่อไร',/พฤศจิกายน 2569/],['ดูเอกสารได้ที่ไหน',/ประกาศสาธารณะ/],['มีรายชื่อหรือไม่',/ไม่ยืนยันว่าผู้ถามได้รับอนุมัติ/],['ตรวจสถานะตัวเองได้ไหม',/ยังยืนยันสถานะของคุณไม่ได้/],['ถ้ายังไม่พบต้องทำอย่างไร',/ยังไม่ใช่ผลปฏิเสธ/],['ต้องติดต่อใคร',/ฝ่ายสินเชื่อ/],['มีประกาศใหม่หรือยัง',/ข้อมูลตรวจสอบล่าสุด/]]){
   await noticePage.locator('#q').fill(question);await noticePage.locator('#form').evaluate(el=>el.requestSubmit());
   const actual=await noticePage.locator('#out .body').innerText();assert.match(actual,expected,question);if(question==='มีประกาศใหม่หรือยัง')assert.match(actual,/เงินกู้สามัญ/,'latest within selected product');
   assert.doesNotMatch(actual,/ข้อความนี้ยังไม่พอระบุคำถาม|ต้องการส่งหรือขอเอกสารเรื่องใด|เป็นเงินกู้ประเภทไหนครับ/);
   assert.ok(await noticePage.locator('#out a').count());
   selectedRows.push({width,question,actualAnswer:actual,status:'PASS'});
  }
  await noticePage.close();
  const crossPage=await browser.newPage({viewport:{width,height:900}});
  await setLocalReviewedClock(crossPage,localUrl);await crossPage.goto(process.env.CONTINUITY_BASE_URL||'http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
  for(const [question,expected]of [['เงินกู้ฉุกเฉินกู้ได้ไหม',/หลักเกณฑ์ปัจจุบัน/],['ใช้คนค้ำไหม',/หุ้นที่ผู้กู้ชำระแล้ว/],['ดอกเบี้ยเท่าไร',/7\.50%/],['สมาคมฌาปนกิจสงเคราะห์',/เลือกเรื่องฌาปนกิจ/],['ผู้รับผลประโยชน์ต้องทำอย่างไร',/ผู้รับเงินสงเคราะห์สมาคมฌาปนกิจ/]]){
   await crossPage.locator('#q').fill(question);await crossPage.locator('#form').evaluate(el=>el.requestSubmit());
   const actual=await crossPage.locator('#out .body').innerText();assert.match(actual,expected,question+' actual cross-topic UI');
   assert.doesNotMatch(actual,/ประเด็น association|ต้องการส่งหรือขอเอกสารเรื่องใด/);
   if(question==='ผู้รับผลประโยชน์ต้องทำอย่างไร')assert.ok(await crossPage.locator('#out a[href*="1sxikYqV"]').count(),'association beneficiary source after loan switch');
   crossRows.push({width,question,actualAnswer:actual,status:'PASS'});
  }
  await crossPage.close();
 }
}finally{fs.mkdirSync(path.join(root,'continuity-110-evidence'),{recursive:true});fs.writeFileSync(path.join(root,'continuity-110-evidence','partial.json'),JSON.stringify({completed:fullRows.length,expected:440,rows:fullRows,selectedNoticeRows:selectedRows,crossTopicRows:crossRows},null,2));if(browser)await browser.close();await new Promise(r=>server.close(r));}
console.log(JSON.stringify({kind:'real-ui-multi-turn',rows}));
assert.equal(rows.length,68);

assert.equal(fullRows.length,440);
assert.equal(selectedRows.length,36);
assert.equal(crossRows.length,20);
fs.mkdirSync(path.join(root,'continuity-110-evidence'),{recursive:true});
fs.writeFileSync(path.join(root,'continuity-110-evidence','results.json'),JSON.stringify({rows:fullRows,selectedNoticeRows:selectedRows,crossTopicRows:crossRows},null,2));
console.log('FULL110 REAL UI: 440/440 (mobile390+430 + desktop1365+1920); static full-answer parity, live-notice safety, links and overflow PASS');
