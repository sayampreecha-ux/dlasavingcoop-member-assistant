import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {directFacebookPost,facebookTopicKey,normalizeGraphPosts,chooseLatestFacebookByTopic} from './facebook-direct-source.mjs';

const HOME='https://www.dlasavingcoop.com/';
const NOTICES='https://www.dlasavingcoop.com/list.php?Category=notice';
const LOAN_APPROVALS='https://www.dlasavingcoop.com/list.php?Category=loan';
const OUT=new URL('../data/current-events.json',import.meta.url);
const OFFICIAL_FACEBOOK='https://www.facebook.com/dlasaving';
const SHARE_RATE_POST='https://www.facebook.com/share/p/1EvnJMdZzn/?mibextid=wwXIfr';
const FACEBOOK_PAGE_REF=process.env.FACEBOOK_PAGE_REF||'dlasaving';
const FACEBOOK_PAGE_ACCESS_TOKEN=process.env.FACEBOOK_PAGE_ACCESS_TOKEN||'';
const FACEBOOK_GRAPH_VERSION=process.env.FACEBOOK_GRAPH_VERSION||'';

function directOfficialDetail(url){
  try{
    const u=new URL(url);
    if(!/^(www\.)?dlasavingcoop\.com$/i.test(u.hostname)) return false;
    if(!/show\.php$/i.test(u.pathname)) return false;
    return /^\d+$/.test(u.searchParams.get('No')||'');
  }catch{return false}
}
function sourceMetadata(item){
  if(item.source==='official-facebook'){
    const exact=item.directSourceUrl||null;
    const direct=directFacebookPost(exact);
    return {
      discoveryUrl:item.discoveryUrl||item.url||OFFICIAL_FACEBOOK,
      directSourceUrl:direct?exact:null,
      sourceState:direct?'DIRECT_VERIFIED':'DIRECT_SOURCE_PENDING',
      sourceLabel:direct?'โพสต์ต้นฉบับจาก Facebook':'กำลังตรวจต้นฉบับ',
      ...(direct?{directSourceVerification:item.directSourceVerification||'EXACT_POST_VERIFIED'}:{})
    };
  }
  const direct=directOfficialDetail(item.url);
  return {
    discoveryUrl:item.source==='homepage'?HOME:item.source==='official-loan'?LOAN_APPROVALS:NOTICES,
    directSourceUrl:direct?item.url:null,
    sourceState:direct?'DIRECT_VERIFIED':'DIRECT_SOURCE_PENDING',
    sourceLabel:direct?'ต้นฉบับทางการ':'กำลังตรวจต้นฉบับ'
  };
}
function withSourceMetadata(item){
  return {...item,...sourceMetadata(item)};
}
// Facebook is discovery/news only. It must never promote or rewrite Rule Master.
const SOCIAL_DISCOVERY=[
  {
    contentKind:'NEWS',rulePromotion:false,id:'facebook-share-rate-2569',
    title:'การกำหนดอัตราเงินได้รายเดือน และการถือหุ้น พ.ศ. 2569',
    summary:'ประกาศใหม่จาก Facebook ทางการ — ตรวจอัตราหุ้นรายเดือนและเงื่อนไขล่าสุด',
    status:'notice',statusLabel:'ประกาศใหม่',priority:97,
    url:OFFICIAL_FACEBOOK,ask:'อัตราเงินได้รายเดือนและการถือหุ้น 2569',
    source:'official-facebook',publishedAt:'2026-10-06T10:00:00.000Z',
    directSourceUrl:SHARE_RATE_POST,discoveryUrl:OFFICIAL_FACEBOOK,
    sourceState:'DIRECT_VERIFIED',sourceLabel:'โพสต์ต้นฉบับจาก Facebook',
    directSourceVerification:'USER_SUPPLIED_EXACT_POST',
    topicKey:'shares',
    eventDate:null,expiresAt:null
  }
];

const TH_MONTHS={
  'มกราคม':1,'กุมภาพันธ์':2,'มีนาคม':3,'เมษายน':4,'พฤษภาคม':5,'มิถุนายน':6,
  'ม.ค.':1,'ก.พ.':2,'มี.ค.':3,'เม.ย.':4,'พ.ค.':5,'มิ.ย.':6,
  'กรกฎาคม':7,'กรกฏาคม':7,'สิงหาคม':8,'กันยายน':9,'ตุลาคม':10,'พฤศจิกายน':11,'ธันวาคม':12,
  'ก.ค.':7,'ส.ค.':8,'ก.ย.':9,'ต.ค.':10,'พ.ย.':11,'ธ.ค.':12
};

