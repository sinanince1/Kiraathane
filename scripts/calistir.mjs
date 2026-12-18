// Günlük çalışma: Yahoo'dan veriyi oku → biten haftayı sonuçlandır, maaşları yatır → oranları hesapla → Firestore'a yaz.
// FIREBASE_SERVICE_ACCOUNT yoksa kuru çalışır: sadece docs/demo.json yazar (uygulamanın demo modu bunu gösterir).
import fs from 'node:fs';
import { goruntu, eslesmeler, takvim, adlar, dateIn, monday, addDays, pageCount } from './yahoo.mjs';
import { oranlar, sonuclar, selSonuc, ozelSonuc, kiyas, skor } from './sim.mjs';
import { bulten } from './bulten.mjs';
const P = p => new URL('../' + p, import.meta.url), CFG = JSON.parse(fs.readFileSync(P('config.json'), 'utf8'));
const LOG = [], log = (...a) => { LOG.push(a.join(' ')); console.log(...a); };
process.on('exit', () => { try { fs.mkdirSync(P('state'), { recursive: true }); fs.writeFileSync(P('state/son-calisma.log'), new Date().toISOString() + '\n' + LOG.join('\n') + '\n'); } catch {} });
const simdi = new Date();
// Yahoo günü (ABD batı yakası). TR sabahı ABD'de hâlâ dünün akşamı: o günün maçları bittiyse sıradaki günün oranları açılır.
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

