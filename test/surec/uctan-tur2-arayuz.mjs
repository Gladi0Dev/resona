import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { ff, filmUret, Kullanici, srtUret } from './kullanici.mjs';

const k = klasorAc('tur2-arayuz'), y = (...a) => path.join(k, ...a), kok = y('projeler'), istenen = process.env.BOLUM?.split(',') ?? null, kanca = y('kanca.txt'), ay = b => fs.appendFileSync(kanca, `${b}\n`);
fs.writeFileSync(kanca, '');
const ayar = { en: 1366, boy: 768, aygit: fileURLToPath(new URL('./ana-aygit.mjs', import.meta.url)), ortam: { ARACI_KANCA: kanca } };
let u = await Kullanici.ac(k, ayar);
const seritler = () => u.js('[...document.querySelectorAll(".uyariS")].map(e => e.innerText.replace(/\\s+/g, " ").trim())'), hepsi = async () => (await seritler()).join(' | '), var_ = async d => (await seritler()).some(s => d.test(s));
const temizle = () => u.js('document.querySelectorAll(\'.uyariS [aria-label="Kapat"],.bilgiY [aria-label="Kapat"]\').forEach(b => b.click())');
const resim = async ad => { if (process.env.RESIM) { await bekle(150); await u.resim(path.join(process.env.RESIM, `${ad}.png`)); } };
const boyut = async (width, height) => { await u.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await bekle(250); };
const menu = async ad => { await u.tikla(/^Dosya$/); await u.tikla(ad); }, kapali = () => u.kadar('!!document.querySelector(".acAd") && !document.querySelector(".mesgul")'), kapatP = async () => { await menu(/^Projeyi kapat$/); await kapali(); await bekle(200); };
const bos = async () => { await u.tikla(/^Videosuz başla$/); await u.projede(p => !p.klipler.length, 'boş proje'); await u.hazir(); await bekle(150); };
const birak = async (files, x = 500, yy = 330) => { const data = { items: [], files, dragOperationsMask: 1 }; for (const type of ['dragEnter', 'dragOver', 'dragOver', 'drop']) { await u.cdp('Input.dispatchDragEvent', { type, x, y: yy, data }); await bekle(40); } await bekle(150); await u.kadar('!document.querySelector(".mesgul") && !/…$/.test(document.querySelector(".durumC [role=status]")?.textContent ?? "")', 20000); await bekle(150); };
const ton = (ad, sn = 1.4) => { ff('-f', 'lavfi', '-i', `sine=frequency=440:sample_rate=48000:duration=${sn}`, '-c:a', 'pcm_s16le', y(ad)); return y(ad); };
async function bolum(ad, is) {
  if (istenen && !istenen.includes(ad)) return;
  console.log(ad);
  try { await is(); denet(`${ad}: konsol temiz`, !u.konsol.length, u.konsol.join(' | ')); u.konsol.length = 0; } catch (e) { denet(`${ad}: akış`, false, `${e.stack}\n${u.cikti.slice(-1500)}`); if (!u.oldu) await resim(`${ad}-hata`); }
  if (!u.oldu && await u.js('!!document.querySelector(".projeAd")')) { await u.tus('Escape'); await u.js('document.querySelector("dialog [aria-label=Kapat]")?.click()'); await u.cagir('projeKapat').catch(() => {}); await kapali(); }
}
const SATIRLAR = [[1, 2.4, 'Ayşe: Geldin demek.'], [4, 5.4, 'Ali: Yol uzundu.'], [7, 8.4, 'Ayşe: Otur biraz.']], srt = srtUret(k, SATIRLAR), bozukSrt = y('bozuk.srt');
fs.writeFileSync(bozukSrt, 'bu bir altyazı değil');

