import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, KOK, YEREL } from './ana-ortak.mjs';
import { ff, filmUret, Kullanici, srtUret } from './kullanici.mjs';

const resimde = process.env.RESIM;
let k, film, srt, u;
const yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), var_ = sec => u.js(`!!document.querySelector(${JSON.stringify(sec)})`);
const resim = async ad => { if (resimde) { await bekle(150); await u.resim(path.join(resimde, `${ad}.png`)); } };
const replikte = no => u.tikla(`.replik[data-no="${no}"]`), metni = async no => (await u.p()).replikler.find(r => r.no === no).metin;
const kurulu = async () => {
  u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 });
  u.sec(film.mp4); await u.tikla(/^Video seç$/); await u.projede(p => p.klipler.length === 1, 'video'); await u.hazir();
  await u.dosyaEkle('srt', srt); await u.projede(p => p.replikler.length === 3, 'srt'); await bekle(200);
};
const yazmayaBasla = async (no, metin) => { await replikte(no); await u.tikla('[aria-label="Metni ve kişiyi düzenle"]'); await u.kadar('document.activeElement?.tagName === "TEXTAREA"'); await u.tus('ctrl+a'); await u.js('document.activeElement.select()'); await u.yaz(metin); };
const yazildi = (no, metin, ad) => u.projede(p => p.replikler.find(r => r.no === no).metin === metin, ad, 2500).then(() => denet(ad, true), async () => denet(ad, false, await metni(no)));

async function yaziBolumu() {
  await kurulu();
  await yazmayaBasla(1, 'Birinci yeni'); await replikte(2); await yazildi(1, 'Birinci yeni', 'başka repliğe geçince yazılan metin projeye girer');
  await yazmayaBasla(1, 'Adımdan önce'); await u.tikla(/^2Düzelt$/); await yazildi(1, 'Adımdan önce', 'adım değişince yazılan metin projeye girer'); await u.tikla(/^1Kayıt yap$/);
  await yazmayaBasla(2, 'Bırakılan'); await u.tus('Escape'); await bekle(200); denet('Esc yazılanı bırakır', await metni(2) === 'Yol uzundu.' && !await var_('.metinD')); await replikte(3); await bekle(200); denet('Esc’ten sonra gezinince de girmez', await metni(2) === 'Yol uzundu.');
  await yazmayaBasla(2, 'Bırakılan'); await u.tikla(/^Vazgeç$/); await replikte(1); await bekle(200); denet('Vazgeç yazılanı bırakır', await metni(2) === 'Yol uzundu.');
  await yazmayaBasla(2, 'Ctrl S ile'); await u.tus('ctrl+s'); await yazildi(2, 'Ctrl S ile', 'metin kutusunda Ctrl+S kaydeder'); denet('Ctrl+S kutuyu kapatır, dönüş noktası koymaz', !await var_('.metinD') && !/Dönüş noktası/.test(await yazi('.bilgiY')));
  await yazmayaBasla(2, 'Ctrl Enter ile'); await u.tus('ctrl+Enter'); await yazildi(2, 'Ctrl Enter ile', 'metin kutusunda Ctrl+Enter kaydeder');
  await yazmayaBasla(3, 'Kayıtta okunacak'); await u.tikla('.kayitD'); await u.kadar('/Vazgeç|Durdur/.test(document.querySelector(".kayitD").textContent)');
  denet('kayda basınca okuma ekranında yeni metin durur', await yazi('.metinA p') === 'Kayıtta okunacak', await yazi('.metinA p')); await resim('1-kayitta');
  await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"', 15000); await bekle(700); await u.tikla('.kayitD'); await u.projede(p => p.alimlar.length === 1, 'tekrar'); await u.kadar('!document.querySelector(".kayitYazi")'); await yazildi(3, 'Kayıtta okunacak', 'kayda basınca yazılan metin projeye girer');
  await yazmayaBasla(1, 'Provada okunacak'); await u.tikla('.provaD'); await bekle(300); denet('provada da yeni metin okunur', await yazi('.metinA p') === 'Provada okunacak', await yazi('.metinA p')); await u.tikla('.provaD'); await bekle(300);
  await yazmayaBasla(1, 'Aktarmadan önce'); await u.tikla(/^4Dışa aktar$/); await yazildi(1, 'Aktarmadan önce', 'dışa aktarmaya geçince yazılan metin projeye girer'); await u.tikla('dialog [aria-label="Kapat"]');
  await yazmayaBasla(1, 'Kapatmadan önce'); await u.tikla(/^Dosya$/); await u.tikla(/^Projeyi kapat$/); await u.kadar('!!document.querySelector(".pr")'); await u.tikla('.pr'); await u.projede(p => p.replikler.length === 3, 'yeniden açılış'); await yazildi(1, 'Kapatmadan önce', 'projeyi kapatınca yazılan metin kaybolmaz'); await u.hazir();
  await yazmayaBasla(1, 'Pencereden önce'); denet('konsol temiz', !u.konsol.length, u.konsol.join('\n')); await u.kapat();
  u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 }); await u.tikla('.pr'); await u.projede(p => p.replikler.length === 3, 'son açılış'); await yazildi(1, 'Pencereden önce', 'pencereyi kapatınca yazılan metin kaybolmaz');
}