function decode(s=''){
  return s
    .replace(/<script[\s\S]*?<\/script>/gi,' ')
    .replace(/<style[\s\S]*?<\/style>/gi,' ')
    .replace(/<[^>]+>/g,' ')
    .replace(/&nbsp;|&#160;/gi,' ')
    .replace(/&amp;/gi,'&')
    .replace(/&quot;|&#34;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'")
    .replace(/&lt;/gi,'<')
    .replace(/&gt;/gi,'>')
    .replace(/\s+/g,' ')
    .trim();
}

function resolveUrl(href,base){
  try{
    const u=new URL(href,base);
    if(!/^(www\.)?dlasavingcoop\.com$/i.test(u.hostname)) return null;
    if(/board_(?:content|post)\.php/i.test(u.pathname)) return null;
    if(!/(?:show|list)\.php$/i.test(u.pathname)) return null;
    u.protocol='https:';
    return u.toString();
  }catch{return null}
}

function idFrom(url,title){
  try{
    const u=new URL(url);
    const no=u.searchParams.get('No');
    if(no) return 'official-'+no;
  }catch{}
  return 'title-'+title.replace(/[^ก-๙a-z0-9]+/gi,'-').replace(/^-|-$/g,'').slice(0,60);
}

function scoreTitle(title){
  const currentThaiYear=new Date().getFullYear()+543;
  const years=[...title.matchAll(/25\d{2}/g)].map(m=>Number(m[0]));
  if(years.some(y=>y<currentThaiYear)) return 0;
  let score=0;
  const tests=[
    [/ยืนยันยอด/i,100],
    [/ประชุมใหญ่สามัญ/i,95],
    [/ปันผล|เฉลี่ยคืน/i,93],
    [/กำหนดอัตราเงินได้รายเดือน|การถือหุ้น|อัตรา.*ถือหุ้น/i,94],
    [/ซื้อหุ้นเพิ่ม|หุ้นเพิ่ม/i,90],
    [/ส่งเอกสาร|เอกสาร.*ไม่ครบ|เอกสารไม่ครบ/i,88],
    [/เรียกเก็บ|เงินสมทบ|สมนาคุณ|ค่าบำรุง/i,82],
    [/ประกัน/i,80],
    [/ทุนการศึกษา|สวัสดิการ/i,72],
    [/ผลการอนุมัติ|ผลอนุมัติ/i,68],
    [/คืนสู่เหย้า|กลับเข้าเป็นสมาชิก/i,66],
    [/สรรหา|ลงคะแนน/i,64],
    [/สัญจร/i,48]
  ];
  for(const [re,n] of tests) if(re.test(title)) score=Math.max(score,n);
  if(/รับสมัครบริษัท|รับสมัครบุคคล|สอบแข่งขันเป็นเจ้าหน้าที่|รายชื่อผู้สอบ/i.test(title)) score=0;
  if(/ข่าวการประชุม.*อนุกรรมการ|คณะอนุกรรมการ/i.test(title)) score=0;
  return score;
}

function eventMeta(title){
  if(/ยืนยันยอด/i.test(title)) return {status:'action',statusLabel:'ต้องดำเนินการ',ask:'หนังสือยืนยันยอด 2569'};
  if(/ปันผล|เฉลี่ยคืน/i.test(title)) return {status:'money',statusLabel:'เรื่องการเงิน',ask:'ปันผลปี 69'};
  if(/ประชุมใหญ่/i.test(title)) return {status:'notice',statusLabel:'ประกาศใหม่',ask:'ประชุมใหญ่'};
  if(/กำหนดอัตราเงินได้รายเดือน|การถือหุ้น|อัตรา.*ถือหุ้น/i.test(title)) return {status:'action',statusLabel:'ประกาศใหม่',ask:'อัตราเงินได้รายเดือนและการถือหุ้น 2569'};
  if(/หุ้นเพิ่ม|ซื้อหุ้น/i.test(title)) return {status:'action',statusLabel:'สิทธิสมาชิก',ask:'ซื้อหุ้นเพิ่ม'};
  if(/ประกัน/i.test(title)) return {status:'action',statusLabel:'ต้องตรวจสอบ',ask:'เรื่องประกันสหกรณ์'};
  if(/สวัสดิการ|ผลการอนุมัติ|เอกสารไม่ครบ|เลขทะเบียน/i.test(title)) return {status:'result',statusLabel:'ติดตามผล',ask:'ติดตามผลและสถานะเอกสาร'};
  if(/สมาชิก|คืนสู่เหย้า/i.test(title)) return {status:'notice',statusLabel:'สมาชิก',ask:'เรื่องสมาชิก'};
  return {status:'notice',statusLabel:'ประกาศใหม่',ask:'ข่าวและประกาศล่าสุด'};
}

function parsePublishedNear(html,end){
  const rowEnd=html.indexOf('</tr>',end);
  const stop=rowEnd>0&&rowEnd-end<1600?rowEnd:end+800;
  const s=decode(html.slice(end,stop));
  const m=s.match(/(20\d{2}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/);
  return m ? new Date(m[1]+'T'+m[2]+'+07:00').toISOString() : null;
}

function thaiDateToISO(day,month,year){
  const mon=TH_MONTHS[month];
  let y=Number(year);
  if(y<100) y+=2500;
  if(y>2400) y-=543;
  if(!mon||!day||!y) return null;
  return `${y}-${String(mon).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}

function findImportantDate(text){
  const cleaned=decode(text);
  const deadline=cleaned.match(/ภายในวันที่\s*(\d{1,2})\s*(มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|กรกฏาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม)\s*(\d{2,4})/i);
  if(deadline){
    const d=thaiDateToISO(deadline[1],deadline[2],deadline[3]);
    return d?{date:d,kind:'deadline'}:null;
  }
  const meeting=cleaned.match(/(?:วัน(?:จันทร์|อังคาร|พุธ|พฤหัสบดี|ศุกร์|เสาร์|อาทิตย์)ที่|วันที่)\s*(\d{1,2})\s*(มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|กรกฏาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม)\s*(\d{2,4})/i);
  if(meeting){
    const d=thaiDateToISO(meeting[1],meeting[2],meeting[3]);
    return d?{date:d,kind:'event'}:null;
  }
  return null;
}

function plusOneDayIso(date){
  const d=new Date(date+'T00:00:00+07:00');
  d.setUTCDate(d.getUTCDate()+1);
  return d.toISOString();
}

function prettyDate(iso){
  if(!iso) return '';
  const d=new Date(iso+'T00:00:00+07:00');
  return new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'}).format(d);
}

async function fetchText(url){
  const r=await fetch(url,{signal:AbortSignal.timeout(12000),headers:{'user-agent':'DLASavingCoop-Member-Assistant/1.0 (+official monitoring)'}});
  if(!r.ok) throw new Error(`${r.status} ${url}`);
  return await r.text();
}

async function fetchVerifiedOfficialPage(url){
  const r=await fetch(url,{signal:AbortSignal.timeout(12000),headers:{'user-agent':'DLASavingCoop-Member-Assistant/1.0 (+official monitoring)'}});
  if(!r.ok)throw new Error(`HTTP ${r.status} ${url}`);
  const bytes=Buffer.from(await r.arrayBuffer());
  return {body:bytes.toString('utf8'),httpStatus:r.status,contentType:r.headers.get('content-type')||'',retrievedAt:new Date().toISOString(),sha256:createHash('sha256').update(bytes).digest('hex')};
}

async function fetchFacebookGraphPosts(){
  if(!FACEBOOK_PAGE_ACCESS_TOKEN) return {status:'disabled',posts:[]};
  try{
    const prefix=FACEBOOK_GRAPH_VERSION?FACEBOOK_GRAPH_VERSION.replace(/^\/+|\/+$/g,'')+'/':'';
    const u=new URL(`https://graph.facebook.com/${prefix}${encodeURIComponent(FACEBOOK_PAGE_REF)}/posts`);
    u.searchParams.set('fields','id,message,created_time,permalink_url');
    u.searchParams.set('limit','25');
    u.searchParams.set('access_token',FACEBOOK_PAGE_ACCESS_TOKEN);
    const r=await fetch(u,{headers:{'user-agent':'DLASavingCoop-Member-Assistant/1.0 (+facebook monitoring)'}});
    if(!r.ok) throw new Error(`${r.status} Facebook Graph API`);
    const data=await r.json();
    return {status:'ok',posts:Array.isArray(data?.data)?data.data:[]};
  }catch(e){
    console.error('facebook:',e.message);
    return {status:'error',posts:[]};
  }
}

function anchors(html,base,source){
  const out=[];
  // On the official notice index, publication metadata belongs to its own table row.
  // Match whole rows first rather than assuming the date sits within 800 chars of </a>.
  if(source==='official-notice'||source==='official-loan'){
    const rows=html.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)||[];
    for(const row of rows){
      const link=row.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
      if(!link)continue;
      const url=resolveUrl(link[1],base),title=decode(link[2]);
      if(!url||!directOfficialDetail(url)||title.length<6)continue;
      const dateMatch=decode(row).match(/\b(20\d{2}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})\b/);
      const publishedAt=dateMatch?new Date(dateMatch[1]+'T'+dateMatch[2]+'+07:00').toISOString():null;
      out.push({id:idFrom(url,title),title,url,score:scoreTitle(title),source,publishedAt});
    }
    if(out.length)return out;
  }
  const re=/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while((m=re.exec(html))){
    const title=decode(m[2]);
    const url=resolveUrl(m[1],base);
    if(!url||title.length<6) continue;
    const score=scoreTitle(title);
    if(score<60 && !/\/show\.php\?No=\d+/i.test(url)) continue;
    out.push({
      id:idFrom(url,title),title,url,score,source,
      publishedAt:parsePublishedNear(html,re.lastIndex)
    });
  }
  return out;
}

