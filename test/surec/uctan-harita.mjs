import fs from 'node:fs';
import path from 'node:path';
import { islemKur, izEkle } from '../../src/cekirdek/islemler.ts';
import { ornekKodla, wavBasligiYaz } from '../../src/cekirdek/wav.ts';
import { konusma } from '../isci/konusma.ts';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { filmUret, Kullanici, O } from './kullanici.mjs';

const en = Number(process.env.EN ?? 1920), boy = Number(process.env.BOY ?? 1080), IZ = Number(process.env.IZ ?? 6), SN = 361, k = klasorAc('harita');
const s = konusma(20, { gurultu: 0.002, duzey: 0.2 }), b = new Uint8Array(s.length * 4); ornekKodla(s, 'f32', b);
fs.writeFileSync(path.join(k, 'ses.wav'), Buffer.concat([wavBasligiYaz({ oran: O, kanal: 1, kare: s.length, depo: 'f32' }), b]));
const film = filmUret(k, { sure: SN, bipler: [12, 100, 200, 300], boy: '320x180', hiz: '25' });
let u = await Kullanici.ac(k, { en, boy });
const resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `harita-${en}-${IZ}-${ad}.png`)) : null, sayac = () => u.js('(() => { const m = document.querySelector("#sayac").textContent.replace(",", ".").split(":"); return +m[0] * 3600 + +m[1] * 60 + +m[2]; })()'), yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), yakin = (a, c, f = 2) => Math.abs(a - c) <= f;
try {
  await u.cagir('yeniProje', 'Harita'); await u.dosyaEkle('video', film.mp4); await u.dosyaEkle('ses', path.join(k, 'ses.wav')); await u.hazir();
  let p = await u.projede(q => q.klipler.length === 2, 'klipler');
  for (let i = p.izler.length; i < IZ; i++) { await u.cagir('uygula', izEkle(p, `Oyuncu ${i}`)); p = await u.p(); }
  const asil = p.klipler.at(-1), izler = p.izler.slice(1);
  await u.cagir('uygula', islemKur(p, 'Klipler', izler.flatMap((z, i) => [0, 1, 2].map(n => { const id = crypto.randomUUID(); return { tablo: 'klipler', id, deger: { ...asil, id, iz: z.id, bas: Math.round((15 + i * 9 + n * 110) * O) % (330 * O) } }; }))));
  await u.tikla(/^2Düzelt$/); await bekle(300); await u.tikla('[aria-label="Hepsini göster"]'); await bekle(1200); await resim('hepsi');

  const ciz = await u.kutu('.cizAlan'), har = await u.kutu('.phIzler'), sol = await u.kutu('.phSol'), bas = await u.kutu('.basliklar'), cet = await u.kutu('.phCetvel');
  denet('harita iz başlıklarının altına taşmaz, çizelgeyle aynı yerde başlar ve biter', yakin(har.x, ciz.x, 0.6) && yakin(har.en, ciz.en, 0.6) && yakin(sol.en, bas.en, 1.5), `harita ${har.x.toFixed(1)}+${har.en.toFixed(1)}, çizelge ${ciz.x.toFixed(1)}+${ciz.en.toFixed(1)}`);
  denet('harita okunacak kadar yüksek', (await u.kutu('.ph')).boy >= 104 && har.boy >= 60, `${har.boy.toFixed(0)} piksel iz alanı`);
  denet('soldaki yazılar sığar', await u.js('[...document.querySelectorAll(".phSol b, .phSol span, .phSol output")].every(e => e.scrollWidth <= e.clientWidth + 1 || !e.clientWidth)'));
  const pen = () => u.kutu('.ph .ssPencere');
  denet('hepsi görünürken pencere bütün haritayı kaplar', (await pen()).en > har.en - 2 && /Hepsi görünüyor/.test(await yazi('.phSol output')), await yazi('.phSol output'));

  await u.tiklaYer(cet.x + cet.en * 0.3, cet.oy); await bekle(120); const t1 = await sayac();
  denet('cetvele tıklayınca imleç oraya gider', yakin(t1, SN * 1.02 * 0.3, 3), `${t1.toFixed(1)} sn`);
  { const a = await u.kutu('.phIc>.ssImlec'), c = await u.kutu('.cizAlan>.imlec'); denet('hepsi görünürken imleç haritada ve çizelgede aynı hizada', yakin(a.ox, cet.x + cet.en * 0.3, 2.5) && yakin(a.ox, c.ox, 2), `${a.ox.toFixed(1)}, çizelge ${c.ox.toFixed(1)}`); }

  for (let i = 0; i < 4; i++) { await u.fare('mouseWheel', har.x + har.en * 0.3, har.oy, { deltaX: 0, deltaY: -240 }); await bekle(60); }
  await bekle(500); const w1 = await pen(); denet('tekerlek yakınlaştırır, pencere daralır', w1.en < har.en * 0.6, `${w1.en.toFixed(0)} piksel, ${await yazi('.phSol output')}`); await resim('yakin');
  await u.surukle(w1.ox, w1.oy, w1.ox + 200, w1.oy); await bekle(100); const w2 = await pen();
  denet('pencere fareyi bire bir izler, boyu değişmez, imleç oynamaz', yakin(w2.x - w1.x, 200) && yakin(w2.en, w1.en) && yakin(await sayac(), t1, 0.05), `${(w2.x - w1.x).toFixed(1)} piksel`);
  await u.surukle(w2.x + w2.en - 6, w2.oy, w2.x + w2.en + 80, w2.oy); await bekle(100); const w3 = await pen();
  denet('kenarı çekince yakınlık değişir, öteki kenar yerinde', w3.en > w2.en + 60 && yakin(w3.x, w2.x), `${w2.en.toFixed(0)} → ${w3.en.toFixed(0)}`);
  await u.tiklaYer(har.x + har.en * 0.8, har.oy); await bekle(100); const w4 = await pen();
  denet('boş yere tıklayınca pencere oraya gider, imleç oynamaz', yakin(w4.ox, har.x + har.en * 0.8, 3) && yakin(await sayac(), t1, 0.05), `${w4.ox.toFixed(0)}`);
  await u.surukle(w4.ox, w4.oy, w4.ox + 3000, w4.oy); await bekle(80); const w5 = await pen(); denet('pencere haritadan taşmaz', w5.x + w5.en <= har.x + har.en + 1);
  { const a = har.x + har.en * 0.2, c = har.x + har.en * 0.35; await u.fare('mouseMoved', a, cet.oy, { modifiers: 8 }); await u.fare('mousePressed', a, cet.oy, { button: 'left', buttons: 1, clickCount: 1, modifiers: 8 }); for (let i = 1; i <= 8; i++) { await u.fare('mouseMoved', a + (c - a) * i / 8, cet.oy, { button: 'left', buttons: 1, modifiers: 8 }); await bekle(15); } await u.fare('mouseReleased', c, cet.oy, { button: 'left', clickCount: 1, modifiers: 8 }); await bekle(150);
    const d = await u.kutu('.ph .ssBolge'); denet('Shift ile cetvelde döngü çizilir', yakin(d.x, a, 3) && yakin(d.en, c - a, 4), `${d.en.toFixed(0)} piksel`); await resim('dongu'); await u.tus('d'); }
  await u.js('document.querySelector(".phIzler").focus()'); const o1 = await pen(); await u.tus('ArrowLeft'); await bekle(60); denet('sol ok kaydırır', (await pen()).x < o1.x - 2 || o1.en >= har.en - 2);
  { const h0 = await u.kutu('.ph'), t = await u.kutu('.ph .ssBoy'); await u.surukle(t.ox, t.oy, t.ox, t.oy - 60); await bekle(150); const h1 = await u.kutu('.ph'); denet('üst kenarı çekince büyür', yakin(h1.boy - h0.boy, Math.min(60, Math.floor(boy / 3) - h0.boy), 2), `${h0.boy} → ${h1.boy}`); await bekle(500); await resim('buyuk'); await u.surukle(t.ox, (await u.kutu('.ph .ssBoy')).oy, t.ox, boy - 5); await bekle(200); denet('en küçük boyda taşma yok', (await u.kutu('.phIzler')).boy >= 8); await resim('kucuk'); }
  await u.js('document.activeElement?.blur()'); await u.tus('Space'); await bekle(700); const a1 = (await u.kutu('.phIc>.ssImlec')).x; await bekle(1500); denet('çalarken imleç haritada ilerler', (await u.kutu('.phIc>.ssImlec')).x > a1); await u.tus('Space');
  denet('konsolda hata yok', u.konsol.length === 0, u.konsol.join(' | ').slice(0, 300));
} catch (e) { denet('beklenmeyen hata', false, String(e.stack)); await u.resim(path.join(process.env.RESIM ?? k, 'hata.png')).catch(() => {}); } finally { await u.kapat(); }
if (!process.exitCode) fs.rmSync(k, { recursive: true, force: true });
bitir();
