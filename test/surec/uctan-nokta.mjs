import fs from 'node:fs';
import path from 'node:path';
import { Depo } from '../../src/cekirdek/depo.ts';
import { izDegistir, izEkle } from '../../src/cekirdek/islemler.ts';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { Kullanici } from './kullanici.mjs';

const k = klasorAc('nokta'), proje = path.join(k, 'projeler', 'Eski Proje'), Asil = Date, GUN = 86_400_000;
fs.mkdirSync(path.dirname(proje), { recursive: true });
{
  let simdi = 0;
  globalThis.Date = class extends Asil { constructor(...a) { super(...(a.length ? a : [simdi])); } static now() { return simdi; } };
  const gun = (g, s, d) => { const t = new Asil(Asil.now() - g * GUN); t.setHours(s, d, 0, 0); return t.getTime(); };
  let d = null; const yap = (t, ad) => { simdi = t; d.uygula(izDegistir(d.proje, d.proje.izler[0].id, { ad }, 'Ad')); };
  simdi = gun(3, 20, 0); d = Depo.olustur(proje, 'Eski Proje', 48000); d.uygula(izEkle(d.proje, 'ilk')); yap(gun(3, 20, 12), 'üç gün önce'); d.kapat();
  simdi = gun(1, 21, 0); d = Depo.ac(proje); yap(gun(1, 21, 5), 'dün'); d.nokta('Elle kaydedildi'); yap(gun(1, 21, 20), 'dün sonra'); yap(gun(1, 21, 25), 'dün akşam'); d.kapat();
  globalThis.Date = Asil;
}
const u = await Kullanici.ac(k, { en: 1366, boy: 768 }), yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), izAdi = async () => (await u.p()).izler[0].ad;
const listeAc = async () => { await u.tikla(/^Dosya$/); await u.tikla(/^Dönüş noktasına dön/); await u.kadar('!!document.querySelector(".noktaGun")'); await bekle(100); };
try {
  await u.tikla('.pr'); await u.projede(() => true, 'açılış'); denet('proje son hâliyle açılır', await izAdi() === 'dün akşam');
  await u.cagir('uygula', izDegistir(await u.p(), (await u.p()).izler[0].id, { ad: 'bugün' }, 'Ad')); await u.js('document.activeElement?.blur()'); await u.tus('ctrl+s'); await bekle(200);
  await listeAc(); if (process.env.RESIM) await u.resim(path.join(process.env.RESIM, 'noktalar.png'));
  const gunler = await u.js('[...document.querySelectorAll(".noktaGun")].map(g => [g.querySelector("h3").textContent, [...g.querySelectorAll("li")].map(l => l.querySelector(".saat").textContent + " " + l.querySelector("span.kirp").textContent + (l.className ? " *" : ""))])');
  denet('liste günlere bölünür, yenisi üstte', gunler.length === 3 && gunler[0][0] === 'Bugün' && gunler[1][0] === 'Dün' && gunler[1][1].length >= 3 && gunler[1][1].some(x => x === '21.05 Elle kaydedildi *') && gunler[1][1][0] === '21.25 Projeyi kapatırken', JSON.stringify(gunler));
  denet('liste pencereden taşmaz', await u.js('(() => { const r = document.querySelector("dialog[open]").getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; })()'));
  await u.tikla(/Dün 21\.25, .*bu hâline dön/); await bekle(300); denet('tek tıkla dünkü hâline döner', await izAdi() === 'dün akşam' && !(await u.js('!!document.querySelector("dialog[open]")')), await izAdi());
  denet('ne olduğu ve nasıl vazgeçileceği söylenir', /Dün 21\.25.*Geri al/.test(await u.js('document.body.innerText.replace(/\\n/g, " ")')));
  await u.tus('ctrl+z'); await bekle(200); denet('Geri al şimdiki hâle döndürür', await izAdi() === 'bugün', await izAdi());
  denet('konsolda hata yok', u.konsol.length === 0, u.konsol.join(' | '));
} catch (e) { denet('beklenmeyen hata', false, String(e.stack)); } finally { await u.kapat(); }
{ const d = Depo.ac(proje), l = d.noktalar(); denet('kapatırken de nokta kalır', l.at(-1).ad === 'Projeyi kapatırken' && l.at(-1).oto === true, l.map(n => n.ad).join(', ')); d.kapat(); }
if (!process.exitCode) fs.rmSync(k, { recursive: true, force: true });
bitir();
