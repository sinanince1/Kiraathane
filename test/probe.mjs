import { parseHTML } from 'linkedom'; import fs from 'node:fs';
const UA={ 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'accept-language': 'en-US,en;q=0.9', accept: 'text/html' };
const T = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
for (const [i,u] of process.argv.slice(2).entries()) { const r = await fetch('https://basketball.fantasysports.yahoo.com'+u,{headers:UA}); const h=await r.text(); fs.writeFileSync(`test/p${i}.html`,h); const d=parseHTML(h).document;
 console.log(u, r.status, h.length); const t=d.querySelector('#statTable0'); if(t){ const hr=[...t.querySelectorAll('thead tr')].pop(); console.log([...hr.children].map(T).join(' | ')); const rows=[...t.querySelectorAll('tbody tr')]; console.log(rows.length); for(const r of rows.slice(0,3).concat(rows.slice(-2))) console.log([...r.children].map(T).join(' | ').slice(0,400)); }
 await new Promise(z=>setTimeout(z,2500)); }
