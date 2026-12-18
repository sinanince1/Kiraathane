import fs from 'node:fs'; import { goruntu, takvim, dateIn, monday, addDays, pageCount } from '../scripts/yahoo.mjs';
const gun = dateIn('America/Los_Angeles'); const snap = await goruntu(36608, gun);
const pzt = monday(gun), gunler = []; for (let d = gun; d <= addDays(pzt, 6); d = addDays(d, 1)) gunler.push(d);
snap.takvim = await takvim(gunler); fs.writeFileSync('test/snap.json', JSON.stringify(snap));
console.log(gun, 'hafta', snap.hafta, 'maç', snap.maclar.length, Object.values(snap.takimlar).map(t => t.ad + ':' + t.kadro.length).join(', '));
console.log(JSON.stringify(snap.maclar[0]), JSON.stringify(snap.takvim).slice(0, 400));
