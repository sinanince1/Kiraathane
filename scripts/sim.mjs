// Oran motoru: haftanın kalan günlerini oyuncu-maç düzeyinde binlerce kez simüle eder, olasılıkları orana çevirir.
// Girdi: goruntu() çıktısı + takvim. Çıktı: maç başına olasılıklar ve seçenek (sel) tablosu.
import { kisa } from './yahoo.mjs';
export const KAT = ['fg', 'ft', 'tpm', 'pts', 'reb', 'ast', 'st', 'blk', 'to'];
export const KAT_AD = { fg: 'FG%', ft: 'FT%', tpm: '3PTM', pts: 'PTS', reb: 'REB', ast: 'AST', st: 'ST', blk: 'BLK', to: 'TO' };
const SLOTS = ['PG', 'SG', 'G', 'SF', 'PF', 'F', 'C', 'C', 'Util', 'Util'];
const YOK = p => /^(O|INJ|NA|SUSP|OFS)$/.test(p.st || '');
const oynar = p => /^(GTD|DTD|Q)$/.test(p.st || '') ? 0.55 : p.st === 'P' ? 0.85 : 0.95; // sahaya çıkma ihtimali
const deger = s => s[5] / 10 + s[6] / 5 + s[7] / 4 + s[4] / 1.5 + s[8] + s[9] - s[10] / 1.5 + (s[0] - .47 * s[1]) / 2 + (s[2] - .78 * s[3]) / 2;
const el = (pos, s) => s === 'Util' ? true : s === 'G' ? pos.some(x => x === 'PG' || x === 'SG') : s === 'F' ? pos.some(x => x === 'SF' || x === 'PF') : pos.includes(s);
function diz(list) { // o gün maçı olanları 10 yere en değerliden başlayarak yerleştir (eşleştirme)
  const L = list.slice().sort((a, b) => b.v - a.v), own = new Array(SLOTS.length).fill(-1);
  const tryA = (i, seen) => { for (let s = 0; s < SLOTS.length; s++) { if (seen[s] || !el(L[i].pos, SLOTS[s])) continue; seen[s] = 1; if (own[s] < 0 || tryA(own[s], seen)) { own[s] = i; return true; } } return false; };
  L.forEach((p, i) => tryA(i, [])); return own.filter(k => k >= 0).map(k => L[k]);
}
// rastgele sayılar
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let R = Math.random;
const norm = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.283185307 * R());
const pois = l => { if (l <= 0) return 0; if (l > 40) return Math.max(0, Math.round(l + Math.sqrt(l) * norm())); const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= R(); } while (p > L); return k - 1; };
const binom = (n, p) => { let k = 0; for (let i = 0; i < n; i++) if (R() < p) k++; return k; };

// Takımın kalan haftadaki oyuncu-maç listesi
function plan(takim, gunler, takvim) {
  const aktif = takim.kadro.filter(p => !YOK(p) && p.gp > 0 && p.mpg > 0).map(p => ({ ...p, v: deger(p.s), nba: kisa(p.t) }));
  const out = [];
  for (const g of gunler) { const oyn = new Set(takvim[g]?.takimlar || []); for (const p of diz(aktif.filter(p => oyn.has(p.nba)))) out.push(p); }
  return out;
}
let FORM = 0.07;
function ornek(planL, bas, t) { // t: 11'lik toplam dizisi (üzerine eklenir)
  for (let k = 0; k < 11; k++) t[k] = bas[k];
  const form = Math.exp(FORM * norm()); // takımın haftalık formu: kadro hamleleri, dinlendirme gibi modelin göremediği şeyler
  for (const p of planL) {
    if (R() > oynar(p)) continue;
    const m = form * Math.exp(0.22 * norm() - 0.0242), s = p.s; // süre/rol oynaklığı (ortalama 1)
    const fga = pois(s[1] * m), fgm = binom(fga, s[1] > 0 ? Math.min(.95, s[0] / s[1]) : 0), tpm = binom(fgm, s[0] > 0 ? Math.min(1, s[4] / s[0]) : 0);
    const fta = pois(s[3] * m), ftm = binom(fta, s[3] > 0 ? Math.min(.99, s[2] / s[3]) : 0);
    t[0] += fgm; t[1] += fga; t[2] += ftm; t[3] += fta; t[4] += tpm; t[5] += 2 * fgm + tpm + ftm;
    t[6] += pois(s[6] * m); t[7] += pois(s[7] * m); t[8] += pois(s[8] * m); t[9] += pois(s[9] * m); t[10] += pois(s[10] * m);
  }
}
// kategori karşılaştırması: 1 = A alır, -1 = B alır, 0 = eşit
export function kiyas(a, b) {
  const c = (x, y) => x > y ? 1 : x < y ? -1 : 0, r = (m, at) => at > 0 ? m / at : 0;
  return [c(r(a[0], a[1]), r(b[0], b[1])), c(r(a[2], a[3]), r(b[2], b[3])), c(a[4], b[4]), c(a[5], b[5]), c(a[6], b[6]), c(a[7], b[7]), c(a[8], b[8]), c(a[9], b[9]), c(b[10], a[10])];
}
export const skor = k => [k.filter(x => x > 0).length, k.filter(x => x < 0).length, k.filter(x => x === 0).length];

