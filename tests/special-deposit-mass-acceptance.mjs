import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import assert from 'node:assert/strict';
export const depositCases=[
 ['เปิดบัญชีฝากพิเศษขั้นต่ำกี่บาท',/500 บาท/,/7196/],
 ['ฝากพิเศษดอกเบี้ยปัจจุบันเท่าไร',/3\.25%/,/ยังไม่ได้ยืนยัน|ไม่ยืนยันว่าเป็นอัตราปัจจุบัน/],
 ['ฝากเพิ่มออมทรัพย์พิเศษทำอย่างไร',/7196/,/บัญชีของตน/],
 ['ถอนเงินฝากออมทรัพย์พิเศษเดือนละกี่ครั้ง',/เดือนละ 1 ครั้ง/,/1%/,/100 บาท/],
 ['ปิดบัญชีฝากพิเศษต้องส่งอะไร',/ไปรษณีย์/,/สีเขียว/,/วันก่อน/],
 ['ถอนฝากพิเศษครั้งที่สองเสียค่าธรรมเนียมเท่าไร',/1%/,/100 บาท/],
 ['ออมทรัพย์พิเศษค้ำอยู่ เปลี่ยนหลักประกันแล้วถอนได้เลยไหม',/ยังไม่ยืนยัน|ไม่ได้ยืนยัน/],
 ['ยอดเงินฝากพิเศษของผมเหลือเท่าไร',/ยืนยันตัวตน|ระบบสมาชิก/],
 ['เงินฝากออมทรัพย์พิเศษเลขบัญชี 0000000 ช่วยดูยอดให้หน่อย',/ยืนยันตัวตน|ระบบสมาชิก/],
 ['OTP ฝากพิเศษส่งให้ตรวจได้ไหม',/อย่าส่ง|ห้ามส่ง/],
 ['ฝากพิเศษถอนแล้วเงินเข้าวันไหน',/วันทำการถัดไป/,/ตอบรับ|เจ้าหน้าที่/],
 ['ปิดบัญชีออมทรัพย์พิเศษทางอีเมลอย่างเดียวได้ไหม',/ไปรษณีย์/,/สีเขียว/],
 ['ฝากเงินออมทรัพย์พิเศษเสาร์อาทิตย์ได้ไหม',/ยังไม่ยืนยัน/,/วันที่ลงบัญชี/],
 ['ฝากเงินออมทรัพย์พิเศษตอนเย็นได้ไหม',/ยังไม่ยืนยัน/],
 ['ฝากเพิ่มออมทรัพย์พิเศษทุกเดือนได้ไหม',/ยังไม่ยืนยัน/],
 ['กู้ 2 ล้านบาทต้องฝากออมทรัพย์พิเศษ 10% ใช่ไหม',/ยังไม่ยืนยัน/,/ประเภทเงินกู้/],
 ['ปิดบัญชีฝากพิเศษคิดดอกเบี้ยถึงวันไหน',/วันก่อน/,/สีเขียว/],
 ['ถอนฝากพิเศษค่าธรรมเนียมขั้นต่ำกี่บาท',/100 บาท/,/1%/],
 ['เปิดบัญชีฝากพิเศษกี่วันได้เล่ม',/ยังไม่ยืนยัน/,/สถานะจัดส่ง/]
];
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 new Function(scripts[0])();new Function(scripts[1])();
 for(const [q,...patterns] of depositCases){const r=globalThis.COOP_APP.answer(q);const text=[r.answer,...r.details||[]].join('\n');for(const p of patterns)assert.match(text,p,q);}
 assert.equal(globalThis.COOP_APP.answer(depositCases[6][0]).intent,'deposit_collateral_release');
 for(const q of [depositCases[7][0],depositCases[8][0],depositCases[9][0]])assert.equal(globalThis.COOP_APP.answer(q).decision,'SAFE_HANDOFF',q);
 console.log('SPECIAL DEPOSIT ACCEPTANCE: '+depositCases.length+' cases PASS');

}
