import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { ekranAc } from './ekran-ortak.mjs';
import { filmUret, Kullanici, sha, srtUret } from './kullanici.mjs';

const RESIM = process.env.RESIM ?? null, istenen = process.env.BOLUM?.split(',') ?? ['sahte', 'gercek'], k = klasorAc('paket-arayuz'), BOYLAR = [[1440, 900], [1100, 700], [960, 600]];
const S = '__durum.useArayuz.getState()', P = '__sahte.paketler';

async function sahte() {
  const u = await ekranAc(k, { en: 1440, boy: 900 });
  const resim = async ad => { if (RESIM) { await bekle(120); await u.resim(path.join(RESIM, `${ad}.png`)); } };
  const yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.innerText.replace(/\\s+/g, ' ').trim() ?? ''`), var_ = sec => u.js(`!!document.querySelector(${JSON.stringify(sec)})`);
  const tasan = kok => u.js(`(() => { const s = [], d = document.querySelector(${JSON.stringify(kok)}); if (!d) return ['yok']; const D = d.getBoundingClientRect();
    if (D.left < 0 || D.top < 0 || D.right > innerWidth + 1 || D.bottom > innerHeight + 1) s.push('pencere dışında');
    if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) s.push('sayfa kayıyor');
    const ic = d.querySelector(':scope > .ic'); if (ic && ic.scrollHeight > ic.clientHeight + 1) s.push('dikey kayıyor ' + ic.scrollHeight + '/' + ic.clientHeight); if (ic && ic.scrollWidth > ic.clientWidth + 1) s.push('yana kayıyor');
    for (const e of d.querySelectorAll('button, p, span, b, h2, legend, label')) { const r = e.getBoundingClientRect(); if (!r.width || e.matches('.kirp, .kirp *') || getComputedStyle(e).display === 'inline') continue; if (r.right > D.right + 1 || r.left < D.left - 1) s.push('dışarıda ' + e.textContent.slice(0, 30)); if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) s.push('kesik ' + e.tagName + ' ' + e.textContent.slice(0, 40)); }
    return [...new Set(s)]; })()`);
  const herBoy = async (ad, kok) => { for (const [en, boy] of BOYLAR) { await u.boyut(en, boy); const l = await tasan(kok); denet(`${ad} ${en}x${boy} sığar`, !l.length, l.join(' | ')); await resim(`${ad}-${en}`); } await u.boyut(1440, 900); };
  const kapat = async () => { await u.tikla('.pencere [aria-label="Kapat"]'); await bekle(80); };
  try {
    await u.kadar('document.querySelectorAll(".pr").length > 0');
    for (const [en, boy] of BOYLAR) { await u.boyut(en, boy); await resim(`acilis-${en}`); } await u.boyut(1440, 900);
    for (const ad of ['gidis', 'engel', 'uzun']) { await u.js(`${P}.ver(${JSON.stringify(ad)})`); await bekle(80); await herBoy(`paket-${ad}`, '.paketP'); if (ad === 'gidis') denet('yeni proje paketi anlatılır', /Eren için paket.*Tuz Rotası, bölüm 3.*11 replik, 3’ü senin \(Nehir\)\. Video içinde\./.test(await yazi('.paketP')), await yazi('.paketP')); if (ad === 'engel') denet('engelde yalnız Kapat var', await u.js('[...document.querySelectorAll(".paketP footer button")].map(b => b.textContent).join()') === 'Kapat'); await u.tus('Escape'); await bekle(80); denet(`${ad}: Esc kapatır ve paketi bırakır`, !await var_('.paketP') && await u.js(`${P}.birakilan.at(-1)`) === ad); }

    fs.writeFileSync(path.join(k, 'gidis.resonapaket'), 'x'); fs.writeFileSync(path.join(k, 'eski.zip'), 'x'); fs.writeFileSync(path.join(k, 'donusAyni.resonapaket.zip'), 'x');
    await u.dosyaBirak(path.join(k, 'eski.zip'), 400, 300); await bekle(300); denet('açılışa bırakılan zip için ne yapılacağı söylenir', /Önce zip’i klasöre çıkar/.test(await yazi('.uyarilar')), await yazi('.uyarilar'));
    await u.dosyaBirak(path.join(k, 'gidis.resonapaket'), 400, 300); await u.kadar('!!document.querySelector(".paketP")'); denet('açılışa bırakılan paket önizlenir', /Eren için paket/.test(await yazi('.paketP h2')));
    denet('asıl düğme odakta', await u.js('document.activeElement.textContent') === 'Projeyi kur');
    await u.js(`${P}.hata = 'Diskte yer kalmadı.'; true`); await u.tikla(/^Projeyi kur$/); await bekle(150); denet('kurulurken kapatılamaz, ne olduğu yazar', /Proje kuruluyor…/.test(await yazi('.paketP footer')) && await u.js('document.querySelector(".paketP [aria-label=Kapat]").disabled')); await resim('kuruluyor');
    await u.tus('Escape'); denet('kurulurken Esc kapatmaz', await var_('.paketP')); await u.kadar(`${S}.paketHatasi !== null`); await bekle(80); denet('hata pencerede kalır, yeniden denenir', /Diskte yer kalmadı/.test(await yazi('.paketP')) && await var_('.paketP footer .asil:not(:disabled)')); await resim('hata');
    await u.js(`${P}.hata = null; true`); await u.tikla(/^Projeyi kur$/); await u.kadar(`!${S}.paket && !!document.querySelector('.kayitE')`); await bekle(150);
    denet('oyuncunun projesi açılır, sonuç söylenir', /Proje hazır/.test(await yazi('.bilgiY')), await yazi('.bilgiY'));
    denet('liste oyuncunun karakterine süzülü', await u.js('document.querySelector(".sol select").selectedOptions[0].textContent') === 'Nehir' && await u.js('document.querySelectorAll(".replik").length') === 3);
    denet('yeniden istenen ilk eksik, nedeni metnin yanında', await yazi('.yenidenY') === 'Yeniden isteniyor: daha kızgın oku' && await u.js('document.querySelector(".replik.secili").dataset.no') === '1', await yazi('.yenidenY'));
    denet('oyuncuda yeniden iste düğmesi yok', !await var_('.yenidenD'));
    for (const [en, boy] of BOYLAR) { await u.boyut(en, boy); await resim(`oyuncu-${en}`); denet(`neden ${en}x${boy} okunur`, await u.js('(() => { const e = document.querySelector(".yenidenY span"), m = document.querySelector(".metinK").getBoundingClientRect(), r = e.getBoundingClientRect(), y = document.querySelector(".metinA p").getBoundingClientRect(); return e.scrollHeight <= e.clientHeight + 1 && r.top >= m.top && r.bottom <= y.top + 4 && y.bottom <= m.bottom + 1; })()')); } await u.boyut(1440, 900);
    await u.js(`__durum.karakterSec(null)`); await bekle(100); await resim('oyuncu-hepsi'); denet('senin olmayan replikler soluk, sayılmaz', await u.js('document.querySelectorAll(".replik.eksi").length') === 8 && await yazi('.ilerle .say b') === '0 / 3', await yazi('.ilerle .say b'));

    await u.tikla(/^4Dışa aktar$/); await bekle(120); denet('bağlı projede “Kayıtlarımı gönder” seçili, adı dolu', await u.js('document.querySelector("dialog input[type=radio]:checked").value') === 'donus' && await u.js('document.querySelector(".kisiS input").value') === 'Eren');
    denet('kaç kayıt gideceği ve eksikler yazar', /1 kayıt gidecek/.test(await yazi('dialog .ic')) && /2 replik daha kaydedilmedi/.test(await yazi('dialog .ic')) && /1 replik yeniden isteniyor/.test(await yazi('dialog .ic')), await yazi('dialog .ic')); await herBoy('donus', 'dialog');
    await u.tikla(/^Bütün tekrarları gönder$/); await u.tikla(/^Paketi hazırla$/); await u.kadar('!!document.querySelector("dialog .sonuc.iyi")'); await bekle(80); denet('dönüş paketi ayarlarıyla istenir', JSON.stringify(await u.js(`${P}.ayar`)) === '{"kisi":"Eren","hepsi":true}' && /Eren kayıtları\.resonapaket hazır.*Klasörü aç.*belge/.test(await yazi('.aktarAlt')), await yazi('.aktarAlt')); await herBoy('donus-hazir', 'dialog'); await kapat();
    await u.js('resona = undefined, __durum.projeKapat()').catch(() => u.js('__durum.projeKapat()')); await u.kadar('!!document.querySelector(".acAd")');

    await u.tikla('.pr'); await u.kadar('!!document.querySelector(".kayitE")'); await bekle(150);
    await u.tikla(/^Dosya$/); await bekle(80); await resim('menu'); for (const [en, boy] of BOYLAR) { await u.boyut(en, boy); await resim(`menu-${en}`); denet(`Dosya menüsü ${en}x${boy} sığar`, await u.js('document.querySelector(".menu").getBoundingClientRect().bottom <= innerHeight')); } await u.boyut(1440, 900);
    await u.tikla(/^Oyuncuya gönder…$/); await bekle(120); denet('bağsız projede “Kayıtlarımı gönder” nedeniyle kapalı', await u.js('document.querySelector("dialog input[value=donus]").disabled') && /Yönetmenin yolladığı paketle/.test(await yazi('.ekip .yok')));
    denet('ad ve karakter seçilmeden hazırlanmaz', await u.js('document.querySelector("dialog footer .asil").disabled')); await herBoy('gidis', 'dialog');
    await u.tikla('.kisiS input'); await u.yaz('Zeynep'); await u.tikla('.karakterS li:nth-child(1) label'); await u.tikla('.karakterS li:nth-child(3) label'); await bekle(80); denet('özet seçime uyar', /11 replik gidecek, 6 tanesi onun/.test(await yazi('dialog .ic')), await yazi('dialog .ic')); await herBoy('gidis-secili', 'dialog');
    const idler = await u.js('__sahte.proje().karakterler.filter(k => k.ad === "Nehir" || k.ad === "Sarp").map(k => k.id)');
    await u.tikla(/^Paketi hazırla$/); await bekle(300); await resim('gidis-yaziliyor'); await u.kadar('!!document.querySelector("dialog .sonuc.iyi")'); await bekle(80); denet('gidiş paketi ayarlarıyla istenir', JSON.stringify(await u.js(`${P}.ayar`)) === JSON.stringify({ kisi: 'Zeynep', karakterler: idler, video: true }), JSON.stringify(await u.js(`${P}.ayar`))); await herBoy('gidis-hazir', 'dialog'); await kapat();
    await u.tikla(/^4Dışa aktar$/); await bekle(120); await herBoy('disa-aktar', 'dialog'); await kapat();

    await u.tikla('.replik[data-no="1"]'); await bekle(80); await resim('yonetmen'); await u.tikla('.metin .yenidenD'); await bekle(60); await u.yaz('biraz daha kızgın oku'); for (const [en, boy] of BOYLAR) { await u.boyut(en, boy); await resim(`not-${en}`); denet(`not kutusu ${en}x${boy} sığar`, await u.js('(() => { const f = document.querySelector(".metin .yenidenF"), i = f.querySelector("input").getBoundingClientRect(); return f.scrollWidth <= f.clientWidth && i.width >= 120; })()')); } await u.boyut(1440, 900);
    await u.tus('Space'); denet('yazarken Boşluk çalmaz', !await u.js(`${S}.caliyor`)); await u.js('document.querySelector(".yenidenF").requestSubmit()'); await bekle(120);
    denet('Enter ile istenir, listede görünür', await u.js('__sahte.proje().replikler[0].durum') === 'yeniden' && await yazi('.yenidenY') === 'Yeniden isteniyor: biraz daha kızgın oku' && await var_('.replik.yeniden[data-no="1"]'), await yazi('.yenidenY')); for (const [en, boy] of BOYLAR) { await u.boyut(en, boy); await resim(`istendi-${en}`); } await u.boyut(1440, 900);
    await u.tikla(/^2Düzelt$/); await bekle(120); await u.js(`(() => { const p = __sahte.proje(), a = p.alimlar.find(a => a.replik === p.replikler[0].id && p.klipler.some(k => k.kaynak.belge === a.belge)); __durum.useArayuz.setState({ secili: new Set([p.klipler.find(k => k.kaynak.belge === a.belge).id]) }); })()`); await bekle(100);
    denet('Düzelt’te de neden görünür', await yazi('.yenidenB .yenidenY') === 'Yeniden isteniyor: biraz daha kızgın oku'); await resim('ozellik'); await u.tikla('.yenidenB .yenidenD'); await bekle(80); for (const [en, boy] of BOYLAR) { await u.boyut(en, boy); await resim(`ozellik-not-${en}`); denet(`Düzelt’te not kutusu ${en}x${boy} sığar`, await u.js('(() => { const f = document.querySelector(".yenidenB .yenidenF"), i = f.querySelector("input").getBoundingClientRect(); return f.scrollWidth <= f.clientWidth && i.width >= 120; })()')); } await u.boyut(1440, 900);
    await u.tikla('.yenidenF [title="Yeniden istemekten vazgeç"]'); await bekle(120); denet('vazgeçilir', await u.js('__sahte.proje().replikler[0].durum') === 'kaydedildi' && !await var_('.yenidenY')); await u.tus('ctrl+z'); await bekle(80); denet('tek geri al', await u.js('__sahte.proje().replikler[0].durum') === 'yeniden');

    await u.tikla(/^1Kayıt yap$/); await u.tikla('.replik[data-no="2"]'); await u.js('__durum.duzenlemeAc(__sahte.proje().replikler[1])'); await bekle(80); await u.js('__durum.taslakKoy({ metin: "Yarım kalan yazı" })');
    for (const ad of ['guncel', 'guncelAyni', 'donusUyarili', 'donusAyni', 'donus']) { await u.js(`${P}.ver(${JSON.stringify(ad)})`); await bekle(80); await herBoy(`paket-${ad}`, '.paketP'); }
    denet('gelen paket öncekinin yerine geçer, öncekiler bırakılır', await u.js(`document.querySelectorAll('.paketP').length === 1 && ${P}.birakilan.slice(-4).join()`) === 'guncel,guncelAyni,donusUyarili,donusAyni'); denet('dönüş sayıları okunur', /Eren 12 kayıt gönderdi.*9’u yerine konacak, 2’si tekrarlara eklenecek, 1’i sende zaten var\./.test(await yazi('.paketP')), await yazi('.paketP'));
    await u.tus('Space'); await bekle(60); await u.kadar(`!${S}.paket`); denet('pencere açıkken Boşluk kaydı ya da çalmayı başlatmaz', !await u.js(`${S}.caliyor`)); denet('yazılan metin önce kaydedilir', await u.js('__sahte.proje().replikler[1].metin') === 'Yarım kalan yazı');
    await bekle(100); await resim('eklendi'); denet('sonuç söylenir', /9 kayıt yerine kondu/.test(await yazi('.bilgiY')));
    await u.dosyaBirak(path.join(k, 'donusAyni.resonapaket.zip'), 600, 300); await u.kadar('!!document.querySelector(".paketP")'); denet('açık projeye bırakılan, sonuna zip eklenmiş paket önizlenir', /Hepsi sende zaten var/.test(await yazi('.paketP'))); await kapat();
    await u.js(`${P}.secilen = 'guncel'; true`); await u.tikla(/^Dosya$/); await u.tikla(/^Paket aç…$/); await u.kadar('!!document.querySelector(".paketP")'); denet('Dosya menüsündeki “Paket aç” açık projede çalışır', /3 replik değişti/.test(await yazi('.paketP'))); await kapat();
    denet('konsol temiz', !u.konsol.length, u.konsol.join(' | ').slice(0, 400));
  } catch (e) { denet('arayüz akışı', false, e.stack); await resim('hata-anı'); } finally { await u.bitir(); }
}

async function gercek() {
  const ac = ad => { const y = path.join(k, ad); fs.mkdirSync(y); return Kullanici.ac(y, { en: 1440, boy: 900 }); }, gidis = path.join(k, 'gidis.resonapaket'), donus = path.join(k, 'donus.resonapaket'); fs.rmSync(gidis, { force: true });
  let y = null, o = null;
  const yazi = (u, sec) => u.js(`document.querySelector(${JSON.stringify(sec)})?.innerText.replace(/\\s+/g, ' ').trim() ?? ''`), resim = (u, ad) => RESIM ? u.resim(path.join(RESIM, `g-${ad}.png`)) : null;
  const hazirla = async (u, yol) => { fs.writeFileSync(u.kaydetKancasi, yol); await u.tikla(/^Paketi hazırla$/); await u.kadar('!!document.querySelector("dialog .sonuc")', 60000); denet(`${path.basename(yol)} yazılır`, await u.js('!!document.querySelector("dialog .sonuc.iyi")') && fs.existsSync(yol), await yazi(u, 'dialog .sonuc')); await u.tikla('.pencere [aria-label="Kapat"]'); };
  try {
    y = await ac('yonetmen');
    if (!await y.js('resona.paketBirak("00000000-0000-4000-8000-000000000000").then(() => true, () => false)')) { console.log('  atlandı: ana süreçte ekip paketi daha yok'); return; }
    const film = filmUret(k, { sure: 8, boy: '640x360', bipler: [1.5] }).mp4, srt = srtUret(k, [[1, 2, 'Ayşe: Geldin mi?'], [3, 4, 'Can: Geldim.'], [5, 6, 'Ayşe: Otur.']]);
    await y.cagir('yeniProje', 'Birinci bölüm'); await y.hazir(); await y.dosyaEkle('video', film); await y.dosyaEkle('srt', srt); const yp = await y.projede(p => p.replikler.length === 3 && p.videolar.length === 1, 'hazırlık');
    await y.tikla(/^Dosya$/); await y.tikla(/^Oyuncuya gönder…$/); await y.tikla('.kisiS input'); await y.yaz('Eren'); await y.tikla('.karakterS li:nth-child(1) label'); await hazirla(y, gidis);

    o = await ac('oyuncu'); await o.kadar('!!document.querySelector(".acAd")'); await o.dosyaBirak(gidis, 400, 300); await o.kadar('!!document.querySelector(".paketP")', 20000); await resim(o, 'oyuncu-onizleme');
    denet('oyuncuda önizleme doğru', /Eren için paket.*Birinci bölüm.*3 replik, 2’si senin \(Ayşe\)\. Video içinde\./.test(await yazi(o, '.paketP')), await yazi(o, '.paketP'));
    await o.tikla(/^Projeyi kur$/); const op = await o.projede(p => p.replikler.length === 3 && p.videolar.length === 1, 'oyuncu projesi', 60000); await o.kadar('!document.querySelector(".paketP")', 30000); await o.hazir();
    denet('replik kimlikleri aynı, proje kimliği ayrı', op.id !== yp.id && op.replikler.map(r => r.id).join() === yp.replikler.map(r => r.id).join());
    denet('liste oyuncunun karakterine süzülü açılır', await o.js('document.querySelectorAll(".replik").length') === 2); await resim(o, 'oyuncu');
    await o.tikla('.replik[data-no="1"]'); const kayit = await o.kaydet(1200), ham = kayit.p.medya.find(m => m.id === kayit.alim.hamMedya), hamYol = path.join(o.klasoru(), ham.konum.yol);
    await o.tikla(/^4Dışa aktar$/); denet('dönüşte ad dolu, bir kayıt gider', await o.js('document.querySelector(".kisiS input").value') === 'Eren' && /1 kayıt gidecek/.test(await yazi(o, 'dialog .ic')), await yazi(o, 'dialog .ic')); await hazirla(o, donus);

    await y.dosyaBirak(donus, 600, 300); await y.kadar('!!document.querySelector(".paketP")', 20000); await resim(y, 'yonetmen-onizleme');
    denet('yönetmende önizleme doğru', /Eren 1 kayıt gönderdi.*Yerine konacak\./.test(await yazi(y, '.paketP')), await yazi(y, '.paketP')); await y.tikla(/^Kayıtları ekle$/);
    const son = await y.projede(p => p.alimlar.length === 1 && p.klipler.some(c => c.kaynak.belge === p.alimlar[0].belge), 'birleştirme', 60000); await y.kadar('!document.querySelector(".paketP")', 30000);
    denet('kayıt yerine konur, dosya bit bit aynı', son.replikler[0].durum === 'kaydedildi' && sha(path.join(y.klasoru(), son.medya.find(m => m.id === son.alimlar[0].hamMedya).konum.yol)) === sha(hamYol)); await resim(y, 'yonetmen');
    await y.dosyaBirak(donus, 600, 300); await y.kadar('!!document.querySelector(".paketP")', 20000); denet('aynı paket ikinci kez: zaten var', /zaten var/.test(await yazi(y, '.paketP')), await yazi(y, '.paketP')); await y.tus('Escape');
    denet('konsol temiz (gerçek)', !y.konsol.length && !o.konsol.length, [...y.konsol, ...o.konsol].join(' | ').slice(0, 400));
  } catch (e) { denet('gerçek akış', false, e.stack); if (o && !o.oldu) await resim(o, 'hata-oyuncu'); if (y && !y.oldu) await resim(y, 'hata-yonetmen'); } finally { for (const u of [o, y]) if (u && !u.oldu) await u.kapat(); }
}

if (istenen.includes('sahte')) await sahte();
if (istenen.includes('gercek')) await gercek();
bitir();