await bolum('birakma', async () => {
  const film = filmUret(k, { sure: 6, boy: '640x360', bipler: [1.5] }).mp4;
  ff('-i', film, '-c', 'copy', y('film.mkv')); fs.writeFileSync(y('eski.avi'), 'RIFFxxxxAVI LIST'); fs.writeFileSync(y('ag.webm'), Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3]));
  for (const ad of ['film.mkv', 'eski.avi', 'ag.webm']) { await temizle(); await birak([y(ad)]); denet(`açılışa ${path.extname(ad)} bırakınca önce dönüştürmek gerektiği söylenir`, (await seritler()).length === 1 && await var_(new RegExp(`${ad}.*Önce MP4’e.*dönüştür`)), await hepsi()); if (ad === 'film.mkv') await resim('a-mkv'); }
  denet('açılmayan videolar proje kurmaz', !fs.existsSync(kok) || !fs.readdirSync(kok).length);
  await temizle(); await birak([film]); await u.projede(p => p.klipler.length === 1, 'video'); await u.hazir(); denet('tek ses izli videoda iz uyarısı çıkmaz', !await var_(/ses izi/), await hepsi());
  await birak([y('film.mkv')]); denet('açık projeye MKV bırakınca da aynısı söylenir', await var_(/film\.mkv.*Önce MP4’e.*dönüştür/), await hepsi()); denet('açık proje MKV’den etkilenmez', (await u.p()).medya.length === 2);
  await temizle(); const kendi = fs.readdirSync(u.klasoru()).find(a => a.endsWith('.resona')), onceki = await u.p(); await birak([path.join(u.klasoru(), kendi)]); denet('açık projeye proje dosyası bırakınca ne yapılacağı söylenir, proje açık kalır', (await seritler()).length === 1 && await var_(/bir proje dosyası.*önce bu projeyi kapat/) && (await u.p()).id === onceki.id, await hepsi());
  const id = (await u.p()).id, dosya = path.join(u.klasoru(), fs.readdirSync(u.klasoru()).find(a => a.endsWith('.resona'))); await kapatP();
  fs.mkdirSync(y('tek')); fs.copyFileSync(dosya, y('tek', path.basename(dosya))); await birak([y('tek', path.basename(dosya))]);
  denet('açılışa tek başına proje dosyası bırakınca çift tıktaki açıklama çıkar', await var_(/tek başına açılmaz.*klasörün tamamını/) && await u.js('!!document.querySelector(".acAd")'), await hepsi()); await resim('a-tek');
  await birak([dosya]); await u.projede(p => p.id === id, 'bırakılan proje', 6000); denet('açılışa klasöründeki proje dosyası bırakılınca açılır ve eski uyarı kalkar', !(await seritler()).length, await hepsi()); await kapatP();
  ff('-i', film, '-f', 'lavfi', '-i', 'sine=f=300:r=48000:d=6', '-map', '0:v', '-map', '0:a', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-shortest', y('cift.mp4'));
  await birak([y('cift.mp4')]); await u.projede(p => p.klipler.length === 1, 'iki sesli video'); await bekle(200); denet('iki ses izli videoda yalnız ilkinin alındığı söylenir', await var_(/2 ses izi var, yalnız ilki alındı/), await hepsi()); await resim('b-iki-iz');
});

await bolum('serit', async () => {
  await bos(); const ekle = async yol => { u.sec(yol); await menu(/^Altyazı ekle/); await bekle(500); };
  await ekle(bozukSrt); denet('okunmayan altyazı söylenir', await var_(/okunabilen satır yok/), await hepsi()); await ekle(srt); await u.projede(p => p.replikler.length === 3, 'srt'); denet('ardından doğrusu eklenince hata şeridi kalkar', !(await seritler()).length, await hepsi()); await resim('3-sonra');
  await birak([bozukSrt, ton('bir.wav')]); await u.projede(p => p.klipler.length === 1, 'ses'); denet('birlikte bırakılanlardan birinin hatası kaybolmaz', await var_(/okunabilen satır yok/), await hepsi());
  await birak([ton('iki.wav', 1.1)]); await u.projede(p => p.klipler.length === 2, 'ikinci ses'); denet('sonraki doğru bırakmada eski hata kalkar', !(await seritler()).length, await hepsi());
});

