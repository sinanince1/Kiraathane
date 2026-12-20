// Temizlik. HAFTA verilirse yalnızca o haftanın verisi silinir (maçlar, kuponlar, laflar, puanlar o haftadan düşülür).
// HAFTA yoksa eski jeton sisteminin tüm verileri silinir; takım seçimleri (takimlar, kullanicilar) her durumda korunur.
import { initializeApp, cert } from 'firebase-admin/app'; import { getFirestore, FieldValue } from 'firebase-admin/firestore';
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) }); const db = getFirestore();
const H = process.env.HAFTA ? +process.env.HAFTA : null;
async function sil(q, ad) { const s = await q.get(); let w = db.batch(), n = 0; for (const d of s.docs) { w.delete(d.ref); if (++n % 400 === 0) { await w.commit(); w = db.batch(); } } await w.commit(); console.log(`${ad}: ${s.size} belge silindi`); }
if (H) {
  for (const ad of ['maclar', 'kuponlar', 'tepkiler', 'yorumlar', 'cikartmalar', 'girisler']) await sil(db.collection(ad).where('hafta', '==', H), `${ad} (hafta ${H})`);
  for (const d of (await db.collection('puanlar').get()).docs) { const p = d.data(), x = p.haftalar?.[H]; if (x == null) continue; await d.ref.update({ toplam: FieldValue.increment(-x), [`haftalar.${H}`]: FieldValue.delete() }); console.log(`puan düşüldü: takım ${p.takim} −${x}`); }
  const m = (await db.doc('meta/durum').get()).data() || {}, g = {};
  if (m.hafta === H) g.hafta = null; if (m.haftaSonu?.hafta === H) g.haftaSonu = null; if (m.sonuclanan != null && m.sonuclanan < H) g.sonuclanan = H; // o hafta bir daha puanlanmaya çalışılmasın
  if (Object.keys(g).length) await db.doc('meta/durum').update(g); console.log('meta güncellendi:', JSON.stringify(g));
} else {
  for (const ad of ['maclar', 'kuponlar', 'cuzdanlar', 'tepkiler', 'yorumlar', 'cikartmalar', 'girisler', 'puanlar']) await sil(db.collection(ad), ad);
  const m = (await db.doc('meta/durum').get()).data() || {};
  await db.doc('meta/durum').set({ takimlar: m.takimlar || {}, hafta: m.hafta || null }); console.log('meta/durum sıfırlandı.');
}
console.log('Takım seçimleri korundu:', (await db.collection('kullanicilar').get()).size, 'kişi.');
