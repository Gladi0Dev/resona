import fs from 'node:fs';
import path from 'node:path';
import { HAZIR_DERTLER } from '../../src/cekirdek/guzelPlan.ts';
import { ornekKodla, wavBasligiYaz } from '../../src/cekirdek/wav.ts';
import { bekle, bitir, denet, klasorAc, wavOku } from './ana-ortak.mjs';
import { Kullanici, sha } from './kullanici.mjs';

const k = klasorAc('uctan-guzel'), KARE = 144000, y = a => path.join(k, a), ornek = Float32Array.from({ length: KARE }, (_, i) => 0.3 * Math.sin(i * 0.04)), b = new Uint8Array(KARE * 4);
ornekKodla(ornek, 'f32', b); fs.writeFileSync(y('ses.wav'), Buffer.concat([wavBasligiYaz({ oran: 48000, kanal: 1, kare: KARE, depo: 'f32' }), b]));
const ayni = (a, c) => Buffer.compare(Buffer.from(a.v.buffer), Buffer.from(c.v.buffer)) === 0, iz = p => p.izler.find(z => p.klipler.some(q => q.iz === z.id)), komp = p => iz(p).efektler.find(e => e.tur === 'kompresor');
let u = await Kullanici.ac(k, { en: 1366, boy: 768 });
try {
  await u.cagir('yeniProje', 'Güzel'); await u.dosyaEkle('ses', y('ses.wav')); await u.hazir();
  await u.wavAl(32, y('once.wav'));
  await u.tikla(/^3Sesi güzelleştir$/); await u.kadar('!!document.querySelector(".guzelE")'); await bekle(200);
  denet('yalnız hazır dertler görünür', await u.js('document.querySelectorAll(".kart").length') === HAZIR_DERTLER.length, `${HAZIR_DERTLER.length} dert`);
  denet('öneri düğmesi yalnız ucu varsa görünür', await u.js('typeof resona.sesimiDinle === "function"') === await u.js('[...document.querySelectorAll("button")].some(b => /Sesimi dinle/.test(b.textContent))') || !HAZIR_DERTLER.length);
  if (!await u.js('!!document.querySelector(".ayrI")')) await u.tikla('.ayrA');
  denet('ayrıntı gerçek efekt listesinden dolar', await u.js('document.querySelectorAll(".ayrB").length') === 4 && await u.js('[...document.querySelectorAll(".ayrB[aria-label=Kompresör] .prm > span:first-child")].map(e => e.textContent).join()') === 'Eşik,Oran,Çıkış kazancı');
  await u.tikla('.ayrB[aria-label="Kompresör"] .anahtar');
  await u.projede(p => komp(p)?.acik, 'kompresör açılması');
  const s = await u.kutu('.ayrB[aria-label="Kompresör"] input'); await u.surukle(s.x + s.en * 0.8, s.oy, s.x + s.en * 0.5, s.oy);
  const p = await u.projede(q => komp(q).param.esik < -20, 'eşik ayarı');
  denet('ayar projeye yazıldı', komp(p).param.esik > -40 && komp(p).param.makyaj === 0, String(komp(p).param.esik));
  await u.tikla(/^4Dışa aktar$/); await u.tikla('.pencere .anahtar');
  await u.projede(q => q.master.efektler[0]?.acik, 'sınırlayıcı');
  await u.tikla('.pencere .anahtar'); await u.projede(q => q.master.efektler[0]?.acik === false, 'sınırlayıcı kapanması');
  await u.tikla('.pencere [aria-label="Kapat"]');
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));
  if (process.env.RESONA_RESIM) await u.resim(path.join(process.env.RESONA_RESIM, 'gercek.png'));
  await u.kapat();

  u = await Kullanici.ac(k, { en: 1100, boy: 700 });
  await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();
  await u.projede(q => komp(q)?.acik && komp(q).param.esik < -20, 'ayarın diskten gelmesi');
  denet('kapatıp açınca ayar duruyor', true);
  await u.tikla(/^3Sesi güzelleştir$/); await u.kadar('!!document.querySelector(".guzelE")');
  await u.tikla(/^Ham hâline dön$/);
  await u.projede(q => komp(q).acik === false, 'ham hâline dönme');
  await u.wavAl(32, y('sonra.wav'));
  denet('efektler kapanınca WAV ilk hâliyle bit eşit', ayni(wavOku(y('once.wav')), wavOku(y('sonra.wav'))));
  const ham = fs.readdirSync(u.klasoru(), { recursive: true }).map(String).filter(x => /\.wav$/i.test(x)).map(x => path.join(u.klasoru(), x)).find(x => sha(x) === sha(y('ses.wav')) || ayni(wavOku(x), wavOku(y('ses.wav'))));
  denet('ham ses dosyası yerinde ve aynı', !!ham);
  denet('konsol temiz (ikinci açılış)', !u.konsol.length, u.konsol.join(' | '));
} catch (h) { denet('beklenmeyen hata', false, h.stack); } finally { await u.kapat(); }
bitir();