await bolum('hedef', async () => {
  await bos(); await u.dosyaEkle('srt', srt); await u.dosyaEkle('ses', ton('Ses 1.wav', 9)); await u.projede(p => p.klipler.length === 1 && p.replikler.length === 3, 'hazırlık'); await u.tikla('.replik[data-no="1"]');
  const olc = () => u.js('(() => { const s = document.querySelector(".hedef>span"), sr = s.getBoundingClientRect(), g = document.createRange(), adR = (g.selectNodeContents(s.querySelector("b")), [...g.getClientRects()]), d = document.querySelector(".hedef .dg"), b = d.querySelector("b"), r = d.getBoundingClientRect(); return { en: s.clientWidth, yazi: s.innerText, okunur: s.querySelector("b").textContent === "Hedef: Ayşe" && adR.every(q => q.left >= sr.left - 0.5 && q.right <= sr.right + 0.5 && q.bottom <= sr.bottom + 0.5) && sr.bottom <= document.querySelector(".tasima").getBoundingClientRect().bottom, ad: !!b && getComputedStyle(b).display !== "none", acik: getComputedStyle(d.querySelector("span")).display !== "none", sag: innerWidth - r.right, baslik: d.title }; })()');
  for (const [en, boy] of [[944, 561], [1024, 700], [1200, 700], [1239, 700], [1366, 768]]) { await boyut(en, boy); const o = await olc(); await resim(`7-${en}`); denet(`${en} pikselde kaydın gideceği iz okunur, düğmede başka iz adı tek başına durmaz`, o.ad === o.acik && o.okunur && o.sag >= 0 && /İz: Ses/.test(o.baslik), JSON.stringify(o)); }
  await boyut(1366, 768);
});

