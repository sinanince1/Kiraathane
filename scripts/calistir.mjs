// Kasa: GitHub Actions her sabah (ve pazar 08.00, salı gecesi) çalıştırır. Sırası:
//  1) Gişe kapanmışsa haftanın kuponlarını herkese aç (gizlilik biter).
//  2) Biten haftayı puanla.
//  3) Oynanan haftanın canlı skorlarını güncelle.
//  4) Pazar: bir sonraki haftanın tahmin gişesini aç. Pazartesi sabahı: o haftanın oranlarını son kez güncelle.
// Puanı kapanış anındaki oranlar belirler (oranlar kapanıştan sonra hiç değişmez).
// FIREBASE_SERVICE_ACCOUNT yoksa kuru çalışır: sadece docs/demo.json yazar (uygulamanın demo modu bunu gösterir).
import fs from 'node:fs';
import { goruntu, eslesmeler, takvim, dateIn, monday, addDays, pageCount } from './yahoo.mjs';
import { oranlar, sonuclar, ozelSonuc, kiyas, skor } from './sim.mjs';
import { bulten } from './bulten.mjs';
const P = p => new URL('../' + p, import.meta.url), CFG = JSON.parse(fs.readFileSync(P('config.json'), 'utf8'));
const LOG = [], log = (...a) => { LOG.push(a.join(' ')); console.log(...a); };
process.on('exit', () => { try { fs.mkdirSync(P('state'), { recursive: true }); fs.writeFileSync(P('state/son-calisma.log'), new Date().toISOString() + '\n' + LOG.join('\n') + '\n'); } catch {} });
const simdi = process.env.SIMDI ? new Date(process.env.SIMDI) : new Date();
const trGun = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Istanbul', weekday: 'short' }).format(simdi); // Sun, Mon...
const trSaat = d => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(d);
const PUAN = CFG.puan;