const gelen = (ad, sn = 1.4) => { const y = path.join(k, `${ad}.wav`); ff('-f', 'lavfi', '-i', `sine=frequency=440:sample_rate=48000:duration=${sn}`, '-c:a', 'pcm_s16le', y); return y; };
const birakHepsi = async (files, x, y) => { const data = { items: [], files, dragOperationsMask: 1 }; for (const type of ['dragEnter', 'dragOver', 'dragOver', 'drop']) { await u.cdp('Input.dispatchDragEvent', { type, x, y, data }); await bekle(40); } };
const ustunde = async (yol, x, y) => { const data = { items: [], files: [yol], dragOperationsMask: 1 }; for (const type of ['dragEnter', 'dragOver']) await u.cdp('Input.dispatchDragEvent', { type, x, y, data }); await bekle(120); return { bitir: () => u.cdp('Input.dispatchDragEvent', { type: 'dragCancel', x, y, data }) }; };
const seritler = () => u.js('[...document.querySelectorAll(".uyariS")].map(e => e.innerText.replace(/\\n+/g, " / "))');
const kapat = async () => { await u.tikla(/^Dosya$/); await u.tikla(/^Projeyi kapat$/); await u.kadar('!!document.querySelector(".acAd")'); await bekle(300); };
const klibi = (p, a) => p.klipler.find(x => x.kaynak.belge === a.belge), izAdi = (p, a) => p.izler.find(z => z.id === klibi(p, a).iz).ad;

async function acilisBolumu() {
  u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 }); await u.kadar('!!document.querySelector(".acYeni")'); await bekle(200);
  const metin = path.join(k, 'liste.txt'); fs.writeFileSync(metin, 'x');
  await u.dosyaBirak(metin, 400, 300); await bekle(300); denet('açılışta yanlış dosya söylenir', (await seritler()).length === 1);
  const kutu = await u.kutu('.acSon'), { bitir: birakma } = await ustunde(film.mp4, kutu.ox, kutu.oy); denet('dosya açılışın neresinde olursa olsun kart parlar', await var_('.acYeni.ustu')); await resim('7-acilis-ustunde'); await birakma();
  await birakHepsi([film.mp4, srt, gelen('birlikte')], kutu.ox, kutu.oy);
  const p = await u.projede(q => q.videolar.length === 1 && q.replikler.length === 3 && q.klipler.length === 2, 'video, altyazı ve ses birlikte', 8000).catch(() => null);
  denet('açılışta karttan başka yere bırakılan video açılır, yanındaki altyazı ve ses de eklenir', !!p, JSON.stringify(await u.p().then(q => q && [q.videolar.length, q.replikler.length, q.klipler.length])));
  await u.kadar('!document.querySelector("[role=status]")?.textContent.includes("ekleniyor")'); await bekle(300); denet('proje açılınca eski uyarı kalkar', !(await seritler()).length, (await seritler()).join(' | ')); await resim('3-birlikte');
  { const v = await u.kutu('.video'), { bitir: b } = await ustunde(gelen('mp', 1), v.ox, v.oy); denet('bırakma yazısı ses türlerini sayar', /MP3/.test(await yazi('.birak')), await yazi('.birak span')); await resim('20-birak'); await b(); await bekle(80); }
  await u.dosyaBirak(metin, 600, 300); await bekle(300); denet('projede yanlış dosya söylenir', (await seritler()).length === 1); await kapat(); denet('projenin uyarısı açılış ekranına kalmaz', !(await seritler()).length, (await seritler()).join(' | '));
  denet('konsol temiz', !u.konsol.length, u.konsol.join('\n'));
}

