// Yahoo lig sayfalarını (lig "Publicly Viewable") giriş yapmadan okur. Sadece okur.
// Yahoo hız sınırı: istekler sırayla, arada 3 sn. status 999 = engel (~45 dk), o zaman hata fırlatılır.
import { parseHTML } from 'linkedom';
const BASE = 'https://basketball.fantasysports.yahoo.com';
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'accept-language': 'en-US,en;q=0.9', accept: 'text/html' };
const sleep = ms => new Promise(z => setTimeout(z, ms));
const T = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim(), H = e => T(e).replace(/[^A-Za-z0-9%/ ]/g, '').trim();
const cells = tr => [...tr.children].filter(c => /^T[DH]$/.test(c.tagName));
const num = v => { v = String(v ?? '').trim(); return v === '-' || v === '' ? 0 : +v || 0; };
export const clean = s => s.replace(/\s*\(.*?\)\s*$/, '').trim();
export const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const dateIn = (tz, d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d);
export const monday = s => addDays(s, -((new Date(s + 'T12:00:00Z').getUTCDay() + 6) % 7));

let last = 0; export let pageCount = 0;
async function page(u) {
  const w = 3000 - (Date.now() - last); if (w > 0) await sleep(w);
  const r = await fetch(BASE + u, { headers: UA, redirect: 'follow' }); last = Date.now(); pageCount++;
  if (r.status !== 200) throw new Error(`status ${r.status} ${u}`);
  if (/login\.yahoo\.com/.test(r.url)) throw new Error('giriş istiyor (lig herkese açık değil?) ' + u);
  return parseHTML(await r.text()).document;
}

// Takım sayfası (sezon maç başı ortalamalarıyla): kadro, yer (BN/IL), durum (O/INJ/GTD), GP, ortalamalar
function roster(doc) {
  const t = doc.querySelector('#statTable0'); if (!t) throw new Error('kadro tablosu yok');
  const HD = cells([...t.querySelectorAll('thead tr')].pop()).map(H), pi = HD.indexOf('Players');
  return [...t.querySelectorAll('tbody tr')].map(r => {
    const c = cells(r), off = c.length - HD.length, ix = k => { const i = HD.indexOf(k); return i > pi ? i + off : i; };
    const pc = c[pi]; if (!pc) return null; const a = pc.querySelector('a.name, a[class*=name]'); if (!a) return null;
    const m = T(pc).match(/\b([A-Z]{2,4}) - ([A-Z,]+)/); let st = T(pc.querySelector('.ysf-player-status, [class*=status]')); if (/Note/.test(st)) st = '';
    const cell = k => c[ix(k)] ? T(c[ix(k)]) : '', fg = cell('FGM/A').split('/'), ft = cell('FTM/A').split('/');
    const mp = cell('MPG').split(':');
    return { n: T(a), t: m ? m[1] : '', pos: m ? m[2].split(',') : [], slot: T(c[0]), st, gp: num(cell('GP')), mpg: num(mp[0]) + num(mp[1]) / 60,
      s: [num(fg[0]), num(fg[1]), num(ft[0]), num(ft[1]), num(cell('3PTM')), num(cell('PTS')), num(cell('REB')), num(cell('AST')), num(cell('ST')), num(cell('BLK')), num(cell('TO'))] };
  }).filter(Boolean);
}

// Eşleşme sayfası: iki takımın haftalık toplamları [fgm,fga,ftm,fta,3pm,pts,reb,ast,st,blk,to]
function matchup(doc) {
  const tt = [...doc.querySelectorAll('table')].find(t => { const r = t.querySelector('tr'); return r && /FGM\/A/.test(T(r)) && /Team/.test(T(r)); }); if (!tt) return null;
  const rs = [...tt.querySelectorAll('tr')], HD = cells(rs[0]).map(H), rows = rs.slice(1).map(r => cells(r).map(T));
  const tot = row => { const v = k => row[HD.indexOf(k)] || '', fg = v('FGM/A').split('/'), ft = v('FTM/A').split('/'); return [num(fg[0]), num(fg[1]), num(ft[0]), num(ft[1]), num(v('3PTM')), num(v('PTS')), num(v('REB')), num(v('AST')), num(v('ST')), num(v('BLK')), num(v('TO'))]; };
  if (rows.length < 2) return null;
  return [{ name: clean(rows[0][0]), s: tot(rows[0]) }, { name: clean(rows[1][0]), s: tot(rows[1]) }];
}