await bolum('kopma', async () => {
  await bos(); await u.tikla('.kayitD'); await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"'); await bekle(1100); ay('girisKop'); await u.projede(p => p.alimlar.length === 1, 'kopan kayıt'); await bekle(400); await resim('8-kopunca');
  denet('kayıtta mikrofon kopunca hem kopma hem kurtulan ses söylenir', await var_(/Mikrofon bağlantısı koptu.*Takınca kendiliğinden bağlanır/) && await var_(/ses kaydedildi \(00:0\d/), await hepsi());
  ay('girisTak'); await u.kadar('!__o.filter(o => o.t === "ses").at(-1).ses.girisKoptu', 20000); await u.hazir(); await bekle(500); await resim('8-takinca');
  denet('takılınca kopma uyarısı kalkar, kurtulan ses bilgisi kalır', !await var_(/Takınca|bağlantısı koptu/) && await var_(/ses kaydedildi \(00:0\d/), await hepsi());
  await u.kaydet(700); denet('yeni kayıt eski kaydın bilgisini kaldırır', !await var_(/ses kaydedildi/), await hepsi());
});

await bolum('aktar', async () => {
  await bos(); await u.dosyaEkle('ses', ton('uzun.wav', 1200)); await u.projede(p => p.klipler.length === 1, 'uzun ses'); await u.tikla(/^4Dışa aktar$/); await u.tikla('dialog .yan [value="izler"]'); await bekle(200);
  const izler = () => fs.readdirSync(kok).flatMap(a => fs.readdirSync(path.join(kok, a))).filter(a => / - izler/.test(a)).length, sifirla = () => u.js('__o = __o.filter(o => o.t !== "aktar"); true'), bittiler = () => u.js('__o.filter(o => o.t === "aktar" && o.bitti).map(o => o.vazgecildi ? "V" : "B").join("")'), bitince = n => u.kadar(`__o.filter(o => o.t === "aktar" && o.bitti).length >= ${n}`, 60000);
  const bas = async (n, clickCount) => { await u.fare('mousePressed', n.x, n.y, { button: 'left', buttons: 1, clickCount }); await bekle(15); await u.fare('mouseReleased', n.x, n.y, { button: 'left', clickCount }); }, cift = async (sec, ara) => { const n = await u.nokta(sec); await bas(n, 1); await bekle(ara); await bas(n, 2); };
  for (const ara of [120, 300]) { await sifirla(); await u.tikla(/^Ayır$/); await bekle(600); const once = izler(); await cift(/^Vazgeç$/, ara); await bitince(1); await bekle(700); denet(`Vazgeç’e çift tıklamak işi yeniden başlatmaz (${ara} ms)`, await bittiler() === 'V' && izler() <= once && /Vazgeçildi/.test(await u.js('document.querySelector(".sonuc")?.textContent ?? ""')) && await u.js('!document.querySelector(".cubukI[role=progressbar]")'), await bittiler()); }
  await u.tikla('dialog [aria-label="Kapat"]'); await u.tus('ctrl+z'); await u.projede(p => !p.klipler.length, 'geri al'); await u.dosyaEkle('ses', ton('kisa.wav')); await u.projede(p => p.klipler.length === 1, 'kısa ses'); await u.tikla(/^4Dışa aktar$/); await u.tikla('dialog .yan [value="izler"]'); await bekle(200);
  for (const ara of [150, 300]) { await sifirla(); const once = izler(); await cift(/^Ayır$/, ara); await bitince(1); await bekle(700); denet(`kısa projede Ayır’a çift tıklamak tek klasör yazar (${ara} ms)`, await bittiler() === 'B' && izler() === once + 1, `${await bittiler()}, ${izler() - once} klasör`); }
  await sifirla(); let once = izler(); await u.tikla(/^Ayır$/); await bitince(1); await u.tikla(/^Ayır$/); await bitince(2); await bekle(200); denet('ayrı ayrı iki tıklama iki iş yapar', izler() === once + 2, `${izler() - once} klasör`);
  const o = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }, enter = async n => { for (let i = 0; i < n; i++) { await u.cdp('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', autoRepeat: i > 0, ...o }); await bekle(33); } await u.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...o }); };
  for (const [tus, vur] of [['Enter', () => enter(1)], ['Boşluk', () => u.tus('Space')]]) { await sifirla(); once = izler(); await u.js('[...document.querySelectorAll("dialog footer button")].at(-1).focus()'); await vur(); await bitince(1); await vur(); await bitince(2); await bekle(200); denet(`${tus} ile başlatılır, art arda iki iş engellenmez`, await bittiler() === 'BB' && izler() === once + 2, `${await bittiler()}, ${izler() - once} klasör`); }
  await sifirla(); once = izler(); await enter(25); await bitince(1); await bekle(300);
  denet('Enter’a basılı tutmak tek iş yapar', await bittiler() === 'B' && izler() === once + 1, `${await bittiler()}, ${izler() - once} klasör`);
});

await bolum('kirpma', async () => {
  await bos(); await u.dosyaEkle('ses', ton('kirp.wav', 8)); const k0 = (await u.projede(q => q.klipler.length === 1, 'ses')).klipler[0]; await u.tikla(/^2Düzelt$/); await bekle(250);
  const c = await u.cizelge(), yy = c.y(k0), x = c.x(k0.bas + k0.uzunluk) - 2, cek = async (...l) => { await u.fare('mouseMoved', x, yy); await u.fare('mousePressed', x, yy, { button: 'left', buttons: 1, clickCount: 1 }); for (const n of l) { await u.fare('mouseMoved', x + n, yy, { button: 'left', buttons: 1 }); await bekle(30); } await u.fare('mouseReleased', x + l.at(-1), yy, { button: 'left', clickCount: 1 }); await bekle(300); return (await u.p()).klipler[0].uzunluk; };
  const geri = await cek(-20, -60, -100, 15); denet('kenarı içeri çekip sesin ucunun ötesine geri götürünce klip kısalmaz', geri === k0.uzunluk, `${k0.uzunluk} / ${geri}`);
  const kisa = await cek(-20, -60, -100); denet('kenarı içeri çekip bırakınca klip kısalır', kisa < k0.uzunluk, `${k0.uzunluk} / ${kisa}`);
});