async function uyariBolumu() {
  const kanca = path.join(k, 'kanca.txt'), ay = b => fs.appendFileSync(kanca, `${b}\n`); fs.writeFileSync(kanca, '');
  u = await Kullanici.ac(k, { aygit: path.join(KOK, 'test/surec/ana-aygit.mjs'), ortam: { ARACI_KANCA: kanca }, en: 1366, boy: 768 });
  await u.tikla(/^Videosuz başla$/); await u.projede(() => true, 'proje'); await u.hazir(); await u.dosyaEkle('srt', srt); await u.projede(p => p.replikler.length === 3, 'srt'); await replikte(1); await u.kaydet(900);
  ay('cikisKop'); await u.kadar('__o.filter(o => o.t === "ses").at(-1).ses.cikisKoptu'); await bekle(300); await u.tus('Home'); await u.tus('Space'); await bekle(500);
  denet('kulaklık kopunca söylenir', (await seritler()).some(x => /Kulaklık bağlantısı koptu/.test(x)), (await seritler()).join(' | '));
  ay('cikisTak'); await u.kadar('!__o.filter(o => o.t === "ses").at(-1).ses.cikisKoptu', 20000); await bekle(500); denet('kopukken çalmayı denesen de kulaklık bağlanınca uyarı kalkar', !(await seritler()).some(x => /koptu/.test(x)), (await seritler()).join(' | '));
  await u.dosyaEkle('srt', srtUret(k, [[3, 4.4, 'Ayşe: Geldin demek.'], [5, 6.4, 'Ali: Yol uzundu.'], [7, 8.4, 'Ayşe: Otur biraz.']], 'yeni')).catch(() => {}); await u.kadar('[...document.querySelectorAll(".uyariS button")].some(b => b.textContent === "Kayıtları da taşı")'); denet('altyazı değişince kayıtları taşımak önerilir', true);
  await u.tikla(/^Geri al$/); await u.projede(p => p.replikler.some(r => r.giris === 48000), 'geri al'); await bekle(200); denet('altyazı geri alınınca taşıma önerisi kalkar', !(await seritler()).some(x => /taşı/.test(x)), (await seritler()).join(' | '));
  await u.tikla(/^Yinele$/); await bekle(300); await kapat(); denet('taşıma önerisi kapanan projeyle gider', !(await seritler()).length, (await seritler()).join(' | '));
}

