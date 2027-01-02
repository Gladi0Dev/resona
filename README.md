# Resona

**Dublaj için açık kaynak DAW.** Videoyu aç, repliği oku, kaydet, düzelt, sesi güzelleştir, bitmiş videoyu al.

*Resona is an open source DAW for dubbing on Windows. The interface is in Turkish for now.*

![Kayıt yap: video, replik ve mikrofon düzeyi aynı ekranda](gorsel/kayit.png)

**[İndir](https://github.com/Gladi0Dev/resona/releases/latest)** · Windows 10 ve 11 · Ücretsiz

> Resona geliştirme aşamasında, 1.0 henüz çıkmadı. İndirme sayfasındakiler geliştirme sürümüdür.

## Neler yapıyor?

- **Kayıt:** Windows ses aygıtları ve ASIO. Replik replik ya da serbest kayıt, geri sayım, üç bip, prova, döngü. Yeni tekrar eskisini silmez. Mikrofonun sesi, destekliyorsa kaydın gittiği izin üstündeki tekerlekle açılıp kısılır.
- **Ekiple çalış:** Oyuncuya videoyu ve repliklerini tek dosyada gönder. O kaydeder, sana tek dosya geri yollar; açınca her kayıt yerine oturur.
- **Kurgu:** Çok izli çizelge. Kesme, taşıma, kırpma, yumuşak giriş ve çıkış, her ize sağ/sol ayarı, geri alma.
- **İşaretler (marker):** Çalarken ya da kaydederken `M`'ye bas, o ana bayrak dikilir. Adını ve rengini değiştir, listeden tıklayıp oraya git.
- **Sesi güzelleştir:** On dertten seninkini seç, Resona ayarlasın: fan sesi, patlayan P ve B harfleri, yankılı oda, vızıltı, sertçe çıkan S. Önce ve Sonra'yı eşit yükseklikte dinle.
- **Dışa aktar:** Bitmiş video, tek WAV ya da her iz ayrı WAV. 16, 24 ve 32 bit. İstersen sesi YouTube yüksekliğine getirir.
- **Audition'da aç:** Projeyi `.sesx` olarak çıkar. Video, izler, klipler, ses düzeyleri, replikler ve işaretler Adobe Audition'da yerli yerinde açılır.
- **Ham kayda dokunmaz:** Efekt uygulayınca yeni dosya oluşur, kaydettiğin ses olduğu gibi kalır.
- **Kayıt kaybolmasın diye:** Ses kayıt sürerken diske yazılır. Program kapanırsa yarım kalan kayıt sonraki açılışta kurtarılır.
- **Dünkü hâline dön:** Çalıştıkça tarihli dönüş noktaları konur. Programı kapatmış olsan bile istediğine dönersin.

## Kurulum

### Sistem gereksinimleri

| | En az | Önerilen |
|---|---|---|
| Windows | 10, 64 bit | 11, 64 bit |
| İşlemci | 2 çekirdek | 4 çekirdek ve üstü |
| Bellek | 4 GB | 8 GB |
| Boş disk | 1 GB ve projelerin | SSD, 10 GB ve üstü |
| Ekran | 1366 x 768 | 1920 x 1080 |
| Ses | Mikrofon ve kulaklık | ASIO destekli ses kartı |

- 1080p videoda kayıt ve çalma sırasında yaklaşık 700 MB bellek kullandığı ölçüldü. 4 GB bellekli bir bilgisayarda henüz denenmedi.
- Bir dakikalık tek kanal kayıt yaklaşık 12 MB tutar. Eklediğin video da projeye kopyalanır.
- İnternet gerekmez, ses bilgisayarından çıkmaz. Tek istisnası Canlı Stüdyo: odaya girersen kayıtların şifrelenip oda sunucusu üstünden ekibine gider.

### Hazır kurulum

Hazır dosyalar [Releases](https://github.com/Gladi0Dev/resona/releases/latest) sayfasında, **Assets** bölümündedir. Bunlar 1.0 öncesi geliştirme sürümleridir.

- **Resona-Kur-….exe** kurar. Yönetici izni istemez. `.resona` ve `.resonapaket` dosyaları çift tıklayınca açılır.
- **Resona-…-tasinabilir.zip** kurulmadan çalışır. Klasöre çıkar, `Resona.exe`'yi aç.

Yeni sürümü eskisinin üstüne kur; projelerin ve ayarların durur. Resona'yı kaldırınca da projelerine dokunulmaz.

Dosyalar imzalı değil, Windows açarken uyarabilir. Yalnız bu sayfadan indir; dosyanın bozulmadığını `SHA256.txt` ile karşılaştırabilirsin.

### Kaynaktan derleme

Gerekenler:

- [Node.js 24](https://nodejs.org) ya da yenisi
- [Visual Studio Build Tools](https://visualstudio.microsoft.com/downloads/), içinden **C++ ile masaüstü geliştirme** seçili
- [Git](https://git-scm.com)

Sonra:

```powershell
git clone https://github.com/Gladi0Dev/resona.git
cd resona
npm install
npm run basla
```

İlk açılışta C++ parçaları da derlenir, birkaç dakika sürebilir. Sonrakiler hızlı açılır.

Kurulum dosyasını kendin yapmak için `npm run paket`. Sonuç `cikti` klasöründedir.

## Nasıl kullanılır?

Ekranın üstündeki dört adımı sırayla izle.

### 1. Kayıt yap

1. **Video seç**'e bas ya da videoyu pencereye bırak. Altyazıyı ve ses dosyalarını (WAV, MP3, FLAC, M4A, OGG) da birlikte bırakabilirsin. Videon yoksa **Videosuz başla**.
2. Metnin varsa **Dosya > Altyazı ekle (SRT)**. Replikler solda sıralanır. SRT olmadan da kayıt alabilirsin.
3. Sağdaki **Giriş** panelinden mikrofonunu ve kulaklığını seç. ASIO aygıtları listenin başındadır.
4. Konuş, düzey "Tam kararında" bölümüne gelsin.
5. Kırmızı **Kayıt** düğmesine bas. Beğenmezsen yeniden kaydet, eski tekrarlar sağda durur.

### 2. Düzelt

![Düzelt: çok izli çizelge ve işaretler](gorsel/duzelt.png)

Klipleri sürükle, kenarından kırp, `R` ile kes. Klibin üst köşesindeki yuvarlağı içeri çekersen ses yumuşak girer ya da çıkar. İz başlığındaki **Orta** yazısını sağa sola sürükleyince ses o yana kayar. İzin üstündeki **R** düğmesi açıkken bütün kayıtlar o ize gider. Kapatmak için yeniden bas.

### 3. Sesi güzelleştir

![Sesi güzelleştir: dert kartları ve Önce / Sonra](gorsel/guzellestir.png)

1. Soldan sesi seç. Derdini bilmiyorsan **Sesimi dinle**'ye bas.
2. Kartlardan birini seç, gücünü ayarla, **Uygula**'ya bas.
3. **Önce** ve **Sonra** ile karşılaştır. Olmadıysa **Ham hâline dön**.

### 4. Dışa aktar

![Dışa aktar: bitmiş video, yalnız ses, ayrı izler ya da Audition projesi](gorsel/disa-aktar.png)

**Bitmiş video** görüntüye dokunmaz, sesi miksinle değiştirir. **İzleri ayır** her izi aynı uzunlukta ayrı WAV yapar; başka programda üst üste koyunca yerli yerine oturur. **İşlenmiş** seçersen dosyalar iki kanallıdır; Resona'ya geri koyunca da ses düzeyi aynı kalır. **Ham** seçersen kaydettiğin ses olduğu gibi çıkar. **Audition projesi** kayıtları kopyalamadan `.sesx` hazırlar; proje klasörünü taşırsan bütün hâlde taşı. İz efektleri `.sesx`'e geçmez.

Projeler `Belgeler\Resona` klasöründe durur ve kendiliğinden kaydedilir. Eski bir hâle dönmek için **Dosya > Dönüş noktasına dön**.

## Ekiple çalışma

Herkes kendi evinde kaydeder, dosyalar WhatsApp, Discord ya da Drive ile gidip gelir. İkisinde de Resona kurulu olmalı.

**Yönetmen gönderir**

1. Videoyu ve altyazıyı ekle, **Dosya > Oyuncuya gönder**'e bas.
2. Oyuncunun adını yaz, okuyacağı karakterleri işaretle, dosyayı kaydedip yolla.

**Oyuncu kaydeder**

1. Gelen `.resonapaket` dosyasına çift tıkla ya da Resona'nın açılış ekranına bırak, **Projeyi kur**'a bas.
2. Repliklerini kaydet. Bitince **Dosya > Kayıtlarımı gönder**.

**Yönetmen birleştirir**

1. Gelen dosyayı Resona'ya bırak, **Kayıtları ekle**'ye bas. Her kayıt kendi repliğine oturur, eskiler silinmez. Aynı dosyayı iki kez açmak bir şeyi bozmaz.
2. Bir replik olmadıysa üstünde **Yeniden iste**'ye bas, notunu yaz, oyuncuya yeniden gönder. Oyuncu notunu repliğin üstünde görür.

WhatsApp'tan yollarken **Belge** olarak ekle. Drive ya da WhatsApp adın sonuna `.zip` koyarsa sorun değil, Resona yine tanır.

**Resona kullanmayandan ses gelirse:** **Düzelt**'i aç, WAV'ı pencereye bırak. Kendi izinde açılır, yerine sürükle.

**Projenin tamamını başka bilgisayara taşımak için:** **Dosya > Projeyi kapat**, sonra `Belgeler\Resona` içindeki klasörün tamamını kopyala. Orada **Proje aç** ile içindeki `.resona` dosyasını seç.

**Canlı Stüdyo (deneme aşamasında):** **Dosya > Oda aç** ile ekip aynı projede buluşur, kayıtlar dosya yollamadan yönetmene gelir. Oda bir sunucu ister; şu an hazır bir sunucumuz yok, o yüzden ekip paketini kullan.

Kayıt yap'ta listenin üstünden kendi karakterini seçersen yalnız onun replikleri kalır. Resona bunu o bilgisayarda hatırlar.

## Kısayollar

| Tuş | İş |
|---|---|
| `Boşluk` | Çal, durdur |
| `Shift+Boşluk` | Kayıt |
| `P` | Prova, kaydetmeden |
| `D` | Döngü |
| `M` | İşaret koy, çalarken ve kaydederken de |
| `Ctrl+Alt+←` `Ctrl+Alt+→` | Önceki, sonraki işaret |
| `J` `K` `L` | Geri sar, dur, ileri sar |
| `←` `→` | Bir kare geri, ileri |
| `↑` `↓` | Önceki, sonraki replik |
| `R` | Kesme aracı |
| `V` | Seçme aracı |
| `O` | Önce / Sonra |
| `Ctrl+Z` `Ctrl+Y` | Geri al, yinele |
| `Ctrl+S` | Dönüş noktası koy |

## Şimdilik olmayanlar

- Kendi kendine güncelleme
- Canlı Stüdyo için hazır sunucu
- MP4 ve MOV dışındaki video biçimleri
- VST eklentileri
- Audition projesini (`.sesx`) Resona'da açmak
- Mac ve Linux sürümü

## Katkı

Hata bildir, fikir ver, kod gönder. Forkla, yıldızı bas, beraber yazalım.

Kod göndermeden önce şunlar temiz geçsin:

```powershell
npm run tip
npm run sina
```

## Para mı verdin?

Resona ücretsizdir. Biri sana bunu sattıysa kaynak kodunu da istemeye hakkın var; aldığın kopyayı istediğine bedava verebilirsin.

Satmayı mı düşünüyorsun? Yapma kardeş. Lisans izin veriyor ama satıldığını görürsek daha iyisini yapar, ücretsiz veririz. Gel bizden forkla, beraber yazalım.

## Lisans

[GPL-3.0](LICENSE). Efektlerin hesabını [Audacity](https://github.com/audacity/audacity) 4.0.2'den alınan kod yapar. Kullanılan bütün kaynaklar ve lisansları [`lisanslar`](lisanslar) klasöründedir.

Resona, Audacity, Adobe ya da Steinberg'in ürünü değildir. ASIO is a registered trademark of Steinberg Media Technologies GmbH.