async function enrich(item){
  let body='';
  try{body=await fetchText(item.url)}catch{return item}
  const date=findImportantDate(body);
  const meta=eventMeta(item.title);
  let expiresAt=null,eventDate=null;
  if(date){
    eventDate=date.date;
    // A result announcement reports a past decision; it is not an action deadline.
    // Explicit deadlines still expire, including deadlines in result announcements.
    const resultAnnouncement=/ผลการอนุมัติ|ผลอนุมัติ|ผลการพิจารณา|ผลการคัดเลือก/.test(item.title);
    if(date.kind==='deadline'||!resultAnnouncement) expiresAt=plusOneDayIso(date.date);
  }
  let summary='';
  if(/ยืนยันยอด/i.test(item.title)) summary='ตรวจสอบ → ติ๊กเลือก → ส่งคืน';
  else if(/ประชุมใหญ่/i.test(item.title)&&eventDate) summary=`กำหนด ${prettyDate(eventDate)} — เปิดดูสถานที่/กำหนดการจากประกาศทางการ`;
  else if(/ปันผล|เฉลี่ยคืน/i.test(item.title)&&eventDate) summary=`กำหนดดำเนินการภายใน ${prettyDate(eventDate)}`;
  else if(/กำหนดอัตราเงินได้รายเดือน|การถือหุ้น|อัตรา.*ถือหุ้น/i.test(item.title)) summary='ตรวจอัตราหุ้นรายเดือนตามเงินได้และเงื่อนไขจากประกาศทางการล่าสุด';
  else if(/หุ้นเพิ่ม/i.test(item.title)) summary='ตรวจเงื่อนไขและช่วงเวลาจากประกาศล่าสุดก่อนดำเนินการ';
  else if(/ผลการอนุมัติ/i.test(item.title)) summary='เปิดตรวจผลจากประกาศทางการ';
  else summary='เปิดดูรายละเอียดจากประกาศทางการ';

  return {
    contentKind:'NEWS',rulePromotion:false,
    id:item.id,title:item.title.replace(/^\s*\[[^\]]+\]\s*/,''),summary,
    status:meta.status,statusLabel:meta.statusLabel,priority:item.score,
    url:item.url,ask:meta.ask,source:item.source,publishedAt:item.publishedAt,
    eventDate,expiresAt
  };
}

