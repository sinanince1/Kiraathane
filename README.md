# Kıraathane 🫖🎟️

Yahoo NBA Fantasy ligimizin (36608) kendi maçlarına **sanal jetonla** kupon yaptığımız uygulama. Gerçek para yok.

- Oranları yapay zekâ uydurmaz: her sabah 14 kadro, sakatlar ve NBA takvimiyle haftanın kalanı **5.000 kez simüle edilir**, oran olasılıktan çıkar (%6 kasa payı; net skorda %12).
- Claude yalnızca günün bültenini yazar (yorum). Anahtar yoksa hazır kalıplar kullanılır.
- Herkes 1.000 jetonla başlar, her pazartesi 200 jeton maaş. Sıralama toplam kâra göre.
- Kendi maçında yalnızca kendine oynanır. Kombine en fazla 4 maç, aynı maçtan tek seçim.
- **Kahve** sekmesinde herkesin kuponu görünür; kupona dokunup emoji bırakılır, laf atılır.
- Her maçta **kim kazanır / berabere** ve **skor** bahsi (5-4, 6-3, 7-2, 8-1, 9-0; kazananın aldığı kategori sayısı).
- **Çıkartma** atmak 5 jeton; para kupon sahibine gider (kasa günlük çalışmasında yatırır). Emoji ve yorum bedava.
- Pazartesi ilk açılışta **hafta sonu töreni**: haftanın kralı, en büyük vurgun, enayi, seri ödülleri.
- Takım logoları `docs/logo/<takım no>.png` (Yahoo lig sayfasından alındı; `node test/logo.mjs` adresleri yeniden listeler). Logosu olmayan takım baş harfli rozetle görünür; yeni logo eklenince `index.html` içindeki `LOGOLU` listesine numarası yazılır.
- Kahve'de bir kupona **Sen de bas** ile aynı tahmine, güncel orandan ortak olunur.
- Her hafta tek bir **özel bahis**, hep kötü tarafa: en az blok, en kötü FG%, en çok top kaybı, en az sayı… (9 bahis sırayla döner). Kimse kendi takımına oynayamaz; takım adının altında geçen haftaki ve bu haftaki değeri yazar.
- Üst üste 3 hafta kâr edene 100 jeton ikram, üst üste 3 hafta zarar edene 75 jeton teselli çayı.
- Gişe her gün günün ilk NBA maçından 5 dk önce kapanır, ertesi sabah (TR ~11:30) yeni oranlarla açılır. Kuponlar hafta bitince sonuçlanır.

## Nasıl çalışır
| Parça | Görev |
|---|---|
| `docs/` | Telefon uygulaması (GitHub Pages). `firebase-config.js` boşken **demo modunda** açılır. |
| `scripts/calistir.mjs` | Kasa. GitHub Actions her gün çalıştırır: Yahoo'yu okur, biten haftayı sonuçlandırır, maaşı yatırır, oranları yazar. |
| `scripts/sim.mjs` | Oran motoru. |
| `firestore.rules` | Hile önleyici kurallar: oran, kapanış saati, bakiye ve "kendi maçı" kuralı sunucuda denetlenir. Ödemeleri sadece kasa yapar. |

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
- Yanlış takım seçen olursa: Firestore'da `takimlar/<no>`, `kullanicilar/<uid>`, `cuzdanlar/<uid>` belgelerini sil; tekrar seçebilir.
- Gün içinde önemli bir sakatlık haberi çıktıysa: Actions → Run workflow → **yenile** kutusu.
- Ayarlar `config.json`: başlangıç jetonu, maaş, en küçük kupon. All-Star gibi iki haftalık eşleşmeler için `"haftaBitis": { "17": "2027-02-21" }` (hafta no → son gün).
- Yahoo ligi "Publicly Viewable" kalmalı. Yahoo çok istek görürse ~45 dk engeller (status 999); kasa o gün ikinci denemede toparlar.

## Test
`npx firebase emulators:exec --only firestore --project demo-kiraathane "node test/kurallar.mjs"` (65 hile senaryosu).

Sinan İnce 2026

Sesler (`docs/ses/`): ElevenLabs Sound Effects ile üretildi.

Yazı tipleri (`docs/font/`): Manrope, Fraunces ve IBM Plex Mono; üçü de SIL Open Font License ile dağıtılır, lisans metinleri `docs/index.html` içindeki stil bloğunda durur.

Tek dosyalık demo: `python3 test/tekdosya.py Kiraathane-demo.html` (sesler, logolar, yazı tipleri ve demo verisi tek HTML içine gömülür).