async function duzeltBolumu() {
  await kurulu(); const acikMi = async sec => u.js(`(() => { const l = [...document.querySelectorAll(${JSON.stringify(sec)})]; return l.length ? l.map(e => !e.disabled) : ['yok']; })()`);
  await u.tikla(/^2Düzelt$/); await bekle(200); denet('Özgün ses izinde kayıt düğmesi yoktur', !await var_('[aria-label="Özgün ses: bu ize kaydet"]')); await resim('2-ozgun'); await u.tikla(/^1Kayıt yap$/);
  await replikte(1); const a = (await u.kaydet(1100)).alim; await replikte(2); let s = await u.kaydet(1100), p = s.p; const b = s.alim; denet('kayıtlar kişilerin izine gider', izAdi(p, a) === 'Ayşe' && izAdi(p, b) === 'Ali');
  await u.tikla(/^2Düzelt$/); let c = await u.cizelge(); const orta = x => { const q = klibi(p, x); return [c.x(q.bas + q.uzunluk / 2), c.y(q)]; };
  await u.tiklaYer(...orta(a)); await bekle(100); const surgu = '[aria-label="Klibin ses düzeyi"]', yaz = async v => { await u.js(`(() => { const e = document.querySelector('${surgu}'); e.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, ${v}); e.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`); await bekle(60); await u.js('document.activeElement.blur()'); await bekle(250); };
  await yaz(60); p = await u.p(); const once = klibi(p, a).kazanc; await u.tiklaYer(...orta(b), 2); await bekle(200); await resim('17-iki-klip');
  denet('düzeyleri farklı iki klipte bu yazar, en yükseği görünür', /Düzeyleri farklı/.test(await yazi('.ozellik')) && /0,0 dB/.test(await yazi('.ozellik output')), await yazi('.ozellik output'));
  await yaz(70); p = await u.p(); denet('birlikte kısınca aradaki fark korunur', klibi(p, b).kazanc < 0 && Math.abs(klibi(p, b).kazanc - klibi(p, a).kazanc + once) < 0.11, `önce ${once} / 0, sonra ${klibi(p, a).kazanc} / ${klibi(p, b).kazanc}`); await u.tus('ctrl+z'); await u.projede(q => klibi(q, b).kazanc === 0, 'geri al');
  c = await u.cizelge(); await u.tus('r'); await u.tiklaYer(...orta(a)); await u.projede(q => q.klipler.length === 4, 'kesme'); await u.tiklaYer(...orta(a)); await bekle(200); denet('kesik yere yeniden basınca kesme aracına uygun söylenir', /klibin tam ucu/.test(await yazi('.bilgiY')) && (await u.p()).klipler.length === 4, await yazi('.bilgiY')); await u.tus('v'); await u.tus('ctrl+z'); await u.projede(q => q.klipler.length === 3, 'kesmeyi geri al');
  await u.tus('Escape'); await u.tikla('#sayac'); await u.yaz('8,6'); await u.tus('Enter'); await u.tiklaYer(...orta(a)); await u.tikla('#sayac'); await u.yaz('9'); await u.tus('Enter'); await resim('30-dururken');
  await u.tikla(/^İmleçten kaydet/); await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"', 15000); await bekle(900); await resim('30-kayitta');
  const kapaliOlacak = ['[aria-label="Ayşe: sustur"]', '[aria-label="Ayşe: solo"]', '[aria-label="Ayşe: bu ize kaydet"]', '[aria-label="Ayşe ses düzeyi"]', surgu, '.ozellik .dugmeler button', '.cizelgeP .cubuk button[aria-pressed]', '.izB .ad'];
  for (const sec of kapaliOlacak) { const l = await acikMi(sec); denet(`kayıtta kapalı: ${sec}`, l.length > 0 && l.every(x => x === false), l.join()); }
  const kirmizi = await u.js('(() => { const e = document.querySelector(".ph .phKayit") ?? [...document.querySelectorAll(".ph *")].find(x => /kayit/i.test(x.className) && !x.hidden); const r = e?.getBoundingClientRect(), q = document.querySelector(".phCetvel").getBoundingClientRect(); return r && { sn: (r.x - q.x) / q.width, sinif: e.className }; })()'), uz = await u.js('Number(document.querySelector(".phCetvel").getAttribute("aria-valuemax"))');
  denet('haritada kırmızı alan imlecin yerinden başlar', !!kirmizi && kirmizi.sn * Math.max(uz * 1.1, 10) > 8.7, JSON.stringify([kirmizi, uz])); await u.tikla('.kayitD'); p = await u.projede(q => q.alimlar.length === 3, 'üçüncü'); await u.kadar('!document.querySelector(".kayitYazi")');
  denet('kayıt bitince denetimler açılır', (await acikMi('[aria-label="Ayşe ses düzeyi"]'))[0] === true); denet('konsol temiz', !u.konsol.length, u.konsol.join('\n'));
}

