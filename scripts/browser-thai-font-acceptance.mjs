import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const evidence = path.join(root, 'thai-font-evidence');
fs.mkdirSync(evidence, { recursive: true });
const mime = file => file.endsWith('.html') ? 'text/html; charset=utf-8'
  : file.endsWith('.js') || file.endsWith('.mjs') ? 'text/javascript; charset=utf-8'
  : file.endsWith('.json') ? 'application/json'
  : file.endsWith('.css') ? 'text/css; charset=utf-8'
  : file.endsWith('.png') ? 'image/png' : 'application/octet-stream';
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try { res.setHeader('Content-Type', mime(file)); res.end(fs.readFileSync(file)); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port + '/';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  for (const width of [390, 1365]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('.brand-logo').waitFor({ state: 'visible' });
    await page.evaluate(() => document.fonts.ready);
    const result = await page.evaluate(() => {
      const style = getComputedStyle(document.body);
      const title = document.querySelector('.hero h1');
      const thaiCount = [...(title?.innerText || '')].filter(ch => /[\\u0E00-\\u0E7F]/.test(ch)).length;
      return {
        fontFamily: style.fontFamily,
        notoThaiAvailable: document.fonts.check('16px "Noto Sans Thai"'),
        thaiGlyphCount: thaiCount,
        titleText: title?.innerText || '',
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: innerWidth,
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1
      };
    });
    assert.match(result.fontFamily, /^"Noto Sans Thai"/, 'Thai font must be preferred in the CSS stack');
    assert.equal(result.notoThaiAvailable, true, 'Noto Sans Thai must be available to Chromium');
    assert.ok(result.thaiGlyphCount > 0, 'visible title must contain Thai glyphs');
    assert.equal(result.horizontalOverflow, false, 'no horizontal overflow');
    assert.deepEqual(errors, [], 'no browser page errors');
    await page.screenshot({ path: path.join(evidence, 'thai-font-' + width + '.png'), fullPage: true });
    fs.writeFileSync(path.join(evidence, 'thai-font-' + width + '.json'), JSON.stringify({ width, ...result }, null, 2));
    console.log('THAI_FONT_BROWSER_PASS', JSON.stringify({ width, ...result }));
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
