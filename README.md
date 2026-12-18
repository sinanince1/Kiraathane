# Kıraathane 🫖🎟️

Yahoo NBA Fantasy ligimizin (36608) haftalık **tahmin oyunu**. Para yok, eksi yok; doğru tahmin puan getirir.

- Gişe **pazar 08.00**'de açılır, pazartesi 10.00'da oranlar son kez güncellenir, haftanın **ilk NBA maçından 5 dk önce** kapanır.
- Herkes haftada **tek kupon** doldurur: 7 maçın tarafı ve skoru (5-4 … 9-0) zorunlu, haftanın iki özeli (bir iyi, bir kötü) isteğe bağlı. Gişe kapanana kadar değiştirilebilir.
- Puan: kazananı bilmek **10 × oran**, skoru da bilmek **+5 × skor oranı (en fazla 50)**, özeli bilmek **10 × oran**, hepsini bilmek **+50**. Puanı kapanıştaki oran belirler.
- Her maçta taraf ve skor zorunlu; kendi maçında da her tarafa oynanabilir.
- Kuponlar gişe kapanana kadar **gizli**; kapanınca (salı gecesi) **Kahve**'de hepsi açılır: emoji, yorum, çıkartma.
- Çıkartmalar bedava ama **seviyeyle açılır** (Çırak 0, Müdavim 100, Tavlacı 250, Okey Ustası 450, Masa Sahibi 700, Kahvehane Ağası 1000). Bir kupona kişi başı bir çıkartma. İlk üç: 💎 elmas, 🥇 altın, 🥈 gümüş.
- Oranları yapay zekâ uydurmaz: kadrolar ve haftanın takvimiyle hafta **5.000 kez simüle edilir**. Claude yalnızca bülteni yazar.
- Pazartesi puanlar yazılınca **hafta sonu töreni**: haftanın birincisi, en büyük vurgun, tam isabet, sonuncu.
- Bildirim (ntfy): gişe açıldı, pazar 20.00 ve pazartesi 18.00 hatırlatma, kuponlar açıldı, hafta puanlandı.

## Nasıl çalışır
| Parça | Görev |
|---|---|
| `docs/` | Telefon uygulaması (GitHub Pages). `firebase-config.js` boşken **demo modunda** açılır. |
| `scripts/calistir.mjs` | Kasa. GitHub Actions çalıştırır: pazar gişeyi açar, her sabah canlı skorları yazar, pazartesi biten haftayı puanlar ve oranları günceller, salı gecesi kuponları açar. |
| `scripts/sim.mjs` | Oran motoru. |
| `firestore.rules` | Kurallar: kupon kapanışa kadar gizli ve sadece sahibi değiştirir, çıkartmalar seviyeyle açılır. Puanları sadece kasa yazar. |

## Kurulum (bir kerelik, ~15 dk)
### 1. Firebase projesi
1. https://console.firebase.google.com → **Proje ekle** (ad: `kiraathane`, Analytics kapalı).
2. **Build → Firestore Database → Create database** → konum `eur3` → *production mode*.
3. Firestore → **Rules** sekmesi → `firestore.rules` dosyasının içeriğini yapıştır → **Publish**.
4. **Build → Authentication → Get started → Google** → Enable → Save.
5. Authentication → **Settings → Authorized domains → Add domain** → `sinanince1.github.io`.
6. ⚙️ **Project settings → General → Your apps → Web (</>)** → ad ver → çıkan `firebaseConfig = { ... }` nesnesini `docs/firebase-config.js` içine şöyle yaz:
   ```js
   export default { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." };
   ```
   (Bu değerler gizli değildir; güvenliği kurallar sağlar.)
7. ⚙️ **Project settings → Service accounts → Generate new private key** → inen JSON dosyasının **tüm içeriğini** kopyala. Bu dosya GİZLİDİR, repoya koyma.

### 2. GitHub
1. Repo → **Settings → Secrets and variables → Actions**:
   - `FIREBASE_SERVICE_ACCOUNT` = 7. adımdaki JSON'un tamamı
   - `ANTHROPIC_API_KEY` = (isteğe bağlı) bülten için
   - `NTFY_TOPIC` = (isteğe bağlı) ligin ortak bildirim kanalı; tahmin edilmesi zor bir ad seç (ör. `kiraathane-36608-x7k2q9`). Herkes ntfy uygulamasında bu kanala abone olur; kanal adı uygulamada profil sayfasında görünür.
2. **Settings → Pages** → Deploy from a branch → `main` / `/docs`.
3. **Actions → Kıraathane → Run workflow**. Yeşil tik = tahta yazıldı.
4. Adresi (`https://sinanince1.github.io/<repo>/`) gruba at. Herkes Google ile girer, takımını seçer.

## Bakım
- Yanlış takım seçen olursa: Firestore'da `takimlar/<no>` ve `kullanicilar/<uid>` belgelerini sil; tekrar seçebilir.
- Gişe açıkken önemli bir sakatlık haberi çıktıysa: Actions → Run workflow → **yenile** kutusu (açık haftanın oranları yeniden hesaplanır).
- Her şeyi sıfırlamak için: Actions → **Temizle** → onay kutusu (takım seçimleri kalır).
- Ayarlar `config.json`: puan katsayıları (`puan`), seviyeler ve hangi çıkartmayı açtıkları (`seviyeler`; değiştirirsen `firestore.rules` içindeki `esik` listesini de değiştir), hafta öncesi belirsizlik (`onHaftaForm`). All-Star gibi iki haftalık eşleşmeler için `"haftaBitis": { "17": "2027-02-21" }` (hafta no → son gün).
- Yahoo ligi "Publicly Viewable" kalmalı. Yahoo çok istek görürse ~45 dk engeller (status 999); kasa o gün ikinci denemede toparlar.

## Test
`npx firebase emulators:exec --only firestore --project demo-kiraathane "node test/kurallar.mjs"` (42 kural senaryosu) ve aynı şekilde `node test/kasa.mjs` (puan hesabı ve puanlama).

Sinan İnce 2026

Sesler (`docs/ses/`): ElevenLabs Sound Effects ile üretildi.

Yazı tipleri (`docs/font/`): Manrope, Fraunces ve IBM Plex Mono; üçü de SIL Open Font License ile dağıtılır, lisans metinleri `docs/index.html` içindeki stil bloğunda durur.

Tek dosyalık demo: `python3 test/tekdosya.py Kiraathane-demo.html` (sesler, logolar, yazı tipleri ve demo verisi tek HTML içine gömülür).