function unique(items){
  const map=new Map();
  for(const x of items){
    const key=x.url.replace(/^https:\/\/(www\.)?/,'https://');
    const previous=map.get(key);
    // The homepage often omits publication timestamps; retain the dated official-list record.
    const dated=x.publishedAt && Number.isFinite(Date.parse(x.publishedAt));
    const previousDated=previous?.publishedAt && Number.isFinite(Date.parse(previous.publishedAt));
    const sourcePriority=x.source==='official-loan'?2:x.source==='official-notice'?1:0;
    const previousSourcePriority=previous?.source==='official-loan'?2:previous?.source==='official-notice'?1:0;
    if(!previous || sourcePriority>previousSourcePriority || (sourcePriority===previousSourcePriority && ((dated && !previousDated) || (Boolean(dated)===Boolean(previousDated) && x.score>previous.score)))) map.set(key,x);
  }
  return [...map.values()];
}

const now=new Date();
let existing={schemaVersion:1,events:[]};
try{existing=JSON.parse(await fs.readFile(OUT,'utf8'))}catch{}

const sourceHealth={homepage:'error',notices:'error',loanApprovals:'error',facebook:'disabled'};
let found=[];
let homepageHtml='';
try{
  const h=await fetchText(HOME);
  homepageHtml=h;
  sourceHealth.homepage='ok';
  found.push(...anchors(h,HOME,'homepage'));
}catch(e){console.error('homepage:',e.message)}
try{
  const h=await fetchText(NOTICES);
  sourceHealth.notices='ok';
  found.push(...anchors(h,NOTICES,'official-notice'));
}catch(e){console.error('notices:',e.message)}