const oran = (p, marj, tavan) => Math.max(1.01, Math.min(tavan, Math.round(100 / (p * marj)) / 100));
// Skor bahsi: kazananın aldığı kategori sayısı (5 = 5-4, 6 = 6-3 ... 9 = 9-0). Eşit kategori varsa da kazananın aldığı sayıya bakılır; 5'ten azı 5 sayılır.
export const skorKova = w => Math.min(9, Math.max(5, w));
// Haftanın özelleri: her hafta bir "iyi" bir "kötü" bahis, haftaya göre döner. Kimse kendi takımına oynayamaz.
// [başlık, birim, yön, değer(toplamlar)]  toplamlar: [fgm,fga,ftm,fta,3pm,pts,reb,ast,st,blk,to]
const oranD = (m, a) => a > 0 ? m / a : 0;
export const KOTU = {
  blk: ['En az blok yapan takım kim olur?', 'blok', 'min', t => t[9]], fg: ['En kötü şut yüzdesi (FG%) kimde olur?', '', 'min', t => oranD(t[0], t[1])], to: ['En çok top kaybını kim yapar?', 'top kaybı', 'max', t => t[10]],
  pts: ['En az sayı atan takım kim olur?', 'sayı', 'min', t => t[5]], ft: ['En kötü serbest atış yüzdesi (FT%) kimde olur?', '', 'min', t => oranD(t[2], t[3])], ast: ['En az asist yapan takım kim olur?', 'asist', 'min', t => t[7]],
  tpm: ['En az üçlük atan takım kim olur?', 'üçlük', 'min', t => t[4]], reb: ['En az ribaund alan takım kim olur?', 'ribaund', 'min', t => t[6]], st: ['En az top çalan takım kim olur?', 'top çalma', 'min', t => t[8]] };
// Haftanın iyi bahsi: aynı istatistiklerin "en iyisi". Sıra KOTU ile aynı; seçimde 4 kaydırıldığı için iyi ve kötü hiç aynı istatistik olmaz.
export const IYI = {
  i_blk: ['En çok blok yapan takım kim olur?', 'blok', 'max', t => t[9]], i_fg: ['En iyi şut yüzdesi (FG%) kimde olur?', '', 'max', t => oranD(t[0], t[1])], i_to: ['En az top kaybını kim yapar?', 'top kaybı', 'min', t => t[10]],
  i_pts: ['En çok sayıyı kim atar?', 'sayı', 'max', t => t[5]], i_ft: ['En iyi serbest atış yüzdesi (FT%) kimde olur?', '', 'max', t => oranD(t[2], t[3])], i_ast: ['En çok asisti kim yapar?', 'asist', 'max', t => t[7]],
  i_tpm: ['En çok üçlüğü kim atar?', 'üçlük', 'max', t => t[4]], i_reb: ['En çok ribaundu kim alır?', 'ribaund', 'max', t => t[6]], i_st: ['En çok top çalan takım kim olur?', 'top çalma', 'max', t => t[8]] };
export const OZEL = { ...KOTU, ...IYI };
const KOTU_SIRA = Object.keys(KOTU), IYI_SIRA = Object.keys(IYI);
export const ozelSecim = hafta => KOTU_SIRA[hafta % KOTU_SIRA.length];
export const iyiSecim = hafta => IYI_SIRA[(hafta + 4) % IYI_SIRA.length];
const yuvar = (k, v) => /(^|_)(fg|ft)$/.test(k) ? Math.round(v * 1000) / 1000 : v;