// ---------- biten haftayı sonuçlandır ----------
export async function sonuclandir(hafta, maclar, adlar = {}) { // maclar: [{a,b,sa,sb}] kesin toplamlar
  const son = {}; let n = 0, odenen = 0;
  for (const m of maclar) { const id = `${hafta}_${m.a}_${m.b}`, s = sonuclar(m.sa, m.sb); son[id] = s;
    await db.doc('maclar/' + id).set({ hafta, a: m.a, b: m.b, durum: 'bitti', sa: m.sa, sb: m.sb, sonuc: { skor: s.skor, kat: s.kat } }, { merge: true }); }
  const ozR = {}; // özel bahisler: belge kimliği → { seçenek: sonuç }
  for (const d of (await db.collection('maclar').where('hafta', '==', hafta).get()).docs) { const o = d.data(); if (!o.ozel) continue; ozR[d.id] = ozelSonuc(o, maclar); await d.ref.set({ durum: 'bitti', sonucSel: ozR[d.id] }, { merge: true }); }
  const bacakSonuc = b => ozR[b.m] ? (ozR[b.m][b.s] || 'I') : son[b.m] ? selSonuc(son[b.m], b.s) : 'I'; // maçı bulunamayan bacak iade
  const acik = (await db.collection('kuponlar').where('durum', '==', 'acik').get()).docs.filter(d => d.data().hafta === hafta);
  for (const d of acik) await db.runTransaction(async tx => {
    const k = (await tx.get(d.ref)).data(); if (k.durum !== 'acik') return;
    const rs = k.bacak.map(bacakSonuc), yatti = rs.includes('Y'), hepsiIade = rs.every(r => r === 'I');
    const carpan = k.bacak.reduce((c, b, i) => c * (rs[i] === 'K' ? b.o : 1), 1), odeme = yatti ? 0 : Math.floor(k.tutar * carpan + 1e-6);
    const durum = yatti ? 'kaybetti' : hepsiIade ? 'iade' : 'kazandi', cz = db.doc('cuzdanlar/' + k.uid);
    tx.update(d.ref, { durum, odeme, sonuc: rs });
    tx.update(cz, { bakiye: FV.increment(odeme), kar: FV.increment(odeme - k.tutar), ...(durum === 'kazandi' ? { kazanan: FV.increment(1) } : durum === 'kaybetti' ? { kaybeden: FV.increment(1) } : {}) });
    n++; odenen += odeme;
  });
  // Seri: üst üste 3 hafta kârda kapatana ikram, üst üste 3 hafta zararda kapatana teselli çayı
  const net = {}; let vurgun = null; for (const d of (await db.collection('kuponlar').where('hafta', '==', hafta).get()).docs) { const k = d.data(); if (k.durum !== 'acik' && k.durum !== 'iade') net[k.uid] = (net[k.uid] || 0) + k.odeme - k.tutar;
    if (k.durum === 'kazandi' && (!vurgun || k.odeme > vurgun.odeme)) vurgun = { takim: k.takim, odeme: k.odeme, tutar: k.tutar, secim: k.bacak.length }; }
  const oduller = [];
  for (const d of (await db.collection('cuzdanlar').get()).docs) await db.runTransaction(async tx => {
    const c = (await tx.get(d.ref)).data(); if ((c.seriHafta || 0) >= hafta) return;
    const x = net[d.id] || 0; let seri = x > 0 ? Math.max(c.seri || 0, 0) + 1 : x < 0 ? Math.min(c.seri || 0, 0) - 1 : 0, ek = 0, tur = null;
    if (seri >= 3) { ek = CFG.seriIkram; tur = 'ikram'; seri = 0; } else if (seri <= -3) { ek = CFG.teselliCayi; tur = 'teselli'; seri = 0; }
    tx.update(d.ref, { seri, seriHafta: hafta, ...(ek ? { bakiye: FV.increment(ek), ikram: FV.increment(ek) } : {}) });
    if (tur) oduller.push({ takim: c.takim, tur, jeton: ek });
  });
  // haftanın en iyisi / en kötüsü (o hafta kupon oynayanlar arasında)
  const cz = Object.fromEntries((await db.collection('cuzdanlar').get()).docs.map(d => [d.id, d.data().takim])), sirali = Object.entries(net).sort((a, b) => b[1] - a[1]);
  const ozet = { hafta, kupon: n, odenen, oduller, vurgun, kral: sirali[0] && sirali[0][1] > 0 ? { takim: cz[sirali[0][0]], net: sirali[0][1] } : null, dip: sirali.length && sirali.at(-1)[1] < 0 ? { takim: cz[sirali.at(-1)[0]], net: sirali.at(-1)[1] } : null };
  if (n || oduller.length) await db.doc('meta/durum').set({ haftaSonu: ozet }, { merge: true });
  log(`Hafta ${hafta} sonuçlandı: ${maclar.length} maç, ${n} kupon, ${odenen} jeton ödendi, ${oduller.length} seri ödülü.`);
  if (n) await bildir(`Hafta ${hafta} kuponları sonuçlandı 🎲`, [`${n} kupon, ${odenen} jeton dağıtıldı.`, ozet.kral ? `Haftanın kralı: ${adlar[ozet.kral.takim] || ''} (+${ozet.kral.net})` : '', ozet.dip ? `Haftanın enayisi: ${adlar[ozet.dip.takim] || ''} (${ozet.dip.net})` : '', vurgun ? `En büyük vurgun: ${adlar[vurgun.takim] || ''} ${vurgun.tutar} → ${vurgun.odeme}` : '', ...oduller.map(o => `${adlar[o.takim] || ''}: ${o.tur === 'ikram' ? 'seri ikramı' : 'teselli çayı'} +${o.jeton}`)].filter(Boolean).join('\n'), ['game_die']);
  return ozet;
}
export async function cikartmaOde() { // atılan çıkartmaların jetonu kupon sahibine geçer
  let n = 0; for (const d of (await db.collection('cikartmalar').where('odendi', '==', false).get()).docs) await db.runTransaction(async tx => {
    const c = (await tx.get(d.ref)).data(); if (c.odendi) return; const cz = db.doc('cuzdanlar/' + c.alici), var_ = (await tx.get(cz)).exists;
    if (var_) tx.update(cz, { bakiye: FV.increment(CFG.cikartma), cay: FV.increment(CFG.cikartma) }); tx.update(d.ref, { odendi: true }); n++; });
  if (n) log(`${n} çıkartmanın jetonu kupon sahiplerine yatırıldı.`);
}
export async function maasYatir(hafta) { // yeni hafta başında herkese maaş; parası bitmiş olana iflas damgası
  const acikSahip = new Set((await db.collection('kuponlar').where('durum', '==', 'acik').get()).docs.map(d => d.data().uid)); let n = 0;
  for (const d of (await db.collection('cuzdanlar').get()).docs) await db.runTransaction(async tx => {
    const c = (await tx.get(d.ref)).data(); if ((c.maasHafta || 0) >= hafta) return;
    const iflas = c.bakiye < CFG.minKupon && !acikSahip.has(d.id);
    tx.update(d.ref, { bakiye: FV.increment(CFG.maas), maas: FV.increment(CFG.maas), maasHafta: hafta, ...(iflas ? { iflas: FV.increment(1) } : {}) }); n++;
  });
  log(`Hafta ${hafta} maaşları yatırıldı: ${n} cüzdan × ${CFG.maas}.`);
}

