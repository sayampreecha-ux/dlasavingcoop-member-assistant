import {setLocalReviewedClock} from '../tests/helpers/browser-reviewed-clock.mjs';
import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(new URL('../',import.meta.url).pathname);
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+'/')){res.writeHead(403);return res.end();}try{res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':'application/json');res.end(fs.readFileSync(file));}catch{res.writeHead(404);res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});let count=0;
try{for(const width of [390,1365]){
 const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));await setLocalReviewedClock(page,process.env.MEMBER_APP_URL||'http://127.0.0.1:'+server.address().port);await page.goto(process.env.MEMBER_APP_URL||'http://127.0.0.1:'+server.address().port,{waitUntil:'networkidle'});
 const out=page.locator('#out');
 const answer=out.locator('.body');
 const menu=async()=>{
  await page.locator('#homeBtn').click();
  await page.locator('#home [data-q="หุ้นและทุนเรือนหุ้น"]').click();
  await answer.waitFor();
 };
 const choose=async name=>{
  await menu();
  const button=out.getByRole('button',{name,exact:true});
  if(!await button.isVisible())await out.locator('details[data-share-followups] summary').click();
  await button.click();
 };
 await menu();
 assert.match(await answer.textContent(),/7[.] วิธีตรวจสอบยอดหุ้นของฉัน/);count++;
 for(const [name,expected] of [
  ['เพิ่มหุ้นรายเดือนได้ไหม',/5,000 หุ้น/],
  ['ลดหุ้นรายเดือนได้ไหม',/6 เดือน/],
  ['เปลี่ยนอัตราหุ้นรายเดือน',/5,000 หุ้น.*6 เดือน/s]
 ]){
  await choose(name);assert.match(await answer.textContent(),expected,name);
  assert.match(await page.locator('#readingHistory .body').first().textContent(),/7[.] วิธีตรวจสอบยอดหุ้นของฉัน/);count++;
 }
 await menu();
 assert.ok(await out.locator('a[href*="177gzqKC"][href*="export=download"]').count());count++;
 await choose('ซื้อหุ้นเพิ่มเติม');
 assert.ok(await out.locator('a[href*="No=4893"]').count()>0);
 assert.match(await answer.textContent(),/ยังไม่พบหลักฐาน|ยังยืนยันไม่ได้/);
 assert.match(await answer.textContent(),/อย่าโอนเงิน/);count++;
 await choose('คืนหุ้นได้กรณีใด');
 assert.ok(await out.locator('a[href*="1UVoCHBo"]').count()>0);
 assert.match(await out.textContent(),/ยังไม่ยืนยัน|ให้.*งานทะเบียน|หลักฐานบางส่วน/);count++;
 await page.locator('#q').fill('ซื้อหุ้นเพิ่มรายเดือน');
 await page.locator('#q').press('Enter');
 assert.match(await answer.textContent(),/5,000 หุ้นต่อเดือน/);count++;
 await menu();
 const bylaws=out.getByRole('link',{name:'📗 ข้อบังคับสหกรณ์',exact:true});
 await out.locator('details[data-share-secondary] summary').click();
 await bylaws.click();
 assert.ok(await out.locator('a[href*="1UVoCHBo"]').count());
 assert.equal(await out.locator('a[href*="1035C9"]').count(),0);count++;
 await choose('วิธีตรวจสอบยอดหุ้นของฉัน');
 assert.ok(await out.locator('a[href*="member.dlasavingcoop"]').count()>0);count++;
 assert.deepEqual(errors,[]);await page.close();
}console.log('BROWSER SHARE NAVIGATION:',count,'PASS on mobile and desktop');}finally{await browser.close();await new Promise(r=>server.close(r));}