// gecen: { takımNo: [11'lik toplam] } geçen haftanın kesin toplamları (özel bahislerde "Geçen hafta ..." bilgisi için)
// form: takımın haftalık formu oynaklığı. Hafta başlamadan (önHafta) daha belirsiz: sakatlık, kadro hamlesi, dinlendirme henüz bilinmiyor.
export function oranlar(snap, { sim = 5000, tohum = null, marj = 1.06, marjSkor = 1.10, marjOzel = 1.10, gecen = {}, form = 0.07 } = {}) {
  R = tohum == null ? Math.random : mulberry(tohum); FORM = form;
  const gunler = Object.keys(snap.takvim).sort(), M = snap.maclar, n = M.length;
  const pl = M.map(mc => [plan(snap.takimlar[mc.a], gunler, snap.takvim), plan(snap.takimlar[mc.b], gunler, snap.takvim)]);
  const T = M.map(() => [new Array(11), new Array(11)]), A = M.map(() => ({ ms: [0, 0, 0], sk: [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], ort: [new Array(11).fill(0), new Array(11).fill(0)] }));
  const takimNo = M.flatMap(mc => [mc.a, mc.b]);
  const OZ = [[iyiSecim(snap.hafta), 'iyi'], [ozelSecim(snap.hafta), 'kotu']].map(([kat, tur]) => { const [baslik, birim, yon, deger] = OZEL[kat];
    return { kat, tur, baslik, birim, yon, deger, isaret: yon === 'min' ? -1 : 1, dip: Object.fromEntries(takimNo.map(no => [no, 0])) }; });
  for (let i = 0; i < sim; i++) {
    for (let j = 0; j < n; j++) { const mc = M[j], [ta, tb] = T[j], a = A[j];
      ornek(pl[j][0], mc.sa, ta); ornek(pl[j][1], mc.sb, tb);
      const [w, l] = skor(kiyas(ta, tb)); a.ms[w > l ? 0 : w < l ? 2 : 1]++; if (w > l) a.sk[0][skorKova(w) - 5]++; else if (l > w) a.sk[1][skorKova(l) - 5]++;
      for (let c = 0; c < 11; c++) { a.ort[0][c] += ta[c] / sim; a.ort[1][c] += tb[c] / sim; } }
    for (const oz of OZ) { let uc = -Infinity; const dg = M.map((_, j) => [oz.isaret * oz.deger(T[j][0]), oz.isaret * oz.deger(T[j][1])]); for (const d of dg) uc = Math.max(uc, d[0], d[1]); // uçtaki değer (eşitlikte hepsi)
      for (let j = 0; j < n; j++) { if (dg[j][0] === uc) oz.dip[M[j].a]++; if (dg[j][1] === uc) oz.dip[M[j].b]++; } }
  }
  const out = M.map((mc, j) => { const a = A[j], sel = {}, P = { ms: a.ms.map(x => x / sim) };
    // Maç sonucu: 1 / berabere / 2
    if (Math.max(P.ms[0], P.ms[2]) < 0.95) [['ms_1', P.ms[0], mc.a], ['ms_x', P.ms[1], 0], ['ms_2', P.ms[2], mc.b]].forEach(([k, p, t]) => { if (p >= 0.012) sel[k] = { o: oran(p, marj, 40), t, p: Math.round(p * 100) }; });
    // Skor: kazanan kaç kategori alır (5-4, 6-3, 7-2, 8-1, 9-0)
    [mc.a, mc.b].forEach((t, y) => a.sk[y].forEach((c, x) => { const p = c / sim; if (p >= 0.01 && p < 0.95) sel[`sk_${y + 1}_${x + 5}`] = { o: oran(p, marjSkor, 60), t }; }));
    return { a: mc.a, b: mc.b, sa: mc.sa, sb: mc.sb, P, sel, kalan: [pl[j][0].length, pl[j][1].length], bek: a.ort.map(o => o.map(x => Math.round(x * 10) / 10)) }; });
  const simdi = Object.fromEntries(M.flatMap(mc => [[mc.a, mc.sa], [mc.b, mc.sb]]));
  const ozel = OZ.map(oz => { const { kat, tur, baslik, birim, yon, deger } = oz, z = { kat, tur, baslik, birim, yon, sel: {}, sec: [], ad: {}, gecen: {}, simdi: {} }, sirali = Object.entries(oz.dip).map(([no, c]) => [+no, c / sim]).sort((p, q) => q[1] - p[1]);
    // Öne çıkanlar: ihtimali %2 ve üstü olan en fazla 8 takım. Kalanlar "diğer seçenekler"de, oranı en fazla 40.
    if (sirali[0][1] < 0.95) { z.diger = []; sirali.forEach(([no, pp], i) => { const key = `oz_kral_${no}`, one = pp >= 0.02 && i < 8;
      z.sel[key] = { o: oran(pp, marjOzel, 40), t: 0, y: no }; z.sec.push(key); if (!one) z.diger.push(key); z.ad[key] = snap.takimlar[no].ad;
      if (gecen[no]) z.gecen[key] = yuvar(kat, deger(gecen[no])); z.simdi[key] = yuvar(kat, deger(simdi[no])); }); }
    return z; });
  return { maclar: out, ozel };
}
// Özel bahsin sonucu: o kategoride haftanın uçtaki toplamı (eşitlikte hepsi kazanır)
export function ozelSonuc(ozelDoc, maclar) {
  const [, , yon, deger] = OZEL[ozelDoc.kat], is = yon === 'min' ? -1 : 1, top = {}, r = {}; for (const m of maclar) { top[m.a] = is * deger(m.sa); top[m.b] = is * deger(m.sb); }
  const uc = Math.max(...Object.values(top)); for (const key of ozelDoc.sec || []) r[key] = top[+key.split('_')[2]] === uc ? 'K' : 'Y';
  return r;
}

// Hafta bitince: gerçek toplamlardan her seçeneğin sonucu. 'K' kazandı, 'Y' yattı, 'I' iade
export function sonuclar(sa, sb) {
  const k = kiyas(sa, sb), [w, l, t] = skor(k), r = { ms_1: w > l ? 'K' : 'Y', ms_x: w === l ? 'K' : 'Y', ms_2: w < l ? 'K' : 'Y' };
  for (let n = 5; n <= 9; n++) { r[`sk_1_${n}`] = w > l && skorKova(w) === n ? 'K' : 'Y'; r[`sk_2_${n}`] = l > w && skorKova(l) === n ? 'K' : 'Y'; }
  return { sel: r, skor: [w, l, t], kat: k };
}
export const selSonuc = (son, key) => son.sel[key] || 'I';