// ---------- ana akış ----------
let gecenMac = null;
async function main() {
  if (db && !process.env.YENILE) { const d = (await db.doc('meta/durum').get()).data(); if (d?.gun === gun) { log(`Bugünün (${gun}) oranları zaten yayında; atlandı. Yenilemek için elle çalıştırırken "yenile" kutusunu işaretle.`); return; } }
  const kayitli = process.env.SNAP ? JSON.parse(fs.readFileSync(process.env.SNAP, 'utf8')) : null; // test: kayıtlı görüntüden çalış
  const snap = kayitli || await goruntu(CFG.lig, gun), pzt = monday(snap.gun), bitis = CFG.haftaBitis?.[snap.hafta] || addDays(pzt, 6);
  const gunler = []; for (let d = snap.gun; d <= bitis; d = addDays(d, 1)) gunler.push(d);
  if (!kayitli) snap.takvim = await takvim([...gunler, addDays(bitis, 1)]); const yarin = snap.takvim[addDays(bitis, 1)]; if (!gunler.includes(addDays(bitis, 1))) delete snap.takvim[addDays(bitis, 1)];
  log(`Yahoo günü ${gun}, hafta ${snap.hafta} (${pzt} – ${bitis}), ${snap.maclar.length} maç, ${pageCount} sayfa okundu.`);
  const ilk = snap.takvim[snap.gun]?.ilk ? new Date(snap.takvim[gun].ilk) : null;
  if (ilk && simdi >= ilk && !process.env.ZORLA && !kayitli) { log('::warning::Bugünün maçları başlamış; canlı veriyle oran yayınlanmaz. Gişe bir sonraki sabah çalışmasına kadar kapalı kalır.'); return; }
  // gişe kapanışı: bugünün ilk maçından 5 dk önce; bugün maç yoksa sıradaki maç gününün ilk maçı
  const sonraki = gunler.map(g => snap.takvim[g]?.ilk).filter(Boolean).sort()[0] || yarin?.ilk;
  const kapanis = new Date((sonraki ? new Date(sonraki).getTime() : simdi.getTime() + 20 * 3600e3) - 5 * 60e3);

  if (db) {
    const durum = (await db.doc('meta/durum').get()).data() || {};
    // biten haftalar (normalde sadece Pazartesi: bir önceki hafta)
    for (let h = Math.max((durum.sonuclanan || snap.hafta - 1) + 1, snap.hafta - 2); h < snap.hafta; h++) {
      const names = Object.fromEntries(Object.entries(snap.takimlar).map(([no, t]) => [no, t.ad]));
      const kesin = await eslesmeler(CFG.lig, h, names); if (h === snap.hafta - 1) gecenMac = kesin;
      await sonuclandir(h, kesin, names); await db.doc('meta/durum').set({ sonuclanan: h }, { merge: true });
    }
    if (durum.sonuclanan == null) await db.doc('meta/durum').set({ sonuclanan: snap.hafta - 1 }, { merge: true }); // ilk kurulum
    if (durum.hafta != null && durum.hafta < snap.hafta) await maasYatir(snap.hafta);
    await cikartmaOde();
  }

  // geçen haftanın kesin toplamları (özel bahislerde "Geçen hafta ..." bilgisi): haftada bir kez okunur, meta'da saklanır
  let gecen = snap.gecen || null; const eskiMeta = db ? (await db.doc('meta/durum').get()).data() : null;
  if (!gecen && eskiMeta?.gecen?.hafta === snap.hafta - 1) gecen = eskiMeta.gecen.t;
  if (!gecen && snap.hafta > 1 && !kayitli) { try { gecenMac = gecenMac || await eslesmeler(CFG.lig, snap.hafta - 1, Object.fromEntries(Object.entries(snap.takimlar).map(([no, t]) => [no, t.ad]))); gecen = Object.fromEntries(gecenMac.flatMap(m => [[m.a, m.sa], [m.b, m.sb]])); } catch (e) { log('Geçen hafta okunamadı:', e.message); } }
  const SIM = oranlar(snap, { sim: CFG.sim, gecen: gecen || {} }), O = SIM.maclar, docs = {};
  for (const m of O) { const k = kiyas(m.sa, m.sb), bos = m.sa.every(x => !x) && m.sb.every(x => !x);
    docs[`${snap.hafta}_${m.a}_${m.b}`] = { hafta: snap.hafta, a: m.a, b: m.b, an: snap.takimlar[m.a].ad, bn: snap.takimlar[m.b].ad, durum: 'acik', sa: m.sa, sb: m.sb, skor: bos ? [0, 0, 0] : skor(k), kat: bos ? k.map(() => 0) : k, bekA: m.bek[0], bekB: m.bek[1], kalan: m.kalan, sel: m.sel }; }
  for (const z of SIM.ozel) docs[`${snap.hafta}_oz_${z.kat}`] = { hafta: snap.hafta, ozel: true, a: 0, b: 0, an: z.baslik, bn: '', durum: 'acik', ...z };
  const F = { hafta: snap.hafta, ozel_bahisler: SIM.ozel.filter(z => z.sec.length).map(z => z.baslik), kalan_gun: gunler.length, maclar: Object.entries(docs).filter(([, d]) => !d.ozel).map(([id, d]) => ({ id, a: d.an, b: d.bn, skor: d.skor.slice(0, 2), o1: d.sel.ms_1?.o, oX: d.sel.ms_x?.o, o2: d.sel.ms_2?.o, p1: d.sel.ms_1?.p, p2: d.sel.ms_2?.p, kalan_oyuncu_maci: d.kalan })) };
  if (db) { const cz = (await db.collection('cuzdanlar').get()).docs.map(d => d.data()), ac = (await db.collection('kuponlar').where('durum', '==', 'acik').get()).docs.map(d => d.data());
    F.lig = { acik_kupon: ac.length, ortadaki_jeton: ac.reduce((s, k) => s + k.tutar, 0), en_zengin: cz.sort((a, b) => b.bakiye - a.bakiye).slice(0, 3).map(c => `${snap.takimlar[c.takim]?.ad}: ${c.bakiye}`), parasi_biten: cz.filter(c => c.bakiye < CFG.minKupon).map(c => snap.takimlar[c.takim]?.ad) }; }
  const B = await bulten(F, CFG);
  const meta = { hafta: snap.hafta, ...(gecen ? { gecen: { hafta: snap.hafta - 1, t: gecen } } : {}), gun, haftaBas: pzt, haftaBit: bitis, ayar: { baslangic: CFG.baslangic, maas: CFG.maas, minKupon: CFG.minKupon, cikartma: CFG.cikartma },
    takimlar: Object.fromEntries(Object.entries(snap.takimlar).map(([no, t]) => [no, { ad: t.ad, rekor: t.rekor || '', sira: t.sira || null }])), bulten: B };

  if (db) {
    const w = db.batch(), kap = TS.fromDate(kapanis), gnc = TS.fromDate(simdi);
    for (const [id, d] of Object.entries(docs)) w.set(db.doc('maclar/' + id), { ...d, kapanis: kap, guncel: gnc });
    w.set(db.doc('meta/durum'), { ...meta, kapanis: kap, guncel: gnc }, { merge: true }); w.set(db.doc('ozel/ayar'), { ntfy: process.env.NTFY_TOPIC || '' }, { merge: true }); await w.commit();
    await bildir(`Gişe açıldı · Hafta ${snap.hafta} ☕`, `${B.giris}\nKapanış: ${new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(kapanis)}`);
    log(`Oranlar yayınlandı. Gişe ${kapanis.toISOString()} (TR ${new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' }).format(kapanis)}) kapanır.`);
  } else {
    fs.writeFileSync(P('docs/demo.json'), JSON.stringify({ meta: { ...meta, kapanis: kapanis.getTime(), guncel: simdi.getTime() }, maclar: Object.entries(docs).map(([id, d]) => ({ id, ...d, kapanis: kapanis.getTime() })) }));
    log('docs/demo.json yazıldı. Kapanış:', kapanis.toISOString());
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { log('::error::' + e.message); process.exit(/status 999/.test(e.message) ? 0 : 1); });
