import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const monitorPath = 'data/official-source-monitor.json';
const site = process.argv[2] || '_site';
const monitor = JSON.parse(fs.readFileSync(site + '/' + monitorPath, 'utf8'));
// Deliberately inject a legacy contaminated pending notice to prove runtime scope isolation.
monitor.documents.push({ id: 'fixture-employer-remuneration', title: '[ประกาศ] การจ่ายเงินสมนาคุณหน่วยงานต้นสังกัดสมาชิก ประจำปี 2569', type: 'ANNOUNCEMENT', originalUrl: 'https://www.dlasavingcoop.com/show.php?No=4975', officialIndexUrl: 'https://www.dlasavingcoop.com/list.php?Category=notice', linkVerified: true, affects: ['shares', 'ordinaryLoan', 'emergencyLoan', 'deposits', 'dividendPatronage', 'interest'], status: 'PENDING', mayAffectRules: true });
const snapshot = Buffer.from(JSON.stringify(monitor));
const prodUrl = process.env.MEMBER_APP_URL;
let server;
if (!prodUrl) {
  const files = {
    '/': [site + '/index.html', 'text/html; charset=utf-8'],
    ['/' + monitorPath]: [snapshot, 'application/json'],
  };
  server = http.createServer((req, res) => {
    const file = files[new URL(req.url, 'http://localhost').pathname];
    if (!file) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader('Content-Type', file[1]);
    res.end(Buffer.isBuffer(file[0]) ? file[0] : fs.readFileSync(file[0]));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
}
const url = prodUrl || 'http://127.0.0.1:' + server.address().port + '/';
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  for (const width of [390, 1365]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    let remoteAborted = false;
    await page.route('https://raw.githubusercontent.com/**/official-source-monitor.json', route => {
      remoteAborted = true;
      return route.abort();
    });
    const fallbackUrl = new URL(monitorPath, url).href;
    const received = page.waitForResponse(fallbackUrl);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const response = await received;
    assert.ok(remoteAborted, 'GitHub Raw must be unavailable in this scenario');
    assert.ok(response.ok(), 'Could not load the Pages monitor');
    assert.ok((await response.body()).equals(snapshot), 'Pages served a different monitor snapshot');
    await page.evaluate(() => refreshOfficialMonitor());
    assert.equal(await page.evaluate(() => COOP_APP.getSourceRegistry().lastSyncAt), monitor.lastSyncAt);

    const shareScope = await page.evaluate(() => COOP_APP.freshnessStatus('ซื้อหุ้นเพิ่มรายเดือน'));
    assert.equal(shareScope.allowed, true, 'Employer remuneration notice must not lock member share questions');
    const remunerationScope = await page.evaluate(() => COOP_APP.freshnessStatus('เงินสมนาคุณหน่วยงานต้นสังกัดสมาชิก'));
    assert.equal(remunerationScope.reason, 'PENDING_DOCUMENT', 'The notice must retain its own pending evidence lock');

    const cases = [
      ['ซื้อหุ้นเพิ่มรายเดือน', /5,000 หุ้นต่อเดือน/],
      ['กู้หุ้นวงเงินเท่าไร', /90%/],
      ['กู้ปรับโครงสร้างหนี้ ใช้เอกสารอะไร', /ย้อนหลัง 1 เดือน/],
      ['กู้ในฐานะผู้ค้ำประกัน ใช้เอกสารอะไร', /ย้อนหลัง 3 เดือน/],
    ];
    for (const [question, expected] of cases) {
      await page.locator('#homeBtn').click();
      await page.locator('#q').fill(question);
      await page.locator('#q').press('Enter');
      await page.locator('#out .body').waitFor();
      assert.match(await page.locator('#out .body').innerText(), expected, question);
    }
    const expired = new Date(Date.parse(monitor.lastSyncAt) + 40 * 86400000).toISOString();
    const whenExpired = await page.evaluate(date => {
      return COOP_APP.freshnessStatus('ซื้อหุ้นเพิ่มรายเดือน', new Date(date));
    }, expired);
    assert.equal(whenExpired.reason, 'STALE_SOURCE');
    console.log('PAGES MONITOR FALLBACK', width, 'PASS', monitor.lastSyncAt, url);
    await page.close();
  }
} finally {
  await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
}