async function kayitBolumu() {
  await kurulu(); await u.kadar('document.querySelector("video")?.readyState >= 2');
  await replikte(1); await u.tikla('.kayitD'); await u.kadar('__o.some(o => o.t === "kayit" && o.durum === "geriSayim" && o.kalanSn === 2)'); await bekle(300);
  const v = await u.js('(() => { const e = document.querySelector("video"); return [e.paused, e.currentTime]; })()'); denet('geri sayım videodan önceyse görüntü ilk karede bekler', v[0] && v[1] < 0.05, v.join());
  denet('kayıt sürerken Tekrarlar “Kayıt’a bas” demez', /Kaydedince tekrarı burada görünür/.test(await yazi('.alimP')), await yazi('.alimP .not')); await resim('11-geri-sayim');
  await u.kadar('__o.some(o => o.t === "saat" && o.caliyor && o.konum > 48000 * 1.6)', 15000); const fark = await u.js('new Promise(c => { const e = document.querySelector("video"); e.requestVideoFrameCallback((_, m) => { const s = __o.filter(o => o.t === "saat").at(-1), t = performance.timeOrigin + m.expectedDisplayTime; c(s.konum / 48000 + (t - s.anMs) / 1000 - m.mediaTime); }); })');
  denet('sonra sesle birlikte akar', Math.abs(fark) < 0.08, `${(fark * 1000).toFixed(0)} ms`); await u.tikla('.kayitD'); let p = await u.projede(q => q.alimlar.length === 1, 'ilk'); await u.kadar('!document.querySelector(".kayitYazi")');
  await replikte(2); await bekle(100); const dugme = await yazi('.hedef button'), hedef = await yazi('.hedef b'); denet('kişinin izi yokken imleçten kaydın gerçek izi düğmede yazar', /^Hedef: Ali$/.test(hedef) && /^İmleçten kaydet:Ayşe$/.test(dugme), `${hedef} | ${dugme}`); await resim('12-izsiz');
  let s = await u.kaydet(900); await replikte(1); s = await u.kaydet(700); await replikte(2); await u.tikla('#sayac'); await u.yaz('10'); await u.tus('Enter'); await resim('12-imlecten');
  const yazan = await yazi('.hedef b'); s = await u.kaydet(700, { basla: () => u.tikla(/^İmleçten kaydet/) }); denet('imleçten kayıt ekranda yazan ize gider', yazan === `Hedef: ${izAdi(s.p, s.alim)}` && izAdi(s.p, s.alim) === 'Ali', `${yazan} | ${izAdi(s.p, s.alim)}`);
  await u.dosyaEkle('srt', srtUret(k, [[1, 2.4, 'Ayşe: Geldin demek.'], [4, 5.4, 'Ali: Yol uzundu.'], [5, 8.4, 'Ayşe: Otur biraz.']], 'binen')).catch(() => {}); p = await u.projede(q => q.replikler.some(r => r.giris === 5 * 48000), 'binen altyazı'); await u.tikla(`.replik[data-no="${p.replikler.find(r => r.giris === 5 * 48000).no}"]`); await bekle(150);
  denet('üst üste binen iki replikte ikisi de altyazıda', await yazi('.altyazi') === 'Yol uzundu.\nOtur biraz.', JSON.stringify(await yazi('.altyazi'))); await resim('14-altyazi'); await kapat();
  await u.tikla(/^Videosuz başla$/); await u.projede(q => q.klipler.length === 0, 'boş proje'); await u.hazir(); await u.kaydet(700); await u.tikla(/^2Düzelt$/); await u.tikla(/metin yaz$/); await bekle(200);
  denet('“metin yaz” Kayıt yap’ta metin kutusunu açar', await u.js('document.activeElement?.tagName === "TEXTAREA"')); await u.yaz('Selam.'); await u.tus('ctrl+Enter'); await yazildi(1, 'Selam.', 'orada yazılan metin projeye girer'); denet('konsol temiz', !u.konsol.length, u.konsol.join('\n'));
}

