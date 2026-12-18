import { parseHTML } from 'linkedom'; import fs from 'node:fs';
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'accept-language': 'en-US,en;q=0.9', accept: 'text/html' };
const r = await fetch('https://basketball.fantasysports.yahoo.com/nba/36608', { headers: UA }); const d = parseHTML(await r.text()).document; const out = {};
for (const a of d.querySelectorAll('a')) { const m = (a.getAttribute('href') || '').match(/\/nba\/36608\/(\d+)\/?$/); if (!m) continue; const im = a.querySelector('img') || a.parentElement?.querySelector('img'); const src = im && (im.getAttribute('data-src') || im.getAttribute('src')); if (src && !out[m[1]] && !/spaceball|clear\.gif/.test(src)) out[m[1]] = src; }
console.log(r.status, Object.keys(out).length); for (const [k, v] of Object.entries(out)) console.log(k, v.slice(0, 150)); fs.writeFileSync('test/logolar.json', JSON.stringify(out));
