// Günün bülteni: Claude API (ANTHROPIC_API_KEY varsa), yoksa ya da hata olursa hazır kalıplar. Oranları ASLA Claude belirlemez; sadece yorumlar.
const kisaAd = s => s.split(' ')[0];
function kalip(F) { // Claude'a ulaşılamazsa kullanılan hazır laflar (kıraathane ağzı)
  const r = a => a[Math.floor(Math.random() * a.length)], cekis = F.maclar.filter(m => m.o1 && m.o2).sort((a, b) => Math.abs(a.o1 - a.o2) - Math.abs(b.o1 - b.o2))[0];
  const B = { baslik: r(['Gişe açıldı', 'Çaylar tazelendi', 'Oranlar tahtada']), giris: cekis ? `${cekis.a} – ${cekis.b} maçına “banko” diyen varmış. Kim o? Çayını söylesin, konuşalım.` : 'Bu hafta işler erken belli olmuş. Sürpriz arayan skor bahsine baksın.', maclar: {},
    kapanis: r(['Kupon yatınca “içime doğmuştu” demek yok, baştan söyle.', 'Kuponu dolduran pişman, doldurmayan daha pişman.', 'Pazartesi gecesi gişe kapanır, sonra konuşuruz.', 'Yatarsa ocak başında konuşuruz.']) };
  for (const m of F.maclar) { const f = kisaAd((m.o1 || 99) < (m.o2 || 99) ? m.a : m.b), d = Math.abs((m.o1 || 99) - (m.o2 || 99));
    B.maclar[m.id] = !m.o1 && !m.o2 ? `${kisaAd(m.skor[0] > m.skor[1] ? m.a : m.b)} fişi çekmiş. Gişe kapandı, geçmiş olsun.`
      : d < 0.6 ? r(['Yazı tura. Masada iki taraf da hesap makinesini çıkarmış.', 'Terazi ortada. Cesareti olan buyursun.'])
      : d > 3 ? r([`Herkes ${f} banko diyor. Geçen kuponu da o kelime yatırdı.`, `${f} için verilen orana bak, çayın yanında şeker bile gelmez.`, `${f} favori. Kombineye yazıp da son gün tırnak yeme sonra.`])
      : r([`${f} önde de şu maça banko diyenin çayına bi’ bakın.`, `${f} favori ama tersini yazan da masada tek kalmaz.`, `${f} az farkla önde. İki taraf da hesap makinesini çıkarmış.`]); }
  return B;
}
export async function bulten(F, cfg) {
  const B = kalip(F); B.kaynak = 'kalip';
  const key = process.env.ANTHROPIC_API_KEY; if (!key) { console.log('ANTHROPIC_API_KEY yok, kalıp bülten kullanıldı.'); return B; }
  const prompt = `Sen bir arkadaş grubunun fantasy NBA liginde, kıraathanedeki tahmin tahtasının başında duran esprili "bayi"sin. Hafta başlamadan herkes kendi liglerindeki 7 maçın kazananını (isterse skorunu) tahmin ediyor; doğru tahmin oranın 10 katı puan getiriyor, para yok. Aşağıdaki gerçek verilerle haftanın bültenini yaz.
Kurallar: Türkçe, kısa cümleler, kıraathane/kupon jargonu (banko, sürpriz, yatmak, tutmak, sistem), sıcak ve tatlı takılan bir dil; hakaret yok. Takım adlarını verideki gibi yaz. Oranları ve sayıları yalnızca verideki gibi kullan, ASLA sayı ya da sakatlık haberi uydurma. Kimseye "şuna oyna" diye kesin tavsiye verme; yorum yap. Metinlerde çift tırnak (") KULLANMA.
Her maç için tek cümle (en fazla 110 karakter). Üslup örnekleri (aynen kopyalama, bu ağızla yaz): 'Kombineye yazıp da son gün tırnak yeme sonra.' · 'Şu maça banko diyenin çayına bi’ bakın.' · 'Fişi çekmiş. Gişe kapandı, geçmiş olsun.' Takım adına ek getirme (‘ya, ‘e gibi), adı yalın kullan. Sadece şu geçerli JSON'u döndür:
{"baslik":"2-4 kelime","giris":"2 cümle: haftanın genel havası, hangi maçlar yazı tura, hangisi banko görünüyor","maclar":{"<id>":"tek cümle"},"kapanis":"tek esprili cümle"}

VERİ (o1/oX/o2 = kazanır / berabere / kazanır oranları; p1/p2 = modelin kazanma yüzdesi; oyuncu_maci = haftada sahaya çıkacak oyuncu-maç sayısı):
${JSON.stringify(F, null, 1)}`;
  for (let dene = 1; dene <= 2; dene++) try {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: cfg.model || 'claude-haiku-5-5', max_tokens: 4000, messages: [{ role: 'user', content: prompt }] }) });
    const raw = await r.text(); let j; try { j = JSON.parse(raw); } catch { throw new Error('API yanıtı okunamadı (' + r.status + ')'); }
    if (!r.ok) throw new Error(r.status + ' ' + (j.error?.message || ''));
    const txt = (j.content || []).map(c => c.text || '').join('').replace(/^```(json)?|```$/gm, '').trim(), o = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
    const str = (v, n) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null;
    B.baslik = str(o.baslik, 40) || B.baslik; B.giris = str(o.giris, 320) || B.giris; B.kapanis = str(o.kapanis, 160) || B.kapanis;
    for (const m of F.maclar) { const s = str((o.maclar || {})[m.id], 160); if (s) B.maclar[m.id] = s; }
    B.kaynak = 'claude'; console.log('Bülten Claude ile yazıldı.'); break;
  } catch (e) { if (dene < 2) continue; console.warn('Claude bülteni alınamadı, kalıp kullanıldı:', String(e.message).replace(/sk-ant-[\w-]+/g, '***').slice(0, 300)); }
  return B;
}