// Yahoo günü (ABD batı yakası). TR sabahı ABD'de hâlâ dünün akşamı: o günün maçları bittiyse sıradaki gün sayılır.
let gun = process.env.GUN || dateIn('America/Los_Angeles', simdi);
if (!process.env.GUN && !process.env.SNAP) {
  try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${gun.replace(/-/g, '')}`);
    const ev = ((await r.json()).events || []).filter(e => !/postponed|canceled/i.test(e.status?.type?.name || ''));
    const saat = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' }).format(simdi);
    if (ev.length ? ev.every(e => e.status?.type?.completed) : saat >= 12) gun = addDays(gun, 1);
  } catch (e) { console.log('Gün kontrolü yapılamadı, ABD tarihi kullanıldı:', e.message); }
}

let db = null, FV = null, TS = null;
if (process.env.FIREBASE_SERVICE_ACCOUNT || process.env.FIRESTORE_EMULATOR_HOST) {
  const { initializeApp, cert } = await import('firebase-admin/app'), fsMod = await import('firebase-admin/firestore');
  initializeApp(process.env.FIREBASE_SERVICE_ACCOUNT ? { credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) } : { projectId: process.env.GCLOUD_PROJECT || 'demo-kiraathane' });
  db = fsMod.getFirestore(); FV = fsMod.FieldValue; TS = fsMod.Timestamp;
} else log('FIREBASE_SERVICE_ACCOUNT yok: kuru çalışma, sadece docs/demo.json yazılacak.');

// ---------- bildirim (ntfy): ligin ortak kanalı ----------
async function bildir(title, message, tags = ['tea']) {
  if (!process.env.NTFY_TOPIC) return;
  const click = process.env.PAGES_URL || `https://${(process.env.GITHUB_REPOSITORY || '/').split('/')[0]}.github.io/${(process.env.GITHUB_REPOSITORY || '/').split('/')[1]}/`;
  await fetch('https://ntfy.sh/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ topic: process.env.NTFY_TOPIC, title, message, click, tags }) }).then(r => log('Bildirim:', r.status)).catch(e => log('Bildirim gitmedi', e.message));
}
const adMap = snap => Object.fromEntries(Object.entries(snap.takimlar).map(([no, t]) => [no, t.ad]));

// ---------- puan hesabı (saf fonksiyon: test edilir) ----------
// k: { secim: { macId: { k: 'ms_1'|'ms_x'|'ms_2', sk?: 'sk_1_7' } }, ozel: { ozId: 'oz_kral_5' }, takim }
// docs: { macId: maç belgesi (kapanıştaki sel) }, son: { macId: sonuclar() }, ozR: { ozId: { seçenek: 'K'|'Y' } }
export function kuponPuani(k, docs, son, ozR) {
  const detay = {}; let toplam = 0, bilinen = 0, gereken = 0;
  for (const [id, d] of Object.entries(docs)) {
    if (d.ozel || !son[id]) continue; const s = k.secim?.[id] || {}, msVar = ['ms_1', 'ms_x', 'ms_2'].some(x => d.sel?.[x]);
    if (msVar) gereken++;
    const gecerli = s.k && d.sel?.[s.k]; // kendi maçında da her seçenek serbest
    const r = { k: s.k || null, sk: s.sk || null, kp: 0, skp: 0 };
    if (gecerli && son[id].sel[s.k] === 'K') { r.kp = Math.round(PUAN.kazanan * d.sel[s.k].o); bilinen++;
      const skUyum = s.sk && d.sel?.[s.sk] && s.sk.startsWith(s.k === 'ms_1' ? 'sk_1_' : 'sk_2_');
      if (skUyum && son[id].sel[s.sk] === 'K') r.skp = Math.min(PUAN.skorTavan, Math.round(PUAN.skor * d.sel[s.sk].o)); }
    detay[id] = r; toplam += r.kp + r.skp;
  }
  for (const [id, d] of Object.entries(docs)) {
    if (!d.ozel || !ozR[id]) continue; const s = k.ozel?.[id]; if (!s) continue;
    const v = d.sel?.[s], gecerli = !!v, r = { s, op: 0 };
    if (gecerli && ozR[id][s] === 'K') r.op = Math.round(PUAN.ozel * v.o);
    detay[id] = r; toplam += r.op;
  }
  const tam = gereken > 0 && bilinen === gereken; if (tam) toplam += PUAN.tam;
  return { toplam, detay, tam, bilinen, gereken };
}

// ---------- 1) gişe kapandı: kuponları aç ----------
async function kuponlariAc(hafta) {
  const ks = (await db.collection('kuponlar').where('hafta', '==', hafta).get()).docs, w = db.batch();
  for (const d of ks) w.update(d.ref, { acik: true });
  for (const d of (await db.collection('maclar').where('hafta', '==', hafta).get()).docs) w.update(d.ref, { durum: 'kapali' });
  w.set(db.doc('meta/durum'), { hafta, acikHafta: null }, { merge: true }); await w.commit();
  log(`Hafta ${hafta} gişesi kapandı: ${ks.length} kupon herkese açıldı.`);
  await bildir(`Hafta ${hafta}: kuponlar açıldı 👀`, `${ks.length} kişi tahminini yaptı. Kim neye oynamış, Kahve'de.`, ['eyes']);
}

// ---------- 2) biten haftayı puanla ----------
export async function puanla(hafta, maclar, adlar = {}) { // maclar: [{a,b,sa,sb}] kesin toplamlar
  const docs = {}, son = {}, ozR = {};
  for (const d of (await db.collection('maclar').where('hafta', '==', hafta).get()).docs) docs[d.id] = d.data();
  if (!Object.keys(docs).length) { log(`Hafta ${hafta}: tahmin tahtası yok, puanlanacak bir şey yok.`); return null; }
  const w = db.batch();
  for (const m of maclar) { const id = `${hafta}_${m.a}_${m.b}`; if (!docs[id]) continue; const s = sonuclar(m.sa, m.sb); son[id] = s;
    w.set(db.doc('maclar/' + id), { durum: 'bitti', sa: m.sa, sb: m.sb, skor: s.skor, kat: s.kat, sonuc: { skor: s.skor, kat: s.kat } }, { merge: true }); }
  for (const [id, d] of Object.entries(docs)) if (d.ozel) { ozR[id] = ozelSonuc(d, maclar); w.set(db.doc('maclar/' + id), { durum: 'bitti', sonucSel: ozR[id] }, { merge: true }); }
  await w.commit();
  const kuponlar = (await db.collection('kuponlar').where('hafta', '==', hafta).get()).docs, sonuc = [];
  let vurgun = null;
  for (const d of kuponlar) await db.runTransaction(async tx => {
    const k = (await tx.get(d.ref)).data(); if (k.durum === 'bitti') return;
    const r = kuponPuani(k, docs, son, ozR), pz = db.doc('puanlar/' + k.uid);
    tx.update(d.ref, { durum: 'bitti', acik: true, puan: r.toplam, detay: r.detay, tam: r.tam, bilinen: r.bilinen, gereken: r.gereken });
    tx.set(pz, { takim: k.takim, toplam: FV.increment(r.toplam), haftalar: { [hafta]: r.toplam }, ...(r.tam ? { tamSayi: FV.increment(1) } : {}) }, { merge: true });
    sonuc.push({ takim: k.takim, puan: r.toplam, tam: r.tam, bilinen: r.bilinen });
    for (const [id, x] of Object.entries(r.detay)) { const p = (x.kp || 0) + (x.skp || 0) + (x.op || 0); if (p && (!vurgun || p > vurgun.puan)) vurgun = { takim: k.takim, puan: p, mac: id }; }
  });
  sonuc.sort((a, b) => b.puan - a.puan);
  const dolduran = new Set(kuponlar.map(d => d.data().takim)), doldurmayan = Object.keys(adlar).map(Number).filter(no => !dolduran.has(no));
  const ozet = { hafta, kupon: sonuc.length, kral: sonuc[0] ? { takim: sonuc[0].takim, puan: sonuc[0].puan } : null,
    dip: sonuc.length > 1 ? { takim: sonuc.at(-1).takim, puan: sonuc.at(-1).puan } : null, vurgun, tam: sonuc.filter(x => x.tam).map(x => x.takim), doldurmayan, sira: sonuc.map(x => ({ takim: x.takim, puan: x.puan })) };
  await db.doc('meta/durum').set({ haftaSonu: ozet }, { merge: true });
  log(`Hafta ${hafta} puanlandı: ${sonuc.length} kupon. Birinci: ${adlar[ozet.kral?.takim] || '-'} ${ozet.kral?.puan ?? ''}`);
  if (sonuc.length) await bildir(`Hafta ${hafta} puanlandı 🏆`, [ozet.kral ? `Haftanın birincisi: ${adlar[ozet.kral.takim] || ''} (${ozet.kral.puan} puan)` : '', ozet.tam.length ? `Tam isabet: ${ozet.tam.map(t => adlar[t]).join(', ')}` : '',
    vurgun ? `En büyük vurgun: ${adlar[vurgun.takim] || ''} tek tahminden ${vurgun.puan} puan` : '', ozet.dip ? `Sonuncu: ${adlar[ozet.dip.takim] || ''} (${ozet.dip.puan})` : ''].filter(Boolean).join('\n'), ['trophy']);
  return ozet;
}

// ---------- tahta belgeleri ----------
function tahta(snap, SIM, { onHafta }) {
  const docs = {};
  for (const m of SIM.maclar) { const k = kiyas(m.sa, m.sb), bos = m.sa.every(x => !x) && m.sb.every(x => !x);
    docs[`${snap.hafta}_${m.a}_${m.b}`] = { hafta: snap.hafta, a: m.a, b: m.b, an: snap.takimlar[m.a].ad, bn: snap.takimlar[m.b].ad, sa: m.sa, sb: m.sb, skor: bos ? [0, 0, 0] : skor(k), kat: bos ? k.map(() => 0) : k, bekA: m.bek[0], bekB: m.bek[1], kalan: m.kalan, P: m.P.ms, sel: m.sel }; }
  for (const z of SIM.ozel) { if (onHafta) z.simdi = {}; docs[`${snap.hafta}_oz_${z.kat}`] = { hafta: snap.hafta, ozel: true, a: 0, b: 0, an: z.baslik, bn: '', ...z }; }
  return docs;
}
async function gecenToplam(snap, hafta) { // özel bahislerde "Geçen hafta ..." bilgisi
  try { const m = await eslesmeler(CFG.lig, hafta, adMap(snap)); return Object.fromEntries(m.flatMap(x => [[x.a, x.sa], [x.b, x.sb]])); } catch (e) { log('Geçen hafta okunamadı:', e.message); return {}; }
}

// ---------- 4) tahmin gişesi: aç ya da güncelle ----------
async function gisheAc(N, gecenHafta, mevcut, hazir = null, yeni = !mevcut) {
  // mevcut: hafta başladı sayılır (pazartesi sabahı güncelleme), değilse bir sonraki pazartesiden başlayan hafta açılır
  const bas = mevcut ? monday(gun) : addDays(monday(gun), 7), gunler = []; for (let i = 0; i < 7; i++) gunler.push(addDays(bas, i));
  const snap = hazir && hazir.hafta === N ? structuredClone(hazir) : process.env.ACIK_SNAP ? JSON.parse(fs.readFileSync(process.env.ACIK_SNAP, 'utf8')) : await goruntu(CFG.lig, bas); /* ACIK_SNAP: test için kayıtlı görüntü */ if (snap.hafta !== N) throw new Error(`hafta uyuşmadı: beklenen ${N}, Yahoo ${snap.hafta}`);
  for (const m of snap.maclar) { m.sa = m.sa.map(() => 0); m.sb = m.sb.map(() => 0); } // hafta başlamadı: herkes sıfırdan
  snap.takvim = await takvim(gunler);
  const ilk = gunler.map(g => snap.takvim[g]?.ilk).filter(Boolean).sort()[0]; if (!ilk) throw new Error('haftada maç bulunamadı');
  const kapanis = process.env.KAPANIS ? new Date(process.env.KAPANIS) : new Date(new Date(ilk).getTime() - 5 * 60e3); // KAPANIS: demo için elle kapanış
  if (simdi >= kapanis) { log(`Hafta ${N} gişesi zaten kapanmış olmalı; açılmadı.`); return null; }
  const gecen = await gecenToplam(snap, gecenHafta);
  if (process.env.KAYDET) fs.writeFileSync(process.env.KAYDET, JSON.stringify(snap));
  const SIM = oranlar(snap, { sim: CFG.sim, gecen, form: CFG.onHaftaForm ?? 0.2 }), docs = tahta(snap, SIM, { onHafta: true });
  const F = { hafta: N, durum: 'hafta başlamadı, herkes 7 maçın kazananını tahmin edecek', ozel_bahisler: SIM.ozel.filter(z => z.sec.length).map(z => z.baslik),
    maclar: Object.entries(docs).filter(([, d]) => !d.ozel).map(([id, d]) => ({ id, a: d.an, b: d.bn, skor: [0, 0], o1: d.sel.ms_1?.o, oX: d.sel.ms_x?.o, o2: d.sel.ms_2?.o, p1: Math.round(d.P[0] * 100), p2: Math.round(d.P[2] * 100), oyuncu_maci: d.kalan })) };
  const B = await bulten(F, CFG);
  const meta = { acikHafta: N, acikGun: dateIn('Europe/Istanbul', simdi), haftaBas: bas, haftaBit: addDays(bas, 6), puan: PUAN, seviyeler: CFG.seviyeler,
    takimlar: Object.fromEntries(Object.entries(snap.takimlar).map(([no, t]) => [no, { ad: t.ad, rekor: t.rekor || '', sira: t.sira || null }])), bulten: B };
  if (db) {
    const w = db.batch(), kap = TS.fromDate(kapanis), gnc = TS.fromDate(simdi);
    for (const [id, d] of Object.entries(docs)) w.set(db.doc('maclar/' + id), { ...d, durum: 'acik', kapanis: kap, guncel: gnc });
    const M = { ...meta, kapanis: kap, guncel: gnc }; w.set(db.doc('meta/durum'), M, { mergeFields: Object.keys(M) }); /* alanların tamamı yenilenir, eski bülten satırları kalmaz */ w.set(db.doc('ozel/ayar'), { ntfy: process.env.NTFY_TOPIC || '' }, { merge: true }); await w.commit();
    if (yeni || process.env.DEMO_AC) await bildir(`Hafta ${N} gişesi açıldı ☕`, `${B.giris}\nKapanış: ${trSaat(kapanis)}`);
    log(`Hafta ${N} tahmin tahtası ${mevcut ? 'güncellendi' : 'açıldı'}. Kapanış ${kapanis.toISOString()} (TR ${trSaat(kapanis)}).`);
  } else {
    fs.writeFileSync(P('docs/demo.json'), JSON.stringify({ meta: { ...meta, hafta: N - 1, kapanis: kapanis.getTime(), guncel: simdi.getTime() }, maclar: Object.entries(docs).map(([id, d]) => ({ id, ...d, durum: 'acik', kapanis: kapanis.getTime() })) }));
    log('docs/demo.json yazıldı. Kapanış:', kapanis.toISOString());
  }
  return kapanis;
}

// ---------- 3) oynanan haftanın canlı durumu (oranlar donuk kalır) ----------
async function canli(snap) {
  const ids = (await db.collection('maclar').where('hafta', '==', snap.hafta).get()).docs; if (!ids.length) return;
  const pzt = monday(snap.gun), bitis = CFG.haftaBitis?.[snap.hafta] || addDays(pzt, 6), gunler = []; for (let d = snap.gun; d <= bitis; d = addDays(d, 1)) gunler.push(d);
  snap.takvim = await takvim(gunler); const SIM = oranlar(snap, { sim: 2000 }), docs = tahta(snap, SIM, { onHafta: false }), w = db.batch(), gnc = TS.fromDate(simdi);
  for (const d of ids) { const o = d.data(), y = docs[d.id]; if (!y || o.durum === 'bitti') continue;
    w.set(d.ref, o.ozel ? { simdi: y.simdi, guncel: gnc } : { sa: y.sa, sb: y.sb, skor: y.skor, kat: y.kat, bekA: y.bekA, bekB: y.bekB, kalan: y.kalan, P: y.P, guncel: gnc }, { merge: true }); }
  w.set(db.doc('meta/durum'), { hafta: snap.hafta, gun: snap.gun, guncel: gnc }, { merge: true }); await w.commit();
  log(`Hafta ${snap.hafta} canlı skorlar güncellendi (${gun}).`);
}

// ---------- ana akış ----------
async function main() {
  let meta = db ? (await db.doc('meta/durum').get()).data() || {} : {};
  const kapanis = meta.kapanis?.toDate?.();
  // 1) gişe kapandıysa kuponları aç
  if (db && meta.acikHafta && kapanis && (simdi >= kapanis || process.env.ISINLAN)) { await kuponlariAc(meta.acikHafta); meta = (await db.doc('meta/durum').get()).data(); }
  if (process.env.SADECE_AC) return;
  if (process.env.DEMO_AC) { // demo: GUN'deki haftanın gişesini o pazartesi sabahıymış gibi aç (oranlar hafta başı, toplamlar sıfır)
    const snap = await goruntu(CFG.lig, monday(gun)); log(`Demo: hafta ${snap.hafta} (${monday(gun)}) hafta başıymış gibi açılıyor.`);
    gun = monday(gun); await gisheAc(snap.hafta, snap.hafta - 1, true, snap); return; }
  if (process.env.HATIRLAT) { // pazar akşamı ve pazartesi akşamı: kuponunu doldurmayanlara hatırlatma
    if (!meta.acikHafta || !kapanis || simdi >= kapanis) return log('Açık gişe yok, hatırlatma atlandı.');
    const dolu = new Set((await db.collection('girisler').where('hafta', '==', meta.acikHafta).get()).docs.map(d => d.data().takim));
    const kalan = Object.entries(meta.takimlar || {}).filter(([no]) => !dolu.has(+no)).map(([, t]) => t.ad);
    log(`Hatırlatma: ${dolu.size} dolu, ${kalan.length} boş.`);
    if (kalan.length) await bildir(trGun === 'Mon' ? `Son saatler · Hafta ${meta.acikHafta} ⏳` : `Gişe açık · Hafta ${meta.acikHafta} ☕`, `Kapanış: ${trSaat(kapanis)}
Kuponu boş olan: ${kalan.join(', ')}`, ['hourglass']);
    return; }
  // Yahoo'nun bugünkü görüntüsü (oynanan hafta)
  const kayitli = process.env.SNAP ? JSON.parse(fs.readFileSync(process.env.SNAP, 'utf8')) : null;
  const snap = kayitli || (process.env.ACIK_SNAP && !db ? { hafta: JSON.parse(fs.readFileSync(process.env.ACIK_SNAP, 'utf8')).hafta - 1, takimlar: {} } : await goruntu(CFG.lig, gun)); log(`Yahoo günü ${gun} (TR ${trGun}), hafta ${snap.hafta}, ${pageCount} sayfa okundu.`);
  if (!db) { await gisheAc(snap.hafta + 1, snap.hafta, false); return; } // kuru çalışma: demo tahtası
  // 2) biten haftaları puanla
  const sonuclanan = meta.sonuclanan ?? snap.hafta - 1;
  for (let h = Math.max(sonuclanan + 1, snap.hafta - 2); h < snap.hafta; h++) { await puanla(h, await eslesmeler(CFG.lig, h, adMap(snap)), adMap(snap)); await db.doc('meta/durum').set({ sonuclanan: h }, { merge: true }); }
  if (meta.sonuclanan == null) await db.doc('meta/durum').set({ sonuclanan: snap.hafta - 1 }, { merge: true });
  meta = (await db.doc('meta/durum').get()).data() || {};
  // 4a) pazartesi sabahı: bu haftanın gişesi hâlâ açıksa oranları son kez güncelle
  if (meta.acikHafta === snap.hafta && simdi < meta.kapanis.toDate()) {
    if (meta.acikGun === dateIn('Europe/Istanbul', simdi) && !process.env.YENILE) log(`Hafta ${snap.hafta} oranları bugün zaten güncellendi.`);
    else await gisheAc(snap.hafta, snap.hafta - 1, true, snap);
    return;
  }
  // 3) oynanan haftanın canlı skorları
  await canli(snap);
  // 4b) pazar (TR): bir sonraki haftanın gişesini aç
  const N = snap.hafta + 1;
  if ((trGun === 'Sun' || process.env.ZORLA_AC) && (meta.acikHafta !== N || process.env.YENILE)) await gisheAc(N, snap.hafta, false, null, meta.acikHafta !== N); // YENILE: pazar günü açık gişenin oranlarını tazele
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { log('::error::' + e.message); process.exit(/status 999/.test(e.message) ? 0 : 1); });
