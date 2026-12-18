// Bir kerelik temizlik: eski jeton sisteminin verilerini siler, takım seçimlerini (takimlar, kullanicilar) korur.
// Elle çalıştırılır: Actions → "Temizle" → onay kutusu.
import { initializeApp, cert } from 'firebase-admin/app'; import { getFirestore } from 'firebase-admin/firestore';
initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) }); const db = getFirestore();
for (const ad of ['maclar', 'kuponlar', 'cuzdanlar', 'tepkiler', 'yorumlar', 'cikartmalar', 'girisler', 'puanlar']) {
  const q = await db.collection(ad).get(); let w = db.batch(), n = 0;
  for (const d of q.docs) { w.delete(d.ref); if (++n % 400 === 0) { await w.commit(); w = db.batch(); } } await w.commit(); console.log(`${ad}: ${q.size} belge silindi`); }
const m = (await db.doc('meta/durum').get()).data() || {};
await db.doc('meta/durum').set({ takimlar: m.takimlar || {}, hafta: m.hafta || null }); // sadece takım listesi ve hafta kalır
console.log('meta/durum sıfırlandı. Takım seçimleri korundu:', (await db.collection('kullanicilar').get()).size, 'kişi.');
