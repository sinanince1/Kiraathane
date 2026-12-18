import fs from 'node:fs'; import { eslesmeler } from '../scripts/yahoo.mjs';
const snap = JSON.parse(fs.readFileSync('test/snap.json', 'utf8')), names = Object.fromEntries(Object.entries(snap.takimlar).map(([no, t]) => [no, t.ad]));
const m = await eslesmeler(snap.lig, snap.hafta - 1, names); snap.gecen = Object.fromEntries(m.flatMap(x => [[x.a, x.sa], [x.b, x.sb]])); fs.writeFileSync('test/snap.json', JSON.stringify(snap)); console.log(Object.keys(snap.gecen).length, JSON.stringify(snap.gecen[4]));
