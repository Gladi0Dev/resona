import path from 'node:path';
import { bekle, bitir, denet, klasorAc, wavOku, YEREL } from './ana-ortak.mjs';
import { ff, Kullanici, O, srtUret } from './kullanici.mjs';

const resimde = process.env.RESIM;
let k, u;
const yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), hepsi = () => u.js('[...document.querySelectorAll(".uyariS, .bilgiY")].map(e => e.innerText.replace(/\\s+/g, " ")).join(" | ")');
const resim = async ad => { if (resimde) { await bekle(150); await u.resim(path.join(resimde, `${ad}.png`)); } };
const replikte = no => u.tikla(`.replik[data-no="${no}"]`), tepe = async ad => { const y = path.join(k, `${ad}.wav`); await u.wavAl(32, y); return wavOku(y).v.reduce((n, x) => Math.max(n, Math.abs(x)), 0); };
const calan = p => p.klipler.map(x => `${p.izler.find(z => z.id === x.iz).ad}: ${p.alimlar.findIndex(a => a.belge === x.kaynak.belge) + 1}`).sort().join(' | ');
const kurulu = async (satirlar, ad = 'ilk') => { u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 }); await u.tikla(/^Videosuz başla$/); await u.projede(() => true, 'proje'); await u.hazir(); if (satirlar) { await u.dosyaEkle('srt', srtUret(k, satirlar, ad)); await u.projede(p => p.replikler.length === satirlar.length, 'srt'); await bekle(200); } };
const srtDegis = async (satirlar, ad) => { await u.dosyaEkle('srt', srtUret(k, satirlar, ad)); await u.projede(p => p.replikler.find(r => r.no === 1).giris === Math.round(satirlar[0][0] * O), ad); await bekle(200); };

async function tekrarBolumu() {
  await kurulu([[1, 2.4, 'Ayşe: Geldin demek.'], [5, 6.4, 'Ayşe: Yol uzundu.'], [6.3, 7.6, 'Ayşe: Otur biraz.']]);
  await replikte(1); await u.kaydet(900); const tek = await tepe('tek'); await replikte(1); await u.kaydet(900); await bekle(150); await resim('1-ikinci');
  await u.tikla(/^Geri al$/); await u.projede(p => p.klipler.length === 1 && calan(p) === 'Ayşe: 1', 'geri al'); await bekle(150); denet('kayıt geri alınınca sorusu da kalkar', !/İkisini de tut/.test(await hepsi()), await hepsi()); await resim('2-geri');
  await u.tikla(/^Yinele$/); await u.projede(p => calan(p) === 'Ayşe: 2', 'yinele'); await bekle(150); denet('yineleyince soru geri gelir', /2\. tekrar kaydedildi.*İkisini de tut/.test(await hepsi()), await hepsi());
  await u.tikla(/^İkisini de tut$/); let p = await u.projede(q => q.klipler.length === 2, 'ikisi'); denet('ikisi ayrı izlerde', calan(p) === 'Ayşe 2: 1 | Ayşe: 2', calan(p)); await resim('3-ikisi');
  await u.tikla('[title="Tekrar 1: çizelgede bunu kullan"]'); p = await u.projede(q => q.klipler.length !== 2, 'kullan', 3000).catch(() => u.p()); denet('ayrı izdeki tekrar “Kullan”la bir kez çalar', calan(p) === 'Ayşe: 1', calan(p)); await bekle(150); await resim('4-kullan');
  const sonra = await tepe('sonra'); denet('dışa aktarılan ses iki kat çıkmaz', Math.abs(sonra / tek - 1) < 0.02, `${tek.toFixed(5)} -> ${sonra.toFixed(5)}`);
  await replikte(2); await u.kaydet(1300); await replikte(3); await u.kaydet(900); await bekle(150); denet('binen replikte ilk kayıt “eski kayıt” sanılmaz', /Kaydedildi\. 2\. replikle üst üste biniyor\./.test(await hepsi()) && !/Eskisine dön|eski kayıt/.test(await hepsi()), await hepsi()); await resim('5-binen');
  await u.tikla(/^Ayrı ize koy$/); p = await u.projede(q => new Set(q.klipler.map(x => x.iz)).size === 2, 'ayrı iz'); denet('ayrı ize konunca iki kayıt da durur', p.klipler.length === 3 && p.replikler.every(r => r.durum !== 'bos'), calan(p)); denet('konsol temiz', !u.konsol.length, u.konsol.join('\n'));
}

