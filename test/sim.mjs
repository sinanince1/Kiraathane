import fs from 'node:fs'; import { oranlar, KAT } from '../scripts/sim.mjs';
const snap = JSON.parse(fs.readFileSync('test/snap.json', 'utf8')); const t0 = Date.now(); const O = oranlar(snap, { tohum: 7 }), o = O.maclar;
console.log('süre', Date.now() - t0, 'ms');
for (const m of o) { const A = snap.takimlar[m.a].ad, B = snap.takimlar[m.b].ad;
  console.log(`\n${A} - ${B} | kalan oyuncu-maç ${m.kalan} | 1 ${m.sel.ms_1?.o} X ${m.sel.ms_x?.o} 2 ${m.sel.ms_2?.o} | P ${m.P.ms.map(x => x.toFixed(2))}`);
  console.log('  şimdi', m.sa.join(' '), '|', m.sb.join(' ')); console.log('  bekl ', m.bek[0].join(' '), '|', m.bek[1].join(' '));
  console.log('  ' + KAT.map(c => `${c}:${m.sel['k_' + c + '_1']?.o ?? '-'}/${m.sel['k_' + c + '_2']?.o ?? '-'}`).join('  '));
  console.log('  skor ' + Object.entries(m.sel).filter(x => x[0].startsWith('sk_')).map(([k, v]) => k.slice(3).replace(/_/g, '-') + ':' + v.o).join(' ')); }
// kalibrasyon: tam haftada takım-hafta standart sapmaları
const s2 = JSON.parse(JSON.stringify(snap)); s2.maclar.forEach(m => { m.sa = m.sa.map(() => 0); m.sb = m.sb.map(() => 0); });

console.log('\nÖZEL'); for (const p of O.ozel.pazar) console.log(' ', p.baslik, '|', p.aciklama, '|', p.sec.map(k => p.ad[k] + ' ' + O.ozel.sel[k].o + (O.ozel.sel[k].y ? ' (yasak ' + O.ozel.sel[k].y + ')' : '')).join(' · '));
console.log(JSON.stringify(O.ozel.veri));
for (const h of [9,10,11]) { const s3 = { ...snap, hafta: h }; const z = oranlar(s3, { tohum: 3, sim: 2000 }).ozel; console.log('hafta', h, z.pazar.map(p => p.baslik + ' [' + p.sec.map(k => p.ad[k] + ' ' + z.sel[k].o).join(', ') + ']').join(' || ')); }