async function lig(L) {
  const home = await page(`/nba/${L}`), names = {}, standing = {}, re = new RegExp(`/nba/${L}/(\\d+)/?$`);
  for (const a of home.querySelectorAll('a')) { const m = (a.getAttribute('href') || '').match(re), tx = T(a); if (m && tx && tx !== 'My Team' && !names[m[1]]) names[m[1]] = clean(tx); }
  for (const tr of home.querySelectorAll('table tr')) { const a = [...tr.querySelectorAll('a')].find(a => re.test(a.getAttribute('href') || '')); if (!a) continue; const m = a.getAttribute('href').match(re), c = cells(tr).map(T);
    const rec = c.find(x => /^\d+-\d+-\d+$/.test(x)); if (rec && !standing[m[1]]) standing[m[1]] = { rekor: rec, sira: parseInt(c[0]) || null }; }
  return { names, standing };
}

// Bir haftanın tüm eşleşmeleri (çift başına bir sayfa)
export async function eslesmeler(L, week, names) {
  const byName = Object.fromEntries(Object.entries(names).map(([k, v]) => [v, +k])), seen = new Set(), out = [];
  for (const no of Object.keys(names).map(Number).sort((a, b) => a - b)) {
    if (seen.has(no)) continue;
    const m = matchup(await page(`/nba/${L}/matchup?week=${week}&mid1=${no}`)); if (!m) { seen.add(no); continue; } // playoff'ta maçı olmayan takım
    const ids = m.map(x => byName[x.name]); if (ids.some(x => !x)) throw new Error('takım adı eşleşmedi: ' + m.map(x => x.name).join(' / '));
    const i = ids[0] === no ? 0 : 1; ids.forEach(x => seen.add(x));
    out.push({ a: ids[i], b: ids[1 - i], sa: m[i].s, sb: m[1 - i].s });
  }
  return out;
}

// Günün tam görüntüsü: hafta, 14 kadro (ortalamalarla), haftanın eşleşmeleri ve mevcut toplamları
export async function goruntu(L, gun) {
  const { names, standing } = await lig(L); const nos = Object.keys(names).map(Number).sort((a, b) => a - b);
  if (nos.length < 4) throw new Error('takım listesi okunamadı');
  const takimlar = {}; let hafta = null;
  for (const no of nos) {
    const d = await page(`/nba/${L}/${no}/team?date=${gun}&stat1=AS&stat2=AS_2026`);
    if (hafta == null) hafta = +((T(d.querySelector('#team-card') || d.body).match(/Week (\d+)/) || [])[1] || 0);
    takimlar[no] = { ad: names[no], ...(standing[no] || {}), kadro: roster(d) };
  }
  if (!hafta) throw new Error('hafta numarası bulunamadı');
  return { lig: L, gun, hafta, takimlar, maclar: await eslesmeler(L, hafta, names) };
}
export async function adlar(L) { return (await lig(L)).names; }

// NBA takvimi (ESPN): gün → { takımlar: [kısaltma], ilk: ilk maçın UTC saati }
const ALIAS = { GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', PHO: 'PHX', UTAH: 'UTA', WSH: 'WAS', BRK: 'BKN', CHO: 'CHA' };
export const kisa = t => ALIAS[t] || t;
export async function takvim(gunler) {
  const out = {};
  for (const g of gunler) {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${g.replace(/-/g, '')}`);
    if (!r.ok) throw new Error('takvim okunamadı ' + g + ' ' + r.status);
    const ev = ((await r.json()).events || []).filter(e => !/postponed|canceled/i.test(e.status?.type?.name || ''));
    out[g] = { takimlar: ev.flatMap(e => e.competitions[0].competitors.map(c => kisa(c.team.abbreviation))), ilk: ev.map(e => e.date).sort()[0] || null };
  }
  return out;
}