async function srtBolumu() {
  const l = [[1, 2.4, 'Ayşe: Geldin demek.'], [4, 5.4, 'Ali: Yol uzundu.'], [7, 8.4, 'Ayşe: Otur, çay koyayım.']], kay = (sn, ...yeni) => l.map(([a, b, m], i) => [a + sn, b + sn, yeni[i] ?? m]);
  await kurulu(l); await replikte(1); await u.kaydet(900); const duzelt = async (no, metin, kisi) => { await replikte(no); await u.tikla('[aria-label="Metni ve kişiyi düzenle"]'); await u.kadar('document.activeElement?.tagName === "TEXTAREA"'); await u.js('document.activeElement.select()'); await u.yaz(metin); if (kisi) { await u.js('document.querySelector(".metinD input").select() || document.querySelector(".metinD input").focus() || 1'); await u.yaz(kisi); } await u.tus('ctrl+Enter'); await u.projede(p => p.replikler.find(r => r.no === no).metin === metin, metin); };
  await duzelt(1, 'Demek sonunda geldin!'); await duzelt(2, 'Yol çok uzundu.', 'Cem'); const hal = p => p.replikler.map(r => `${p.karakterler.find(x => x.id === r.karakter).ad}: ${r.metin}`).join(' | '), beklenen = 'Ayşe: Demek sonunda geldin! | Cem: Yol çok uzundu. | Ayşe: Otur, çay koyayım.';
  denet('elle düzeltildi', hal(await u.p()) === beklenen, hal(await u.p()));
  await srtDegis(kay(0.4), 'kaydi'); let p = await u.p(); denet('yalnız zamanı kayan SRT elle düzeltilen metni ve kişiyi bozmaz', hal(p) === beklenen, hal(p)); denet('kayan kayıt için taşıma önerilir', /Kayıtları da taşı/.test(await hepsi()), await hepsi()); await resim('6-kaydi');
  await u.tikla(/^Geri al$/); await u.projede(q => q.replikler[0].giris === O, 'geri al'); await bekle(200); denet('geri alınca öneri kalkar', !/Kayıtları da taşı/.test(await hepsi()), await hepsi());
  await u.tikla(/^Yinele$/); await u.projede(q => q.replikler[0].giris !== O, 'yinele'); await bekle(200); denet('yineleyince öneri döner', /eski yerinde kaldı\. Kayıtları da taşı/.test(await hepsi()), await hepsi()); await resim('7-yinele');
  const once = (await u.p()).klipler[0].bas; await u.tikla(/^Kayıtları da taşı$/); await u.projede(q => q.klipler[0].bas === once + 0.4 * O, 'taşıma'); await bekle(150); denet('taşıyınca öneri kalkar', !/Kayıtları da taşı/.test(await hepsi()));
  await u.tikla(/^Geri al$/); await u.projede(q => q.klipler[0].bas === once, 'taşımayı geri al'); await bekle(200); denet('taşıma geri alınınca öneri döner', /Kayıtları da taşı/.test(await hepsi()), await hepsi());
  await srtDegis(kay(0.8, 'Ayşe: Geldin mi?', 'Veli: Yol uzundu.'), 'degisti'); p = await u.p(); denet('SRT’de değişen satır yeni hâlini alır, kaç düzeltmenin gittiği yazar', hal(p) === 'Ayşe: Geldin mi? | Veli: Yol çok uzundu. | Ayşe: Otur, çay koyayım.' && /Elle düzelttiğin 2 satırın yerine altyazıdaki yazıldı\./.test(await hepsi()), `${hal(p)} ${await hepsi()}`); await resim('8-ezilen');
  denet('konsol temiz', !u.konsol.length, u.konsol.join('\n'));
}

