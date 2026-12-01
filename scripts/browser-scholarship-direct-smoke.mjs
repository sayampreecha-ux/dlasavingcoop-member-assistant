import {setLocalReviewedClock} from '../tests/helpers/browser-reviewed-clock.mjs';
import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=path.resolve(new URL('../',import.meta.url).pathname);
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+'/')){res.writeHead(403);return res.end();}try{res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':'application/json');res.end(fs.readFileSync(file));}catch{res.writeHead(404);res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});let count=0;
try{for(const width of [390,1365]){
 const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));const url=process.env.MEMBER_APP_URL||'http://127.0.0.1:'+server.address().port;await setLocalReviewedClock(page,url);await page.goto(url,{waitUntil:'networkidle'});
 await page.getByRole('button',{name:'❤️ สวัสดิการ สิทธิ · แบบขอรับ · ทุนบุตร',exact:true}).click();
 const welfareChoices=['สวัสดิการเพื่อการคลอดบุตร','สวัสดิการเพื่อการสมรส','สวัสดิการเพื่อการศาสนา','สวัสดิการเพื่อการสำเร็จการศึกษา','สวัสดิการบำเหน็จสมาชิก','เงินสงเคราะห์กรณีสมาชิกถึงแก่กรรม','เงินสงเคราะห์กรณีบุคคลในครอบครัวถึงแก่กรรม','เงินสงเคราะห์กรณีผู้ประสบภัย'];
 assert.equal(await page.locator('#out .follow button').count(),9);assert.ok(!(await page.locator('#out .follow button').allTextContents()).some(x=>/ฌาปนกิจ/.test(x)));assert.equal(await page.locator('#out').getByRole('link',{name:'⚱️ เปิดเมนูฌาปนกิจใน AI',exact:true}).count(),0);count++;
 for(const label of welfareChoices){await page.locator('#out').getByRole('button',{name:label,exact:true}).click();assert.match(await page.locator('#out .body').textContent(),new RegExp(label));count++;await page.getByRole('button',{name:'❤️ สวัสดิการ สิทธิ · แบบขอรับ · ทุนบุตร',exact:true}).click();}
 await page.locator('#out').getByRole('button',{name:'ทุนการศึกษาบุตร',exact:true}).click();
 const summary=await page.locator('#out .body').textContent();assert.doesNotMatch(summary,/หรือเงินกู้เพื่อการศึกษา/);assert.match(summary,/4,000 บาท/);assert.match(summary,/สมาชิกสามัญอย่างน้อย 6 เดือน/);assert.match(summary,/31 สิงหาคม 2569/);count++;
 assert.equal(await page.locator('#out').getByRole('link',{name:'📣 ประกาศทุนการศึกษาบุตร ประจำปี 2569',exact:true}).getAttribute('href'),'https://www.dlasavingcoop.com/show.php?No=4887');count++;
 assert.ok((await page.locator('#out').getByRole('link',{name:'📘 ประกาศหลักเกณฑ์และแบบคำขอทุนบุตร 2569 (PDF)',exact:true}).getAttribute('href')).includes('1_7VIQigZV7SFCH7QOdZGkvTfs-8SHsjt'));count++;
 assert.equal(await page.locator('#out a[href*="Category=notice"]').count(),0);count++;
 assert.equal(await page.locator('#out a[href*="No=775"]').count(),0);count++;
 await page.locator('#out').getByRole('button',{name:'ทุนบุตรใช้เอกสารอะไร',exact:true}).click();assert.match(await page.locator('#out .body').textContent(),/รับรองสำเนาถูกต้องทุกฉบับ/);count++;
 await page.locator('#out').getByRole('button',{name:'ทุนบุตรได้กี่บาท',exact:true}).click();assert.match(await page.locator('#out .body').textContent(),/1,500 บาท/);count++;
 assert.deepEqual(errors,[]);await page.close();
}console.log('BROWSER SCHOLARSHIP DIRECT SOURCE:',count,'PASS on mobile and desktop');}finally{await browser.close();await new Promise(r=>server.close(r));}