try{
  const h=await fetchText(LOAN_APPROVALS);
  sourceHealth.loanApprovals='ok';
  found.push(...anchors(h,LOAN_APPROVALS,'official-loan'));
}catch(e){console.error('loan approvals:',e.message)}

if(sourceHealth.homepage==='error'&&sourceHealth.notices==='error'&&sourceHealth.loanApprovals==='error'){
  console.error('Both official sources failed; retaining current-events.json');
  process.exit(0);
}

const allCandidates=unique(found);
if(process.env.NEWS_PIPELINE_DIAGNOSTICS==='1'){
  const focusIds=new Set((process.env.NEWS_DIAGNOSTIC_IDS||'').split(',').map(x=>x.trim()).filter(Boolean));
  const focus=found.filter(x=>focusIds.has(x.id));
  console.log('NEWS_PIPELINE_DIAGNOSTICS '+JSON.stringify({
    sources:sourceHealth,homepageAnchors:found.filter(x=>x.source==='homepage').length,
    noticeAnchors:found.filter(x=>x.source==='official-notice').length,
    focusBeforeDedup:focus.map(x=>({id:x.id,source:x.source,publishedAt:x.publishedAt,score:x.score,url:x.url})),
    focusAfterDedup:allCandidates.filter(x=>focus.some(y=>y.id===x.id)).map(x=>({id:x.id,source:x.source,publishedAt:x.publishedAt,score:x.score,url:x.url}))
  }));
}


// Separate searchable approval index from latestNews and the three home-page cards.
// Keep the historical rounds even if the website omits publication timestamps.
function approvalCategory(title=''){
  if(/เงินกู้สามัญ/.test(title))return 'ordinary-loan';
  if(/เงินกู้ฉุกเฉิน/.test(title))return 'emergency-loan';
  if(/พัฒนาคุณภาพชีวิต/.test(title))return 'quality-of-life-loan';
  if(/สวัสดิการ/.test(title))return 'welfare';
  if(/ฌาปนกิจ/.test(title))return 'funeral';
  if(/สมาชิก/.test(title)&&/เห็นชอบ|สมัครสมาชิก|สมาชิกภาพ/.test(title))return 'membership';
  return null;
}
function matchThaiDate(text,pattern){
  const m=decode(text).replace(/พ\.?ศ\.?\s*/g,'').match(pattern);
  return m?thaiDateToISO(m[1],m[2],m[3]):null;
}
async function approvalRecord(item){
  const category=approvalCategory(item.title);
  if(!category||!directOfficialDetail(item.url))return null;
  let fetched;
  try{fetched=await fetchVerifiedOfficialPage(item.url)}catch{return null}
  const body=fetched.body,plain=decode(body);
  const cutOffDate=matchThaiDate(item.title+' '+plain,/ตัดรอบเอกสารวันที่\s*(\d{1,2})\s*(มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม|ม.ค.|ก.พ.|มี.ค.|เม.ย.|พ.ค.|มิ.ย.|ก.ค.|ส.ค.|ก.ย.|ต.ค.|พ.ย.|ธ.ค.)\s*(\d{2,4})/);
  const transferDate=matchThaiDate(plain,/รอบโอนเงิน(?:ใน)?\s*วัน(?:จันทร์|อังคาร|พุธ|พฤหัสบดี|ศุกร์|เสาร์|อาทิตย์)?ที่?\s*(\d{1,2})\s*(มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม)\s*(\d{2,4})/);
  const firstInstallment=plain.match(/เริ่มชำระงวดแรกเดือน\s*(มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม)\s*(\d{2,4})/);
  const firstInstallmentMonth=firstInstallment?thaiDateToISO(1,firstInstallment[1],firstInstallment[2]):null;
  const documentLinks=[...body.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)]
    .map(m=>{try{return new URL(m[1],item.url).toString()}catch{return null}})
    .filter(u=>u&&/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]+\//.test(u));
  return withSourceMetadata({
    contentKind:'APPROVAL_ANNOUNCEMENT',rulePromotion:false,
    id:item.id,title:item.title,category,url:item.url,source:item.source,
    publishedAt:item.publishedAt||null,
    cutOffDate,transferDate,firstInstallmentMonth,
    documentUrl:documentLinks[0]||null,
    sourceHttpStatus:fetched.httpStatus,
    sourceContentType:fetched.contentType,
    sourceContentSha256:fetched.sha256,
    retrievedAt:fetched.retrievedAt,
    lastCheckedAt:fetched.retrievedAt,
    summary:'ตรวจประกาศผลอนุมัติจากเว็บไซต์สหกรณ์ ไม่ยืนยันผลรายบุคคล'
  });
}
const approvalCandidates=allCandidates.filter(x=>approvalCategory(x.title)&&directOfficialDetail(x.url))
  .sort((a,b)=>{
    const priority=x=>x.source==='official-loan'?0:x.source==='official-notice'?1:2;
    return priority(a)-priority(b)||Date.parse(b.publishedAt||0)-Date.parse(a.publishedAt||0);
  });