async function aktarBolumu() {
  u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 }); await u.tikla(/^Videosuz başla$/); await u.projede(() => true, 'proje'); await u.hazir();
  await u.dosyaEkle('srt', srtUret(k, [[0, 1.4, 'Ayşe: Bir.'], [30, 31.4, 'Ali: İki.']], 'aktar')); await u.dosyaEkle('ses', gelen('arkadas')); await u.projede(p => p.klipler.length === 1, 'ses');
  const cift = async (sec, ara) => { const n = await u.nokta(sec), b = { button: 'left' }; for (const clickCount of [1, 2]) { await u.fare('mousePressed', n.x, n.y, { ...b, buttons: 1, clickCount }); await bekle(20); await u.fare('mouseReleased', n.x, n.y, { ...b, clickCount }); await bekle(clickCount === 1 ? ara : 0); } };
  await u.tikla(/^4Dışa aktar$/); await bekle(250); const l = await u.js('[...document.querySelectorAll("dialog .denetim li")].map(e => e.textContent)'); await resim('19-denetim');
  denet('yerinde ses olan replik “sessiz kalır” diye sayılmaz', l.includes('1 replik kaydedilmedi. O yerler sessiz kalır.') && l.some(x => /^1 replik Resona’da kaydedilmedi ama yerinde başka ses var/.test(x)), l.join(' | ')); await u.tikla('dialog [aria-label="Kapat"]');
  await u.dosyaEkle('ses', gelen('uzun', 900)); await u.projede(p => p.klipler.length === 2, 'uzun'); await u.tikla(/^4Dışa aktar$/); await u.tikla('dialog .yan [value="izler"]'); await bekle(200);
  for (const ara of [120, 200]) { await u.js('__o = __o.filter(o => o.t !== "aktar"); true'); await cift(/^Ayır$/, ara); const o = await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 60000); denet(`Ayır’a çift tıklayınca iptal olmaz (${ara} ms)`, !!o.klasorAdi, JSON.stringify(o).slice(0, 120)); await bekle(150); }
  await u.js('__o = __o.filter(o => o.t !== "aktar"); true'); await u.tikla(/^Ayır$/); await bekle(650); await u.tikla(/^Vazgeç$/, 1000).catch(() => {}); const o = await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 60000); await bekle(200); await resim('0-vazgecildi');
  denet('bilerek vazgeçince söylenir', o.vazgecildi === true && /Vazgeçildi, dosya oluşmadı/.test(await yazi('.sonuc')), `${JSON.stringify(o).slice(0, 80)} ${await yazi('.sonuc')}`); denet('konsol temiz', !u.konsol.length, u.konsol.join('\n'));
}

const BOLUM = { yazi: yaziBolumu, acilis: acilisBolumu, uyari: uyariBolumu, duzelt: duzeltBolumu, kayit: kayitBolumu, aktar: aktarBolumu };
for (const ad of (process.env.BOLUM ?? Object.keys(BOLUM).join()).split(',')) {
  k = klasorAc(`tur1-${ad}`); film = filmUret(k, { sure: 12, bipler: [1.5] }); srt = srtUret(k, [[1, 2.4, 'Ayşe: Geldin demek.'], [4, 5.4, 'Ali: Yol uzundu.'], [7, 8.4, 'Ayşe: Otur biraz.']]);
  console.log(ad);
  try { await BOLUM[ad](); } catch (e) { denet('akış', false, `${e.stack}\n${u?.cikti.slice(-1500)}\n${u?.konsol.join('\n')}`); if (u && !u.oldu) await u.resim(path.join(k, 'hata.png')).catch(() => {}); console.log(k); } finally { await u?.kapat(); }
}
bitir();
