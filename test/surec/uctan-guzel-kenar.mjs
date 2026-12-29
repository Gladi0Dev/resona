import fs from 'node:fs';
import path from 'node:path';
import { klipGuzeli } from '../../src/cekirdek/guzellestir.ts';
import { islemKur, izDegistir } from '../../src/cekirdek/islemler.ts';
import { ornekKodla, wavBasligiYaz } from '../../src/cekirdek/wav.ts';
import { YukseklikOlcer } from '../../src/isci/yukseklik.ts';
import { konusma } from '../isci/konusma.ts';
import { bekle, bitir, denet, klasorAc, wavOku } from './ana-ortak.mjs';
import { Kullanici, O } from './kullanici.mjs';

const RESIM = process.env.RESIM ?? null, k = klasorAc('uctan-guzel-kenar'), y = a => path.join(k, a), dokum = no => y(`dokum${no}.bin`);
const wavYaz = (ad, x, kanal) => { const b = new Uint8Array(x.length * 4); ornekKodla(x, 'f32', b); fs.writeFileSync(y(`${ad}.wav`), Buffer.concat([wavBasligiYaz({ oran: O, kanal, kare: x.length / kanal, depo: 'f32' }), b])); return y(`${ad}.wav`); };
const s = konusma(12, { gurultu: 0.004, duzey: 0.05 }), egim = s.map((v, i) => v * (i < 6 * O ? 0.25 : 1)), cift = new Float32Array(s.length * 2); s.forEach((v, i) => { cift[2 * i] = cift[2 * i + 1] = v * 0.4; });
fs.writeFileSync(y('mikrofon.f32'), Buffer.from(s.buffer));
const ac = no => Kullanici.ac(k, { en: 1366, boy: 768, ortam: { SAHTE_SES: y('mikrofon.f32'), SAHTE_DOKUM: dokum(no) } });
const lufs = l => { const o = new YukseklikOlcer(O, 2); o.ekle(l); return o.lufs; }, ayni = (a, b) => Buffer.compare(Buffer.from(a.v.buffer), Buffer.from(b.v.buffer)) === 0;
let u = await ac(1);
const yazi = sec => u.js(`[...document.querySelectorAll(${JSON.stringify(sec)})].map(e => e.textContent).join(' | ')`), resim = ad => RESIM ? u.resim(path.join(RESIM, `${ad}.png`)) : null, uygula = async (ad = /^Uygula$/) => { await u.tikla(ad); await bekle(80); await u.kadar('!document.querySelector(".islemS")', 30000); await bekle(150); };
const wav = async ad => { await u.wavAl(32, y(ad)); return wavOku(y(ad)); }, iz = (p, ad) => p.izler.find(z => z.ad === ad), klibi = (p, ad) => p.klipler.find(q => q.iz === iz(p, ad).id);
const yalniz = async ad => { const p = await u.p(), z = iz(p, ad); await u.cagir('uygula', izDegistir(p, z.id, { solo: true }, 'Solo')); const w = await wav('solo.wav'); await u.cagir('uygula', izDegistir(await u.p(), z.id, { solo: false }, 'Solo')); return lufs([w.kanalAl(0), w.kanalAl(1)]); };
const dinle = async ad => { await u.tus('Home'); await bekle(200); const bas = fs.statSync(dokum(1)).size; await u.tikla(ad); await bekle(5600); await u.tus('Space'); await bekle(150); const b = fs.readFileSync(dokum(1)).subarray(bas - bas % 16), m = new Map(); for (let i = 0; i + 16 <= b.length; i += 16) { const p = b.readDoubleLE(i); if (p >= 0) m.set(p, [b.readFloatLE(i + 8), b.readFloatLE(i + 12)]); } return m; };
try {
  await u.cagir('yeniProje', 'Kenar'); await u.dosyaEkle('ses', wavYaz('tek', s, 1)); await u.dosyaEkle('ses', wavYaz('cift', cift, 2)); await u.dosyaEkle('ses', wavYaz('egim', egim, 1)); await u.hazir();
  await u.tikla(/^3Sesi güzelleştir$/); await u.kadar('!!document.querySelector(".guzelE")'); await u.tikla(/^tek/);
  await u.tikla(/^Düzeyi topla$/); await bekle(80); await uygula();
  denet('tek seste düzey toplanınca ötekiler hatırlatılır', /Öteki seslerde de Düzeyi topla/.test(await yazi('.ipucu')), await yazi('.ipucu')); await resim('1-duzey');
  await uygula(/^Hepsine uygula$/);
  const l = []; for (const ad of ['tek', 'cift', 'egim']) l.push(await yalniz(ad));
  denet('mono ve stereo ses mikste aynı düzeyde', l.every(v => Math.abs(v + 23) < 0.3), l.map(v => v.toFixed(2)).join(', '));

  await u.tikla(/^cift/); await u.tikla(/^Düzeyi topla$/); await u.tikla(/^Roket/); await bekle(80);
  const g = await u.kutu('.guc input'); await u.surukle(g.ox, g.oy, g.x - 20, g.oy); await bekle(100);
  denet('güç 0 doğru söylenir', /^Güç 0\. Uygula’ya basınca ham/.test(await yazi('.ipucu')), await yazi('.ipucu')); await resim('2-guc');

  await u.tikla(/^egim/); await u.tikla(/^Bir Fısıltı/); await u.tikla(/^Düzeyi topla$/); await bekle(80); await uygula();
  let p = await u.p(); const e = klibi(p, 'egim'), digerleri = p.klipler.filter(q => q.id !== e.id);
  await u.cagir('uygula', islemKur(p, 'Kes', [{ tablo: 'klipler', id: e.id, alan: 'uzunluk', deger: 4 * O }, ...digerleri.map(q => ({ tablo: 'klipler', id: q.id, alan: 'sustur', deger: true }))])); await bekle(100);
  const once = await dinle(/^Önce$/), sonra = await dinle(/^Sonra$/), ortak = [...once.keys()].filter(x => x < 4 * O && sonra.has(x)).sort((a, b) => a - b), olc = m => lufs([0, 1].map(c => Float32Array.from(ortak, x => m.get(x)[c]))), a = olc(once), b = olc(sonra), par = p.medya.find(m => m.id === p.belgeler.find(x => x.id === klipGuzeli(e).belge).kanallar[0][0].medya).uretim.param;
  denet('kesik klipte Önce ve Sonra eşit yükseklikte', ortak.length > 3.95 * O && Math.abs(a - b) <= 0.1, `${(ortak.length / O).toFixed(1)} sn, Önce ${a.toFixed(2)}, Sonra ${b.toFixed(2)}, dosya bütünü ${par.lufsHam.toFixed(1)} -> ${par.lufs.toFixed(1)}`);
  await u.tikla(/^4Dışa aktar$/); await bekle(150); denet('işlenmiş seslerde ham uyarısı çıkmaz', !/ham çıkar/.test(await yazi('.pencere')), await yazi('.pencere .denetim')); await u.tikla('.pencere [aria-label="Kapat"]');
  const tam = await wav('tam.wav'), yol = path.join(u.klasoru(), p.medya.find(m => m.id === p.belgeler.find(x => x.id === klipGuzeli(e).belge).kanallar[0][0].medya).konum.yol), ham = path.join(u.klasoru(), p.medya.find(m => m.ad === 'egim' && m.tur === 'iceAlinan').konum.yol), hamBayt = fs.readFileSync(ham);
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | ')); await u.kapat();

  const boz = f => { fs.chmodSync(yol, 0o666); const x = fs.readFileSync(yol); fs.writeFileSync(yol, f(x)); }, asil = fs.readFileSync(yol);
  boz(x => x.subarray(0, x.length >> 1));
  u = await ac(2); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();
  denet('yarım dosya açılışta söylenir', /kayıp ya da yarım/.test(await yazi('.uyariS')), await yazi('.uyariS'));
  await u.tikla(/^3Sesi güzelleştir$/); await u.kadar('!!document.querySelector(".guzelE")'); await u.tikla(/^egim/); await bekle(150);
  denet('yarım dosya: satır ve ipucu doğru, ham çalar', /kayıp, ham çalar/.test(await yazi('.sesS.secili small')) && /ham çalıyor/.test(await yazi('.ipucu')) && !ayni(await wav('yarim.wav'), tam), await yazi('.ipucu')); await resim('3-kayip');
  await uygula(); const yeni = await wav('yeni.wav');
  denet('Uygula yeniden üretir, ses eskisiyle aynı', ayni(yeni, tam) && /^Hazır/.test(await yazi('.ipucu')));
  p = await u.p(); denet('bozuk dosyanın üstüne yazılmaz, yenisi ayrı dosya', p.medya.filter(m => m.tur === 'islenmis' && m.boy === asil.length && m.uretim.kaynaklar[0] === p.medya.find(x => x.ad === 'egim' && x.tur === 'iceAlinan').id).length >= 2 && fs.statSync(yol).size < asil.length);
  boz(() => { const x = Buffer.from(asil); x.fill(0, asil.length >> 1); return x; }); const yeniYol = path.join(u.klasoru(), p.medya.find(m => m.id === p.belgeler.find(x => x.id === klipGuzeli(klibi(p, 'egim')).belge).kanallar[0][0].medya).konum.yol); fs.chmodSync(yeniYol, 0o666); fs.writeFileSync(yeniYol, fs.readFileSync(yol));
  await u.tikla(/^Ham hâline dön$/); await bekle(100); const n = p.medya.length; await uygula(); await u.projede(q => q.medya.length === n + 1, 'yeniden üretme');
  denet('boyu doğru, içi bozuk dosya yeniden kullanılmaz', ayni(await wav('ozet.wav'), tam)); denet('ham dosya değişmedi', hamBayt.equals(fs.readFileSync(ham)));

  await u.tikla(/^1Kayıt yap$/); await bekle(200); await u.kaydet(2500);
  await u.tikla(/^3Sesi güzelleştir$/); await bekle(200); const ad = (q => q.izler.find(z => z.id === q.klipler.find(x => x.kaynak.tur === 'belge' && q.alimlar.some(m => m.belge === x.kaynak.belge)).iz).ad)(await u.p());
  await u.tikla(new RegExp(`^${ad}`)); await u.tikla(/^Bir Fısıltı/); await bekle(80); await uygula();
  await u.tikla(/^1Kayıt yap$/); await bekle(200); await u.kaydet(2500, { basla: () => u.tikla(/Yeniden kaydet/) }); await bekle(200);
  denet('yeniden kaydedince ham olduğu söylenir', /Yenisi daha ham/.test(await yazi('.bilgiY, .uyariS')), await yazi('.bilgiY, .uyariS')); await resim('4-yeniden');
  await u.tikla(/^4Dışa aktar$/); await bekle(200); const d = await yazi('.pencere .denetim'); await resim('5-aktar');
  denet('dışa aktarırken söylenir', d.includes(`“${ad}” sesinde 1 kayıt güzelleştirilmedi`), d);
  await u.tikla('.pencere .denetim li:has(button) button'); await u.kadar('!document.querySelector(".pencere") && !!document.querySelector(".guzelE")'); await bekle(150);
  denet('düğmesi o sese götürür', (await yazi('.sesS.secili b')) === ad && /^Ham ses, ayar uygulanmadı/.test(await yazi('.sesS.secili small')) && /Uygula’ya bas/.test(await yazi('.ipucu')), `${await yazi('.sesS.secili')} / ${await yazi('.ipucu')}`); await resim('6-yeni');
  await uygula(); denet('Uygula yeni tekrarı da işler', /^Hazır/.test(await yazi('.ipucu')));
  await u.tikla(/^1Kayıt yap$/); await bekle(200); await u.kaydet(1500); await u.tikla(/^3Sesi güzelleştir$/); await bekle(200);
  denet('yeni kayıt eklenince ayar değişti denmez', /1 yeni kayıt daha ham/.test(await yazi('.sesS.secili small')) && /^Yeni kayıt/.test(await yazi('.ipucu')), `${await yazi('.sesS.secili')} / ${await yazi('.ipucu')}`);
  denet('konsol temiz (ikinci açılış)', !u.konsol.length, u.konsol.join(' | '));
} catch (h) { denet('beklenmeyen hata', false, h.stack); await resim('hata'); } finally { await u.kapat(); }
bitir();