await bolum('guzeltik', async () => {
  await bos(); await u.dosyaEkle('ses', (ff('-f', 'lavfi', '-i', 'anoisesrc=r=48000:a=0.1:d=400', '-c:a', 'pcm_s16le', y('uzungurultu.wav')), y('uzungurultu.wav'))); await u.projede(q => q.klipler.length === 1, 'ses'); await u.tikla(/^3Sesi güzelleştir$/); await bekle(250); await u.tikla('.kart'); await bekle(300);
  const sifirla = () => u.js('__o = __o.filter(o => o.t !== "guzel"); true'), bittiler = () => u.js('__o.filter(o => o.t === "guzel" && o.bitti).map(o => o.vazgecildi ? "V" : "B").join("")'), suruyor = () => u.js('!!document.querySelector(".islemS")');
  const cift = async (sec, ara) => { const n = await u.nokta(sec); for (const clickCount of [1, 2]) { if (clickCount > 1) await bekle(ara); await u.fare('mousePressed', n.x, n.y, { button: 'left', buttons: 1, clickCount }); await bekle(15); await u.fare('mouseReleased', n.x, n.y, { button: 'left', clickCount }); } };
  for (const ara of [80, 300]) {
    await sifirla(); await cift(/^Uygula$/, ara); await bekle(600); denet(`Uygula’ya çift tıklamak işi durdurmaz (${ara} ms)`, await bittiler() === '' && await suruyor(), await bittiler());
    await cift(/^Vazgeç$/, ara); await u.kadar('__o.some(o => o.t === "guzel" && o.bitti)', 30000); await bekle(700); denet(`Vazgeç’e çift tıklamak işi yeniden başlatmaz (${ara} ms)`, await bittiler() === 'V' && !await suruyor(), await bittiler());
  }
});

await bolum('guzel', async () => {
  await bos(); await u.dosyaEkle('ses', (ff('-f', 'lavfi', '-i', 'anoisesrc=r=48000:a=0.1:d=8', '-c:a', 'pcm_s16le', y('gurultu.wav')), y('gurultu.wav'))); let p = await u.projede(q => q.klipler.length === 1, 'ses'); await u.tikla(/^2Düzelt$/); await bekle(250);
  const isli = q => q.klipler.map(x => !!x.ekler?.['resona.guzellestir']), c = await u.cizelge(), k0 = p.klipler[0], x = c.x(k0.bas + k0.uzunluk / 2), yy = c.y(k0), bas = () => u.fare('mousePressed', x, yy, { button: 'left', buttons: 1, clickCount: 1 }), cek = n => u.fare('mouseMoved', x + n, yy, { button: 'left', buttons: 1 }), kaldir = n => u.fare('mouseReleased', x + n, yy, { button: 'left', clickCount: 1 });
  const isle = async () => { await u.js('__o = __o.filter(o => o.t !== "guzel"); true'); await u.cagir('guzellestir', [(await u.p()).klipler[0].id], { dertler: ['roket'], guc: 50, duzey: false }); await u.kadar('__o.some(o => o.t === "guzel" && o.bitti)', 40000); await u.projede(q => isli(q)[0], 'işlenmiş'); await bekle(150); };
  const gorunen = async () => { await u.tikla(/^3Sesi güzelleştir$/); await bekle(300); const v = await u.js('[document.querySelector(".guzelE .liste").innerText.replace(/\\s+/g, " "), [...document.querySelectorAll(".onceS button")].every(b => !b.disabled)]'); await u.tikla(/^2Düzelt$/); await bekle(250); return v; };
  for (const [ad, esc] of [['basılı tutup bırakınca', false], ['sürüklerken Esc’e basınca', true]]) {
    await u.fare('mouseMoved', x, yy); await bas(); if (esc) for (let i = 1; i < 6; i++) { await cek(i * 6); await bekle(15); } await isle(); if (esc) await u.tus('Escape'); await kaldir(0); await bekle(200);
    const [liste, acik] = await gorunen(); denet(`iş biterken klip ${ad} ekran işlenmiş hâli gösterir`, acik && !/Ham ses/.test(liste), liste); if (!esc) await resim('20-guzel');
    p = await u.p(); denet('klip yerinden oynamaz', p.klipler[0].bas === k0.bas); await u.tus('ctrl+z'); await u.projede(q => !isli(q)[0], 'geri al');
  }
  await u.fare('mouseMoved', x, yy); await bas(); for (let i = 1; i < 6; i++) { await cek(i * 6); await bekle(15); } await isle(); for (let i = 6; i < 12; i++) { await cek(i * 6); await bekle(15); } await kaldir(66); p = await u.projede(q => q.klipler[0].bas > 0, 'taşıma'); await bekle(200);
  denet('iş sürerken sürüklenip bırakılan klip hem taşınır hem işlenmiş kalır', isli(p)[0] && !/Ham ses/.test((await gorunen())[0])); await u.tus('ctrl+z'); await u.projede(q => q.klipler[0].bas === 0 && isli(q)[0], 'taşımayı geri al'); await u.tus('ctrl+z'); await u.projede(q => !isli(q)[0], 'işlemeyi geri al');
  await bas(); await isle(); await kaldir(0); await bekle(200); await u.tus('r'); await u.tiklaYer(x, yy); p = await u.projede(q => q.klipler.length === 2, 'kesme'); denet('ardından kesilince iki parça da işlenmiş kalır', isli(p).every(Boolean), isli(p).join()); await u.tus('v');
});