if(process.env.NEWS_PIPELINE_DIAGNOSTICS==='1'){
  const targetIndex=approvalCandidates.findIndex(x=>x.id==='official-4946');
  const target=targetIndex>=0?approvalCandidates[targetIndex]:null;
  console.log('APPROVAL_CANDIDATE_DIAGNOSTICS '+JSON.stringify({count:approvalCandidates.length,targetIndex,target:target?{id:target.id,source:target.source,title:target.title,url:target.url}:null}));
}
async function fetchDetails(items, load){
  const results=[];
  const batchSize=8;
  for(let offset=0;offset<items.length;offset+=batchSize){
    results.push(...await Promise.all(items.slice(offset,offset+batchSize).map(load)));
  }
  return results;
}
const approvalIndex=(await fetchDetails(approvalCandidates.slice(0,120),approvalRecord)).filter(Boolean);
// Preserve previously verified historical records even during partial discovery
// or detail-fetch failures. Never refresh timestamps for retained records.
const refreshedApprovalIds=new Set(approvalIndex.map(record=>record.id));
if(Array.isArray(existing.approvalIndex)){
  for(const record of existing.approvalIndex){
    if(!record?.id || refreshedApprovalIds.has(record.id))continue;
    if(record.contentKind!=='APPROVAL_ANNOUNCEMENT'||record.rulePromotion!==false||
       record.sourceState!=='DIRECT_VERIFIED'||!directOfficialDetail(record.url)||
       record.directSourceUrl!==record.url)continue;
    approvalIndex.push(record);
    refreshedApprovalIds.add(record.id);
  }
}

let candidates=allCandidates
  .filter(x=>x.score>=60)
  .sort((a,b)=>b.score-a.score)
  .slice(0,60);
// Latest news is chronological, not ranked by importance. Never guess a publication date.
const recentCandidates=allCandidates
  .filter(x=>x.publishedAt && Number.isFinite(Date.parse(x.publishedAt)) &&
    new Date(x.publishedAt)<=now &&
    now-new Date(x.publishedAt)<=30*86400000 &&
    /\/show\.php\?No=\d+/i.test(x.url))
  .sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt))
  .slice(0,15);

const enriched=await fetchDetails(candidates,enrich);
const enrichedById=new Map(enriched.map(x=>[x.id,x]));
const recentEnriched=[];
for(const record of await fetchDetails(recentCandidates,item=>enrichedById.get(item.id)||enrich(item))){
  if(record.contentKind==='NEWS' && record.publishedAt &&
     (!record.expiresAt||new Date(record.expiresAt)>now) &&
     directOfficialDetail(record.url)) recentEnriched.push(withSourceMetadata(record));
}
const latestNews=recentEnriched
  .filter(x=>x.sourceState==='DIRECT_VERIFIED')
  .sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt))
  .slice(0,5);

