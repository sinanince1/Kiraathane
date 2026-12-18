// Kasa tarafı: sonuçlandırma, özel bahis, seri ödülü ve maaş (emülatörde, kurallar testinden sonra çalışır)
process.env.GCLOUD_PROJECT = 'demo-kiraathane';
const { sonuclandir, maasYatir, cikartmaOde } = await import('../scripts/calistir.mjs'); const { getFirestore } = await import('firebase-admin/firestore'); const db = getFirestore();
const fs = await import('node:fs'); const demo = JSON.parse(fs.readFileSync('docs/demo.json', 'utf8'));
// uydurma kesin sonuçlar: beklenen toplamlar (bek) kesinleşmiş gibi
const maclar = demo.maclar.filter(m => !m.ozel).map(m => ({ a: m.a, b: m.b, sa: m.bekA.map(Math.round), sb: m.bekB.map(Math.round) }));
const kazan = maclar.find(m => m.a === 7 && m.b === 12); kazan.sa = [50, 100, 20, 20, 30, 300, 100, 80, 20, 10, 10]; kazan.sb = [40, 100, 10, 20, 20, 200, 90, 70, 10, 5, 20]; // Alabama 9-0
await db.doc('cuzdanlar/u2').set({ seri: 2 }, { merge: true }); await db.doc('cuzdanlar/u1').set({ seri: -2 }, { merge: true }); // önceki iki hafta: u2 kârda, u1 zararda
const ozet = await sonuclandir(8, maclar, { 4: 'Adana Heat', 7: 'ALABAMA SWINGERS' }); console.log('özet', JSON.stringify(ozet));
for (const d of (await db.collection('maclar').where('hafta', '==', 8).get()).docs) if (d.data().ozel) console.log('özel sonuç', d.id, JSON.stringify(d.data().sonucSel));
for (const d of (await db.collection('kuponlar').get()).docs) { const k = d.data(); console.log(d.id, k.uid, k.bacak.map(b => b.m + ':' + b.s + '@' + b.o).join(' + '), 'tutar', k.tutar, '→', k.durum, k.odeme, k.sonuc.join('')); }
await sonuclandir(8, maclar); // ikinci kez: hiçbir şey değişmemeli
await cikartmaOde(); await cikartmaOde(); // u1'e 2 çıkartma × 5 jeton, ikinci çağrı bir şey yapmamalı
await maasYatir(9); await maasYatir(9);
for (const d of (await db.collection('cuzdanlar').get()).docs) console.log(d.id, JSON.stringify(d.data()));
process.exit(0);
