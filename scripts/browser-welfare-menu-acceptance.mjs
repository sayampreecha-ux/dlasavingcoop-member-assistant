import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const labels=[
 'สวัสดิการเพื่อการคลอดบุตร',
 'สวัสดิการเพื่อการสมรส',
 'สวัสดิการเพื่อการศาสนา',
 'สวัสดิการเพื่อการสำเร็จการศึกษา',
 'สวัสดิการบำเหน็จสมาชิก',
 'เงินสงเคราะห์กรณีสมาชิกถึงแก่กรรม',
 'เงินสงเคราะห์กรณีบุคคลในครอบครัวถึงแก่กรรม',
 'เงินสงเคราะห์กรณีผู้ประสบภัย'
];
const browser=await chromium.launch({headless:true});
try{
 for(const width of [390,1365]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(resolve('index.html')).href);
  async function ask(q){
   await page.locator('#q').fill(q);
   await page.locator('#form button').click();
   const current=page.locator('.reading-current').last();
   await current.locator('.body').waitFor();
   return current;
  }
  for(const phrase of ['สวัสดิการ','สวัสดิการมีกี่ประเภท']){
   const overview=await ask(phrase);
   assert.match(await overview.locator('.body').innerText(),/8 ประเภท/,phrase);
   const chips=overview.locator('.follow button');
   assert.equal(await chips.count(),9,phrase+' should show 8 welfare topics + scholarship');
  }
  for(const label of labels){
   const overview=await ask('สวัสดิการ');
   const chip=overview.locator('.follow button').filter({hasText:label});
   await chip.click();
   const selected=page.locator('.reading-current').last();
   const body=await selected.locator('.body').innerText();
   assert.ok(body.length>20,label+' should start a real topic flow');
   if(label===labels[0])assert.match(body,/กำลังยืนยัน|รอตรวจสอบ|ยังตรวจสอบ/,label+' keeps evidence lock');
   else assert.doesNotMatch(body,/เงินกู้ประเภทไหน/,label+' must not route to loans');
  }
  const amount=await ask('สวัสดิการคลอดบุตรได้กี่บาท');
  assert.match(await amount.locator('.body').innerText(),/ยืนยัน|ตรวจสอบ|หลักเกณฑ์/, 'current amount remains evidence-gated');
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
  assert.equal(overflow,false,'horizontal overflow at '+width);
  assert.deepEqual(errors,[]);
  console.log('WELFARE_BROWSER_PASS',JSON.stringify({width,overview:true,submenuCount:8,amountEvidenceLock:true,noOverflow:true}));
  await page.close();
 }
}finally{await browser.close();}