if(process.env.NEWS_PIPELINE_DIAGNOSTICS==='1'){
  const ids=new Set((process.env.NEWS_DIAGNOSTIC_IDS||'').split(',').map(x=>x.trim()).filter(Boolean));
  const select=items=>items.filter(x=>ids.has(x.id)).map(({id,publishedAt,eventDate,expiresAt,contentKind})=>({id,publishedAt,eventDate,expiresAt,contentKind}));
  console.log('NEWS_PIPELINE_STAGES '+JSON.stringify({recentCandidates:select(recentCandidates),enrich:select([...enriched,...recentEnriched]),latestNews:select(latestNews)}));
}

const active=enriched.filter(x=>{
  if(x.priority<75) return false;
  if(x.expiresAt && new Date(x.expiresAt)<=now) return false;
  if(!x.eventDate && x.publishedAt){
    const ageMs=now-new Date(x.publishedAt);
    if(ageMs>30*24*60*60*1000 || ageMs<0) return false;
  }
  if(!x.publishedAt && !x.eventDate) return false;
  return true;
});

// Preserve the official confirmation banner only when the current homepage still contains evidence of it.
if(!active.some(x=>/ยืนยันยอด/.test(x.title))){
  const homepageEvidence=/ยืนยันยอด|show\.php\?No=4910/i.test(decode(homepageHtml)) || /show\.php\?No=4910/i.test(homepageHtml);
  const old=(existing.events||[]).find(x=>x.id==='official-4910'||x.id==='balance-confirmation-2569'||/ยืนยันยอด/.test(x.title));
  if(old&&sourceHealth.homepage==='ok'&&homepageEvidence) active.push(old);
}

// Social posts may surface as discovery/news, but never as rule evidence.
// A Facebook headline is publishable only when the exact post permalink is available.
// When multiple posts belong to the same topic, the newest verified direct post replaces the older one.
const graph=await fetchFacebookGraphPosts();
sourceHealth.facebook=graph.status;
const graphSocial=normalizeGraphPosts(graph.posts,{
  officialPageUrl:OFFICIAL_FACEBOOK,
  now,
  maxAgeDays:7,
  scoreTitle,
  eventMeta
});
const seededSocial=SOCIAL_DISCOVERY.filter(item=>{
  const ageMs=now-new Date(item.publishedAt);
  return ageMs<=7*24*60*60*1000 && directFacebookPost(item.directSourceUrl);
});
const latestSocial=chooseLatestFacebookByTopic([...seededSocial,...graphSocial]);
for(const item of latestSocial){
  const topic=item.topicKey||facebookTopicKey(item.title);
  if(topic){
    for(let i=active.length-1;i>=0;i--){
      const sameTopic=active[i].source==='official-facebook'&&(active[i].topicKey||facebookTopicKey(active[i].title))===topic;
      if(sameTopic) active.splice(i,1);
    }
  }
  active.push(item);
}
const top=active
  .filter(x=>x.source!=='official-facebook'||(x.sourceState==='DIRECT_VERIFIED'&&directFacebookPost(x.directSourceUrl)))
  .sort((a,b)=>b.priority-a.priority)
  .slice(0,3)
  .map(withSourceMetadata);

const output={
  schemaVersion:1,
  generatedAt:new Date().toISOString(),
  lastCheckedAt:new Date().toISOString(),
  mode:'official-auto',
  sourceHealth,
  rules:{
    maxItems:3,
    source:'official dlasavingcoop.com + verified direct Facebook posts only',
    selection:'actionable member news only',
    expiry:'explicit deadlines/event dates expire automatically'
  },
  events:top,
  latestNews,
  approvalIndex,
  trackingNotices:enriched.filter(x=>x.priority>=60 && (!x.expiresAt || new Date(x.expiresAt)>now) && x.publishedAt && Number.isFinite(Date.parse(x.publishedAt)) && now-new Date(x.publishedAt)<=30*86400000 && now>=new Date(x.publishedAt)).map(withSourceMetadata).filter(x=>x.sourceState==='DIRECT_VERIFIED'&&x.directSourceUrl).slice(0,60)
};

await fs.mkdir(new URL('../data/',import.meta.url),{recursive:true});
await fs.writeFile(OUT,JSON.stringify(output,null,2)+'\n','utf8');
console.log(`current events updated: ${top.length} item(s)`);