async function duzeltBolumu() {
  const uret = (ad, sn, kaynak = `sine=frequency=440:sample_rate=${O}`) => { const y = path.join(k, `${ad}.wav`); ff('-f', 'lavfi', '-i', `${kaynak}:d=${sn}`, '-c:a', 'pcm_f32le', y); return y; };
  await kurulu([[1, 2, 'Ayşe: Bir.'], [3, 4, 'Murat: İki.'], [5, 6, 'Zeynep: Üç.'], [7, 8, 'Can: Dört.']]); await replikte(1); await u.kaydet(500); await replikte(4); await u.kaydet(500);
  await u.dosyaEkle('ses', uret('02 Ayşe', 3)); let p = await u.projede(q => q.klipler.length === 3, 'ses'); const yeni = p.izler.at(-1); denet('bırakılan sesin izi kimsenin rengini almaz', !p.karakterler.some(x => x.renk === yeni.renk) && p.izler.filter(z => z.renk === yeni.renk).length === 1, `${yeni.ad} ${yeni.renk}`);
  await u.tikla(/^2Düzelt$/); await bekle(200); let c = await u.cizelge(); await resim('9-renk'); const surgu = '[aria-label="Klibin ses düzeyi"]', kaz = async () => (await u.p()).klipler.map(x => x.kazanc), orta = x => [c.x(x.bas + x.uzunluk / 2), c.y(x)];
  const cek = async px => { const r = await u.kutu(surgu), o = await u.js(`(() => { const e = document.querySelector('${surgu}'); return (e.value - e.min) / (e.max - e.min); })()`), x = r.x + 8 + (r.en - 16) * o, once = JSON.stringify(await kaz()); await u.surukle(x, r.oy, x + px, r.oy, 10); await u.projede(q => JSON.stringify(q.klipler.map(y => y.kazanc)) !== once, 'düzey'); };
  await u.tiklaYer(...orta(p.klipler[0])); await bekle(100); await cek(-30); const [a] = await kaz(); await u.tiklaYer(...orta(p.klipler[2]), 2); await bekle(150); await cek(-600); denet('ikisi birlikte kapanır', (await kaz()).filter(x => x === '-inf').length === 2, (await kaz()).join()); await resim('10-kapali');
  await cek(120); const l = await kaz(); denet('yeniden açınca aradaki fark durur', Math.abs(l[2] - l[0] + a) < 0.11 && l[1] === 0, `önce ${a} / 0, sonra ${l[0]} / ${l[2]}`); await resim('11-acik');
  await u.tikla(/^Dosya$/); await u.tikla(/^Projeyi kapat$/); await u.kadar('!!document.querySelector(".pr")'); await bekle(200);

  await u.tikla(/^Videosuz başla$/); await u.projede(q => !q.klipler.length, 'yeni'); await u.hazir(); await u.dosyaEkle('ses', uret('Uzun', 600, `aevalsrc='0.2*sin(2*PI*180*t)*gt(sin(2*PI*0.4*t),0)+0.004*(random(0)-0.5)':s=${O}`)); await u.projede(q => q.klipler.length === 1, 'uzun'); await bekle(300);
  await u.tikla(/^3Sesi güzelleştir$/); await u.tikla(/^Roket/); await bekle(150); await u.js('__o = __o.filter(o => o.t !== "guzel"); true'); await u.tikla(/^Uygula$/); await u.kadar('__o.some(o => o.t === "guzel")'); await u.tikla(/^2Düzelt$/);
  c = await u.cizelge(); p = await u.p(); { const [x, y] = orta(p.klipler[0]); await u.surukle(x, y, x + 4, y + 100); } p = await u.projede(q => q.izler.length === 3, 'yeni iz'); c = await u.cizelge(); await u.tus('r'); await u.tiklaYer(...orta(p.klipler[0])); await u.projede(q => q.klipler.length === 2, 'kesme'); await u.tus('v');
  const surdu = !(await u.js('__o.some(o => o.t === "guzel" && o.bitti)')); await u.kadar('__o.some(o => o.t === "guzel" && o.bitti)', 90000); await bekle(300); p = await u.p();
  denet('iş sürerken taşınıp kesilen klibin iki parçası da işlenir', surdu && p.klipler.every(x => x.ekler?.['resona.guzellestir']?.belge) && !/ham kaldı/.test(await hepsi()), `${surdu ? '' : 'iş önce bitti '}${await hepsi()}`); await resim('12-guzel'); denet('konsol temiz', !u.konsol.length, u.konsol.join('\n'));
}

const BOLUM = { tekrar: tekrarBolumu, srt: srtBolumu, duzelt: duzeltBolumu };
for (const ad of (process.env.BOLUM ?? Object.keys(BOLUM).join()).split(',')) {
  k = klasorAc(`tur2-${ad}`); console.log(ad);
  try { await BOLUM[ad](); } catch (e) { denet('akış', false, `${e.stack}\n${u?.cikti.slice(-1500)}\n${u?.konsol.join('\n')}`); if (u && !u.oldu) await u.resim(path.join(k, 'hata.png')).catch(() => {}); console.log(k); } finally { await u?.kapat(); }
}
bitir();