await bolum('izadi', async () => {
  await bos(); await u.dosyaEkle('srt', srt); await u.projede(p => p.replikler.length === 3, 'srt'); await u.tikla('.replik[data-no="1"]'); await u.kaydet(600); const adlar = async () => (await u.p()).izler.map(z => z.ad).join();
  const adAc = async () => { await u.tikla(/^2Düzelt$/); await bekle(150); const b = await u.kutu('.izB:last-of-type .ad'); for (const clickCount of [1, 2]) { await u.fare('mousePressed', b.x + 15, b.oy, { button: 'left', buttons: 1, clickCount }); await u.fare('mouseReleased', b.x + 15, b.oy, { button: 'left', clickCount }); } await u.kadar('document.activeElement?.getAttribute("aria-label") === "İz adı"', 3000); };
  await adAc(); await u.yaz('Fatma'); await u.tus('ctrl+s'); await bekle(250); denet('iz adı kutusunda Ctrl+S adı kaydeder, kutuyu kapatır', /Fatma/.test(await adlar()) && await u.js('!document.querySelector(\'input[aria-label="İz adı"]\')'), await adlar()); denet('nokta koymaz, tek adımda geri alınır', !/Dönüş noktası/.test(await u.js('document.querySelector(".bilgiY")?.textContent ?? ""')) && (await u.durum()).geriAd === 'İz adı');
  await u.tus('ctrl+z'); await u.projede(p => p.izler.some(z => z.ad === 'Ayşe'), 'geri al'); await adAc(); await u.yaz('Yok'); await u.tus('Escape'); await bekle(150); denet('Esc yine bırakır', !/Yok/.test(await adlar()), await adlar());
  await adAc(); await u.yaz('Zeynep'); await u.kapat(); u = await Kullanici.ac(k, ayar); await u.tikla('.pr'); await u.projede(p => p.replikler.length === 3, 'yeniden açılış'); denet('pencere kapanırken yazılan iz adı kaybolmaz', /Zeynep/.test(await adlar()), await adlar());
});

await u.kapat();
bitir();
fs.rmSync(k, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
