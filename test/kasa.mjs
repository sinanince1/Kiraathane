// Kasa testi (emülatörde): GUN=2026-12-22 npx firebase emulators:exec --only firestore --project demo-kiraathane "node test/kasa.mjs"
process.env.GUN ||= '2026-12-22';
const { puanla, kuponPuani } = await import('../scripts/calistir.mjs'); const { getFirestore } = await import('firebase-admin/firestore'); const db = getFirestore();
const { sonuclar } = await import('../scripts/sim.mjs');
let ok = 0, bad = 0; const E = (ad, x, y) => { const s = JSON.stringify(x) === JSON.stringify(y); s ? ok++ : bad++; console.log(s ? '  ✓' : '  ✗', ad, s ? '' : `→ ${JSON.stringify(x)} ≠ ${JSON.stringify(y)}`); };
// A, 9 kategoride B'yi 7-2 yener: [fgm,fga,ftm,fta,3pm,pts,reb,ast,st,blk,to]
const A = [200, 400, 80, 100, 50, 500, 200, 120, 30, 20, 60], B = [180, 400, 70, 100, 55, 450, 180, 100, 35, 15, 70]; // B: 3PTM ve ST alır → A 7-2
const H = 9, docs = {
  '9_4_9': { hafta: H, a: 4, b: 9, sel: { ms_1: { o: 1.8 }, ms_x: { o: 15 }, ms_2: { o: 2.1 }, sk_1_7: { o: 6.4 }, sk_2_6: { o: 7 } } },
  '9_1_3': { hafta: H, a: 1, b: 3, sel: { ms_1: { o: 1.3 }, ms_2: { o: 3.6 }, sk_1_9: { o: 22 } } },
  '9_oz_i_pts': { hafta: H, ozel: true, kat: 'i_pts', sec: ['oz_kral_4', 'oz_kral_1'], sel: { oz_kral_4: { o: 4.2, y: 4 }, oz_kral_1: { o: 3.1, y: 1 } } } };
const maclar = [{ a: 4, b: 9, sa: A, sb: B }, { a: 1, b: 3, sa: A.map(x => x * 1.5), sb: B }]; // 1 numara 9-0'a yakın kazanır
const son = { '9_4_9': sonuclar(A, B), '9_1_3': sonuclar(maclar[1].sa, B) };
console.log('Sonuçlar'); E('4-9 skoru 7-2', son['9_4_9'].skor.slice(0, 2), [7, 2]);
const { ozelSonuc } = await import('../scripts/sim.mjs'); const ozR = { '9_oz_i_pts': ozelSonuc(docs['9_oz_i_pts'], maclar) };
console.log('Puan hesabı');
let r = kuponPuani({ takim: 12, secim: { '9_4_9': { k: 'ms_1', sk: 'sk_1_7' }, '9_1_3': { k: 'ms_1' } }, ozel: { '9_oz_i_pts': 'oz_kral_1' } }, docs, son, ozR);
E('kazanan 10×1.8=18, skor min(50, 5×6.4=32)=32', [r.detay['9_4_9'].kp, r.detay['9_4_9'].skp], [18, 32]);
E('ikinci maç 13', r.detay['9_1_3'].kp, 13);
E('özel 10×3.1=31', r.detay['9_oz_i_pts'].op, 31);
E('tam isabet +50, toplam 18+32+13+31+50', [r.tam, r.toplam], [true, 144]);
r = kuponPuani({ takim: 12, secim: { '9_4_9': { k: 'ms_2' }, '9_1_3': { k: 'ms_1', sk: 'sk_1_9' } }, ozel: {} }, docs, son, ozR);
E('yanlış tahmin 0, skor tavanı 50 (5×22=110)', [r.detay['9_4_9'].kp, r.detay['9_1_3'].skp, r.tam], [0, son['9_1_3'].sel.sk_1_9 === 'K' ? 50 : 0, false]);
r = kuponPuani({ takim: 9, secim: { '9_4_9': { k: 'ms_1' } }, ozel: {} }, docs, son, ozR);
E('kendi maçında rakibine oynayan da puan alır', r.detay['9_4_9'].kp, 18);
r = kuponPuani({ takim: 4, secim: { '9_4_9': { k: 'ms_1', sk: 'sk_2_6' } }, ozel: { '9_oz_i_pts': 'oz_kral_4' } }, docs, son, ozR);
E('uyumsuz skor puan almaz, kendi takımına özel serbest', [r.detay['9_4_9'].kp, r.detay['9_4_9'].skp, r.detay['9_oz_i_pts'].op], [18, 0, 0]); // 4 numara sayıda birinci değil
console.log('Emülatörde puanlama');
for (const [id, d] of Object.entries(docs)) await db.doc('maclar/' + id).set({ ...d, durum: 'kapali' });
await db.doc('kuponlar/9_u1').set({ uid: 'u1', takim: 12, hafta: H, acik: true, secim: { '9_4_9': { k: 'ms_1', sk: 'sk_1_7' }, '9_1_3': { k: 'ms_1' } }, ozel: { '9_oz_i_pts': 'oz_kral_1' } });
await db.doc('kuponlar/9_u2').set({ uid: 'u2', takim: 5, hafta: H, acik: true, secim: { '9_4_9': { k: 'ms_2' }, '9_1_3': { k: 'ms_1' } }, ozel: {} });
await db.doc('puanlar/u1').set({ takim: 12, toplam: 100, haftalar: { 8: 100 } });
const adlar = { 1: 'A1', 3: 'A3', 4: 'Adana', 5: 'A5', 9: 'Batı', 12: 'Beşiktaş' };
const oz = await puanla(H, maclar, adlar);
const p1 = (await db.doc('puanlar/u1').get()).data(), p2 = (await db.doc('puanlar/u2').get()).data(), k1 = (await db.doc('kuponlar/9_u1').get()).data();
E('u1 puanı eklendi', [p1.toplam, p1.haftalar], [244, { 8: 100, 9: 144 }]);
E('u2 puanı', p2.toplam, 13);
E('kupon bitti', [k1.durum, k1.puan], ['bitti', 144]);
E('özet: birinci u1, sonuncu u2, tam isabet', [oz.kral, oz.dip, oz.tam], [{ takim: 12, puan: 144 }, { takim: 5, puan: 13 }, [12]]);
E('doldurmayanlar', oz.doldurmayan, [1, 3, 4, 9]);
await puanla(H, maclar, adlar);
E('ikinci puanlama bir şey değiştirmez', (await db.doc('puanlar/u1').get()).data().toplam, 244);
E('maç bitti', (await db.doc('maclar/9_4_9').get()).data().durum, 'bitti');
console.log(`\n${ok} geçti, ${bad} kaldı`); process.exit(bad ? 1 : 0);
