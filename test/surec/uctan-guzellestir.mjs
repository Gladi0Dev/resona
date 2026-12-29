import fs from 'node:fs';
import path from 'node:path';
import { konusma } from '../isci/konusma.ts';
import { bekle, bitir, denet, klasorAc, wavOku } from './ana-ortak.mjs';
import { ff, filmUret, Kullanici, O, sha } from './kullanici.mjs';

const EN = Number(process.env.EN ?? 1366), BOY = Number(process.env.BOY ?? 768), RESIM = process.env.RESIM ?? null, k = klasorAc('uctan-guzellestir'), y = a => path.join(k, a), f32 = p => { const b = fs.readFileSync(p); return new Float32Array(b.buffer, b.byteOffset, b.length >> 2); };
const ses = konusma(20, { gurultu: 0.004, duzey: 0.05 }); fs.writeFileSync(y('mikrofon.f32'), Buffer.from(ses.buffer));
const film = filmUret(k, { sure: 14, bipler: [1] });
const ac = no => Kullanici.ac(k, { en: EN, boy: BOY, ortam: { SAHTE_SES: y('mikrofon.f32'), SAHTE_DOKUM: y(`dokum${no}.bin`) } });
const ayni = (a, b) => Buffer.compare(Buffer.from(a.v.buffer), Buffer.from(b.v.buffer)) === 0, db = x => 20 * Math.log10(x), rms = (v, l) => { let t = 0; for (const i of l) t += v[i] ** 2; return Math.sqrt(t / l.length); };
let u = await ac(1);
const resim = ad => RESIM ? u.resim(path.join(RESIM, `${ad}-${EN}.png`)) : null, yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`);
const islenmis = () => { const d = path.join(u.klasoru(), 'medya', 'islenmis'); return fs.existsSync(d) ? fs.readdirSync(d) : []; }, guzelDur = () => u.kadar('!document.querySelector(".islemS")', 30000);
const taraf = async (ad, dosya, sn = 5) => {
  await u.tikla(ad === 'Önce' ? /^Önce$/ : /^Sonra$/); await bekle(700);
  const bas = fs.statSync(dosya).size; await bekle(sn * 1000);
  const b = fs.readFileSync(dosya).subarray(bas - bas % 16), m = new Map();
  for (let i = 0; i + 16 <= b.length; i += 16) { const p = b.readDoubleLE(i); if (p >= 0) m.set(p, b.readFloatLE(i + 8)); }
  return m;
};
const benzer = (m, v) => { let xy = 0, xx = 0, yy = 0; for (const [p, a] of m) { const b = v[p * 2] ?? 0; xy += a * b; xx += b * b; yy += a * a; } const g = xx ? xy / xx : 0; return { kalan: yy ? Math.sqrt(Math.max(0, yy - g * xy) / yy) : 1, g }; };
const klipteEnCok = (m, v, l) => Math.max(...l.flatMap(q => { const b = [...m].filter(([x]) => x >= q.bas && x < q.bas + q.uzunluk); return b.length > 4800 ? [benzer(new Map(b), v).kalan] : []; }));
try {
  await u.cagir('yeniProje', 'Güzelleştir'); await u.dosyaEkle('video', film.mp4); await u.hazir();
  await u.projede(p => p.videolar.length > 0, 'videonun gelmesi');
  const oz = (await u.p()).izler.map(z => z.id);
  await u.kaydet(5200); await u.kaydet(4300);
  let p = await u.p();
  const kayitlar = () => p.klipler.filter(q => p.alimlar.some(a => a.belge === q.kaynak.belge)), hamlar = p.medya.filter(m => m.tur === 'kayit').map(m => path.join(u.klasoru(), m.konum.yol)), ozet = hamlar.map(sha);
  denet('iki kayıt alındı, ham dosyalar salt okunur', kayitlar().length === 2 && hamlar.length === 2 && hamlar.every(h => (fs.statSync(h).mode & 0o200) === 0));
  await u.tikla('[title="Özgün sesi sustur"]'); await u.projede(q => q.izler.filter(z => oz.includes(z.id)).every(z => z.sustur), 'özgün sesin susması');
  await u.wavAl(32, y('ham.wav')); const ham = wavOku(y('ham.wav'));

  await u.tikla(/^3Sesi güzelleştir$/); await u.kadar('!!document.querySelector(".guzelE")'); await bekle(200); await resim('1-bos');
  denet('işlenmeden Önce ve Sonra kapalı', await u.js('[...document.querySelectorAll(".onceS button")].every(b => b.disabled)'));
  await u.tikla(/^Sesimi dinle$/); await u.kadar('!!document.querySelector(".oneriV")', 20000); await bekle(100); await resim('2-oneri');
  denet('Sesimi dinle fan sesini bulur, sormadan uygulamaz', /Önerim: Roket Kalkıyor\./.test(await yazi('.oneriV')) && !(await u.js('!!document.querySelector(".kart[aria-checked=true]")')), await yazi('.oneriV'));
  await u.tikla(/^Bunları seç$/); await u.tikla(/^İdare Eder/); await u.tikla(/^Düzeyi topla$/); await bekle(80); await resim('3-secili');
  await u.tikla(/^Uygula$/);
  await guzelDur();
  p = await u.projede(q => q.medya.filter(m => m.tur === 'islenmis').length === 2, 'işlenmiş dosyalar');
  await bekle(150); await resim('4-hazir');
  denet('iki kayıt da işlendi, yeni dosyalar', p.medya.filter(m => m.tur === 'islenmis').every(m => sha(path.join(u.klasoru(), m.konum.yol)) === m.sha256) && !islenmis().some(a => a.endsWith('.yarim')) && kayitlar().every(q => q.ekler['resona.guzellestir'].belge));
  denet('sonuç söylenir', /hazır\./.test(await yazi('.bilgiY')), await yazi('.bilgiY'));
  await u.wavAl(32, y('guzel.wav')); const guzel = wavOku(y('guzel.wav'));
  const [ilk] = kayitlar(), durak = [], soz = [];
  for (let i = 4800; i < ilk.uzunluk - 4800; i++) { const t = ((i + ilk.icerikBas) / O) % 2.4; if (t > 1.85 && t < 2.3) durak.push((ilk.bas + i) * 2); else if (t > 0.1 && t < 1.6) soz.push((ilk.bas + i) * 2); }
  const fark = w => db(rms(w.v, soz) / rms(w.v, durak));
  denet('konuşma ile gürültünün arası açıldı', fark(guzel) - fark(ham) > 6, `${fark(ham).toFixed(1)} -> ${fark(guzel).toFixed(1)} dB`);
  denet('düzey toplandı', db(rms(guzel.v, soz) / rms(ham.v, soz)) > 2, `${db(rms(guzel.v, soz) / rms(ham.v, soz)).toFixed(1)} dB yükseldi`);

  await u.js(`document.querySelector('.uyarilar [aria-label="Kapat"]')?.click()`);
  const once = await taraf('Önce', y('dokum1.bin'), 3); await resim('5-once');
  denet('ekran söylüyor', /Eşit yükseklikte dinliyorsun/.test(await yazi('.ipucu')));
  await u.tus('Space'); await bekle(200);
  const sonra = await taraf('Sonra', y('dokum1.bin'), 3);
  await u.tus('Space'); await bekle(200);
  const bo = benzer(once, ham.v), bs = benzer(sonra, guzel.v), so = db(bo.g * rms(ham.v, soz)), ss = db(bs.g * rms(guzel.v, soz));
  denet('Önce kulaklığa ham sesi verir', once.size > 2 * O && bo.kalan < 1e-3, `${once.size} örnek, kalan ${bo.kalan.toExponential(1)}`);
  denet('Sonra kulaklığa işlenmiş sesi verir', sonra.size > 2 * O && klipteEnCok(sonra, guzel.v, kayitlar()) < 1e-5, `${sonra.size} örnek, klip başına kalan en çok ${klipteEnCok(sonra, guzel.v, kayitlar()).toExponential(1)}`);
  denet('ikisi eşit yükseklikte', Math.abs(so - ss) < 1, `${so.toFixed(1)} ve ${ss.toFixed(1)} dB`);

  await u.tikla('.ayrA'); await u.tikla('.ayrB[aria-label="Kompresör"] .anahtar'); await u.projede(q => q.izler.some(z => z.efektler.some(e => e.tur === 'kompresor' && e.acik)), 'kompresör');
  const s = await u.kutu('.ayrB[aria-label="Kompresör"] input'); await u.surukle(s.x + s.en * 0.8, s.oy, s.x + s.en * 0.35, s.oy);
  await u.js('window.__kisma = []; resona.dinle(o => { if (o.t === "miksOlcer" && o.kisma) __kisma.push(...Object.values(o.kisma).flat()); }); true');
  await u.tikla(/^Sonra$/); await u.kadar('Math.min(...__kisma) < -2', 8000); await resim('6-ayrinti');
  denet('kısma ölçeri gerçek motordan', await u.js('!document.querySelector(".kismaO").hidden') && /dB/.test(await yazi('.kismaO output')), `en çok ${(await u.js('Math.min(...__kisma)')).toFixed(1)} dB`);
  await u.tus('Space'); await bekle(150);

  await u.tikla(/^4Dışa aktar$/); await u.tikla('.pencere .anahtar'); await u.projede(q => q.master.efektler.some(e => e.tur === 'limiter' && e.acik), 'sınırlayıcı');
  fs.writeFileSync(u.kaydetKancasi, y('ekran.wav'));
  await u.tikla('label:has(> input[value="wav"])'); await u.tikla(/^WAV al$/); await u.kadar('!!document.querySelector(".sonuc")', 30000); await bekle(100); await resim('7-wav');
  const alt = await yazi('.aktarAlt'), ekran = wavOku(y('ekran.wav'));
  denet('dışa aktarır, ses yüksekliğini bir kez söyler', /ekran\.wav hazır/.test(alt) && (alt.match(/LUFS/g) ?? []).length === 1, alt);
  denet('sınırlayıcı tavanı tutar', ekran.v.reduce((a, x) => Math.max(a, Math.abs(x)), 0) < 10 ** (-0.9 / 20) && ekran.kare === ham.kare);
  fs.writeFileSync(u.kaydetKancasi, y('ekran.mp4'));
  await u.tikla('label:has(> input[value="video"])'); await u.tikla(/^Videoyu al$/); await u.kadar('/ekran\\.mp4 hazır/.test(document.querySelector(".sonuc")?.textContent ?? "")', 40000); await bekle(100); await resim('8-video');
  ff('-i', y('ekran.mp4'), '-c:a', 'pcm_f32le', '-ar', '48000', y('video.wav'));
  const vid = wavOku(y('video.wav')), vf = db(rms(vid.v, soz) / rms(ekran.v, soz));
  denet('bitmiş videoda da işlenmiş ses var', Math.abs(vf) < 0.5, `fark ${vf.toFixed(2)} dB`);
  await u.tikla('.pencere .anahtar'); await u.projede(q => !q.master.efektler.some(e => e.acik), 'sınırlayıcının kapanması'); await u.tikla('.pencere [aria-label="Kapat"]');
  await u.wavAl(32, y('once.wav'));
  denet('ham dosyalar değişmedi', hamlar.every((h, i) => sha(h) === ozet[i]));
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));
  await u.kapat();

  u = await ac(2);
  await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();
  await u.tikla(/^3Sesi güzelleştir$/); await u.kadar('!!document.querySelector(".guzelE")'); await bekle(200);
  await u.wavAl(32, y('acilan.wav'));
  denet('kapatıp açınca aynı ses', ayni(wavOku(y('acilan.wav')), wavOku(y('once.wav'))));
  denet('kapatıp açınca Önce ve Sonra açık', await u.js('[...document.querySelectorAll(".onceS button")].every(b => !b.disabled)'));
  await u.tikla(/^Ham hâline dön$/); p = await u.projede(q => q.klipler.every(x => !x.ekler?.['resona.guzellestir']) && q.izler.every(z => z.efektler.every(e => !e.acik)), 'ham hâline dönme'); await bekle(100); await resim('9-ham');
  await u.wavAl(32, y('donus.wav'));
  denet('Ham hâline dön: WAV ilk hâliyle bit eşit', ayni(wavOku(y('donus.wav')), ham));
  await u.tus('ctrl+z'); await u.projede(q => q.klipler.some(x => x.ekler?.['resona.guzellestir']?.belge), 'geri alma');
  await u.wavAl(32, y('geri.wav'));
  denet('geri alınca işlenmiş ses döner', ayni(wavOku(y('geri.wav')), wavOku(y('once.wav'))));
  denet('ham dosyaların özeti aynı', hamlar.every((h, i) => sha(h) === ozet[i]) && hamlar.every(h => (fs.statSync(h).mode & 0o200) === 0));
  denet('konsol temiz (ikinci açılış)', !u.konsol.length, u.konsol.join(' | '));
  await u.kapat();

  u = await Kullanici.ac(k, { en: EN, boy: BOY, ortam: { RESONA_EFEKT: y('yok.node') } });
  await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();
  await u.tikla(/^3Sesi güzelleştir$/); await u.kadar('!!document.querySelector(".guzelE")'); await bekle(300); await resim('10-efektsiz');
  denet('efektler açılamazsa çalışmayan düğme görünmez', await u.js('!document.querySelector(".kart, .onceS, .guc, .ayrB") && !!document.querySelector(".ayrHata")'));
  await u.tikla(/^Ham hâline dön$/); await u.projede(q => q.klipler.every(x => !x.ekler?.['resona.guzellestir']), 'efektsiz ham hâline dönme');
  await u.wavAl(32, y('efektsiz.wav'));
  denet('efektler açılamasa da ham hâline dönülür', ayni(wavOku(y('efektsiz.wav')), ham));
} catch (h) { denet('beklenmeyen hata', false, h.stack); if (RESIM && !u.oldu) await resim('hata'); } finally { await u.kapat(); }
bitir();
