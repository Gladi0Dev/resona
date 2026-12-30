import fs from 'node:fs';
import path from 'node:path';
import { konusma } from '../isci/konusma.ts';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { filmUret, Kullanici, srtUret } from './kullanici.mjs';

const k = klasorAc('uctan-gorunum'), mik = path.join(k, 'mik.f32'), ses = konusma(20, { gurultu: 0.002, duzey: 0.16 });
fs.writeFileSync(mik, Buffer.from(ses.buffer, ses.byteOffset, ses.byteLength));
const film = filmUret(k, { sure: 120, boy: '320x180' }), srt = srtUret(k, [[2, 4, 'Ayşe: Geldin demek.'], [60, 62, 'Ayşe: Otur, çay koyayım.'], [62.2, 64, 'Ayşe: Sonra gidersin.']]);
const u = await Kullanici.ac(k, { en: 1600, boy: 900, ortam: { SAHTE_SES: mik } });
const gorunen = () => u.js('document.querySelector(".haritaY, [aria-label=\'Bütün proje\']")?.textContent.match(/Hepsi görünüyor|Yukarıda .*? görünüyor/)?.[0] ?? null');
const git = async (ad, sec) => { await u.tikla(ad); await u.kadar(`!!document.querySelector("${sec}")`); await bekle(300); };
const duzelt = () => git(/^2Düzelt$/, '.cizAlan'), guzel = () => git(/^3Sesi güzelleştir$/, '.guzelE'), kayitE = () => git(/^1Kayıt yap$/, '.replik');
const ileti = () => u.js('[...document.querySelectorAll(".bilgiY")].map(e => e.textContent).join("|")');
try {
  await u.cagir('yeniProje', 'Görünüm'); await u.dosyaEkle('video', film.mp4); await u.dosyaEkle('srt', srt); await u.projede(p => p.replikler.length === 3 && p.klipler.length === 1, 'video ve replikler', 60000); await u.hazir();
  await u.tikla('.replik[data-no="2"]'); await u.kaydet(2900); await u.tikla('.replik[data-no="3"]'); const p = (await u.kaydet(1500)).p, [a, b] = p.klipler.slice(-2);
  await duzelt(); denet('kuyruğu sonraki repliğin altına giren kayıt, eski kayıt sayılmaz', a.bas + a.uzunluk > b.bas && await u.js('!document.querySelector(".kose")'), `${((a.bas + a.uzunluk - b.bas) / 48000).toFixed(2)} sn üst üste`); const yakin = await gorunen();
  denet('kayıttan gelince son klibe yaklaşır', /^Yukarıda/.test(yakin ?? ''), String(yakin));
  await guzel(); await duzelt(); denet('güzelleştirip dönünce aynı yakınlık', await gorunen() === yakin, String(await gorunen()));
  await u.tikla('[aria-label="Hepsini göster"]'); await bekle(200);
  denet('hepsi görünüyor', await gorunen() === 'Hepsi görünüyor', String(await gorunen()));
  await guzel(); await duzelt(); denet('güzelleştirip dönünce hepsi görünür kalır', await gorunen() === 'Hepsi görünüyor', String(await gorunen()));
  for (let i = 0; i < 2; i++) await u.tikla('.cizelgeP [aria-label="Yakınlaştır"]'); await bekle(200); const elle = await gorunen();
  await guzel(); await duzelt(); denet('elle seçilen yakınlık da dönünce aynı', /^Yukarıda/.test(elle) && await gorunen() === elle, `${elle}, sonra ${await gorunen()}`);
  await kayitE(); await guzel(); await duzelt(); denet('kayıttan güzelleştirmeye uğrayıp gelince de klibe yaklaşır', /^Yukarıda/.test(await gorunen() ?? ''), String(await gorunen()));

  await guzel(); await u.tikla(/^Kırmızıya Vurmuş/); await u.tikla(/^Uygula$/); await u.kadar('/Notlar/.test([...document.querySelectorAll(".bilgiY")].map(e => e.textContent).join())', 60000);
  denet('güzelleştirme ekranında: notlar yukarıda', /Notlar yukarıda\./.test(await ileti()), await ileti());
  await duzelt(); denet('başka ekranda: notların yeri yazar', /Notlar “Sesi güzelleştir”de\./.test(await ileti()) && !/yukarıda/.test(await ileti()), await ileti());
  await guzel(); denet('geri dönünce: notlar yukarıda', /Notlar yukarıda\./.test(await ileti()), await ileti());
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-1500)}\n${u.konsol.join('\n')}`); if (!u.oldu) await u.resim(path.join(k, 'hata.png')).catch(() => {}); console.log(k); } finally { await u.kapat(); }
bitir();
