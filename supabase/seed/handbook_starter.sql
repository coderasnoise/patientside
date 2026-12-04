-- STARTER HANDBOOK ARTICLES (task B.2). NOT a migration: run by hand (SQL editor / psql) when wanted.
--
-- Adds two DRAFT articles (published = false), so employees see nothing until an admin reads, completes
-- and publishes them in /panel/rehber. The texts only repeat what the public site already promises
-- (src/lib/site/faq.ts); every open business decision is marked [YÖNETİCİ KARAR VERECEK].
-- Safe to re-run: an article that already exists (by slug) is never touched.

insert into public.handbook_articles (slug, title, category, summary, body, published) values
  ('odemeden-once-ve-sonra', 'Ödemeden önce ve sonra ne anlatılabilir', 'Satış ve iletişim',
   'Ödeme yapmamış adaya ne söylenir, ödeme yapan hastaya ne verilir.', $tr$**TASLAK: yönetici okuyup tamamlamadan yayınlamayın.**

## Herkese söyleyebileceğimiz (ödemeden önce de)

Bunlar sitede zaten yazıyor, adayla rahatça paylaşabilirsiniz:

- Biz yurt dışından gelip bir klinik düşünen kişilere ücretli ve bağımsız danışmanlık veriyoruz.
- Hiçbir klinikle bağımız yok, klinikten komisyon veya yönlendirme ücreti almıyoruz. Tek gelirimiz hastanın ödediği danışmanlık ücreti.
- Klinik önermiyor ve sıralamıyoruz. Hastanın doğru soruları sormasına ve doğru şeyleri kontrol etmesine yardım ediyoruz.
- Tıbbi veya tedavi tavsiyesi vermiyoruz.
- Hizmet ödemeden hemen sonra başlar, bu yüzden ödeme iade edilmez. Hasta bunu ödemeden önce onaylar.
- Ödemeden sonra 24 saat içinde, haftanın her günü WhatsApp'tan yazıyoruz.
- Fiyatlar GBP, EUR veya TRY olarak sitede yazar, ödeme iyzico ile kartla yapılır.
- Avukatlı paketlerde hastayı bir avukatla buluşturuyoruz. Paketin içeriği paketler sayfasında yazar.

## Ödemeden önce vermediğimiz

[YÖNETİCİ KARAR VERECEK] Örneğin: kişiye özel soru listesi, klinik belgelerinin incelenmesi, avukat görüşmesi.

## Ödemeden sonra

- İlk mesaj 24 saat içinde gider. Panelde "Genel Bakış" ekranındaki listeyi takip edin.
- [YÖNETİCİ KARAR VERECEK] İlk görüşmede neler sorulur, hastaya ne gönderilir.

## Kararı bekleyen konu

- Danışman belirli bir klinik hakkında görüş bildirebilir mi? [YÖNETİCİ KARAR VERECEK]
$tr$, false),
  ('rehber-nasil-yazilir', 'Rehber maddesi nasıl yazılır', 'Genel',
   'Yöneticiler için: madde ekleme, taslak ve yayın.', $tr$**TASLAK: yönetici okuyup tamamlamadan yayınlamayın.**

## Kim ne yapar

- Yöneticiler madde ekler, düzenler ve siler.
- Çalışanlar yalnızca "Ekibe açık" işaretli maddeleri görür ve arar.
- İşaretsiz madde taslaktır: çalışanlar görmez, adresini bilseler de açamazlar.

## İyi bir madde

- Başlık, çalışanın arayacağı kelimeleri içersin (örnek: "İade isteyen hasta").
- Kısa özet tek cümle olsun, listede ve arama sonucunda görünür.
- Metinde ## ile ara başlık, - ile madde listesi kullanın.
- Bir konu tek maddede anlatılsın. Değişince maddeyi güncelleyin, yenisini açmayın.
$tr$, false)
on conflict (slug) do nothing;
