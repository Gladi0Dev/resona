import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Depo } from '../../src/cekirdek/depo.ts';
import { islemKur } from '../../src/cekirdek/islemler.ts';
import { bekle, bitir, denet, klasorAc, wavOku } from './ana-ortak.mjs';
import { Kullanici } from './kullanici.mjs';
import { ffk, izler, probe } from './video-ortak.mjs';
import { konusma } from '../isci/konusma.ts';
import { klasorSil, wavYaz } from './uzun-uret.mjs';

const O = 48000, k = klasorAc('dosya'), P = path.join(k, 'projeler', 'Dosya'), RESIM = process.env.RESONA_RESIM ?? null, islenmis = () => fs.readdirSync(path.join(P, 'medya', 'islenmis')).filter(a => a.endsWith('.wav')).sort();
const ebur = y => { const c = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', y, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true }).stderr, s = c.slice(c.lastIndexOf('Summary:')); return { lufs: Number(/I:\s+(-?[\d.]+)/.exec(s)?.[1]), tepe: Number(/Peak:\s+(-?[\d.]+)/.exec(s)?.[1]) }; };
const SN = 20, ses = konusma(SN - 2, { gurultu: 0.0005 }).map((x, i) => x * (Math.floor(i / O * 2) % 7 === 2 ? 1 : 0.3)), a = path.join(k, 'Kayıt.wav'), v = path.join(k, 'film.mp4');
wavYaz(a, 1, 'f32', ses.length, n => ses.subarray(n));
ffk(k, '-f', 'lavfi', '-i', `testsrc2=s=320x180:r=25:d=${SN}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', v);
let u = await Kullanici.ac(k);
const al = async (tur, ad) => { const y = path.join(k, ad); fs.writeFileSync(u.kaydetKancasi, y); await u.js('__o = __o.filter(o => o.t !== "aktar"); true'); await u.tikla(tur === 'video' ? /^Videoyu al$/ : /^WAV al$/); const o = await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 90000); if (!o.dosyaAdi) throw new Error(o.ileti); await bekle(200); if (RESIM) await u.resim(path.join(RESIM, `${ad}.png`)); return { ...o, y }; };
const yazi = () => u.js('document.body.innerText'), anahtar = () => u.js(`(() => { const b = [...document.querySelectorAll('[role=switch],input[type=checkbox],button')].find(b => (b.getAttribute('aria-label') ?? b.textContent).includes('YouTube yüksekliğine getir')); return b ? b.getAttribute('aria-checked') ?? b.getAttribute('aria-pressed') ?? String(b.checked) : null; })()`);
try {
  await u.cagir('yeniProje', 'Dosya'); await u.dosyaEkle('video', v); await u.dosyaEkle('ses', a); await u.hazir();
  let p = await u.p(); const bas = p.klipler.find(x => x.ad === 'Kayıt'), once = JSON.stringify(p), hamYol = p.medya.map(m => path.join(P, m.konum.yol)), oz = y => fs.readFileSync(y).toString('base64').length + fs.statSync(y).mtimeMs, hamlar = hamYol.map(oz);
  await u.tikla(/^4Dışa aktar$/); await bekle(400);
  if (RESIM) await u.resim(path.join(RESIM, 'ilk.png'));
  denet('anahtar video ve WAV’da var, başta kapalı', await anahtar() === 'false', String(await anahtar()));
  await u.tikla('.pencere input[value=wav]'); await bekle(150); const duz = await al('wav', 'duz.wav'), d = wavOku(duz.y);
  denet('kapalıyken miks olduğu gibi yazılır, kısık olduğu ve anahtar söylenir', duz.lufs < -18 && d.kare === SN * O && /kısık/.test(await yazi()) && /açıp yeniden alabilirsin/.test(await yazi()), `${duz.lufs} LUFS`);
  await u.tikla(/YouTube yüksekliğine getir/); await bekle(150); denet('anahtar açıldı', await anahtar() === 'true');
  const yt = await al('wav', 'youtube.wav'), e = ebur(yt.y);
  denet('WAV −14 LUFS, ffmpeg de aynısını ölçer', Math.abs(yt.lufs + 14) <= 0.2 && Math.abs(e.lufs + 14) <= 0.3 && e.tepe <= -0.8 && e.tepe >= -2, `${yt.lufs} LUFS; ffmpeg ${e.lufs} LUFS, ${e.tepe} dBTP; ${yt.notlar.join(' ')}`);
  denet('ekran hedefe geldiğini söyler', /YouTube yüksekliğine getirildi/.test(await yazi()) && !/kısık/.test(await yazi()));
  await u.tikla('.pencere input[value=video]'); await bekle(150); const vt = await al('video', 'youtube.mp4'), ve = ebur(vt.y), vs = izler(probe(vt.y), 'audio')[0];
  denet('bitmiş videonun çözülmüş sesi de −14 LUFS, tepesi −1 dB altında', Math.abs(ve.lufs + 14) <= 0.5 && ve.tepe <= -1, `ffmpeg ${ve.lufs} LUFS, ${ve.tepe} dBTP`);
  denet('videonun sesi tam boyunda', Math.abs(Number(vs.duration) - SN) < 0.03, vs.duration);
  denet('proje ve ham dosyalar değişmedi', JSON.stringify(await u.p()) === once && hamYol.every((y, i) => oz(y) === hamlar[i]));
  await u.tikla('.pencere input[value=izler]'); await bekle(200); denet('izleri ayırırken anahtar yok', await anahtar() === null);
  await u.tikla('.pencere input[value=wav]'); await bekle(150); await u.tikla(/YouTube yüksekliğine getir/); await bekle(150);

  p = await u.p(); const iz = p.izler.find(z => z.id === bas.iz);
  await u.cagir('uygula', islemKur(p, 'Yankı', [{ tablo: 'izler', id: iz.id, alan: 'efektler', deger: [{ id: crypto.randomUUID(), tur: 'yanki', surum: 1, acik: true, karisim: 1, konum: 'faderOnce', param: {} }] }, { tablo: 'klipler', id: bas.id, alan: 'bas', deger: SN * O - bas.uzunluk }])); await bekle(300);
  const ky = await al('wav', 'yanki.wav'), kw = wavOku(ky.y); let son = 0; for (let i = kw.v.length - 200; i < kw.v.length; i++) son = Math.max(son, Math.abs(kw.v[i]));
  denet('yankı bitene kadar WAV uzar', kw.kare > SN * O + O / 4 && kw.kare < (SN + 20) * O && son < 1e-3 && ky.notlar.some(x => x.startsWith('Yankı yarıda kesilmesin')), `${(kw.kare / O).toFixed(2)} sn; ${ky.notlar.join(' ')}`);
  await u.tikla('.pencere input[value=video]'); await bekle(150); const kv = await al('video', 'yanki.mp4');
  denet('yankı videoyu uzatmaz, yumuşakça biter ve söylenir', Math.abs(Number(izler(probe(kv.y), 'audio')[0].duration) - SN) < 0.03 && kv.notlar.some(x => x.startsWith('Yankı videodan uzun')), kv.notlar.join(' '));
  await u.tikla('.pencere input[value=izler]'); await bekle(200); const ay = await yazi(); await u.js('__o = __o.filter(o => o.t !== "aktar"); true'); await u.tikla(/^Ayır$/); const io = await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 90000), is = fs.readdirSync(path.join(P, io.klasorAdi)).map(x => wavOku(path.join(P, io.klasorAdi, x)).kare); await bekle(200); if (RESIM) await u.resim(path.join(RESIM, 'izler-yanki.png'));
  denet('yankılı izleri ayırınca hepsi aynı boyda uzar, pencere bunu önce ve sonra söyler', is.length > 0 && is.every(x => x === kw.kare) && /en az 00:20/.test(ay) && /Sondaki yankı sürüyorsa/.test(ay) && io.notlar.some(x => x.startsWith('Yankı yarıda kesilmesin')) && /Yankı yarıda kesilmesin/.test(await yazi()), `${is.join()}; ${io.notlar.join(' ')}`);
  klasorSil(path.join(P, io.klasorAdi));

  const ton = path.join(k, 'Ton.wav'), T = Float32Array.from({ length: SN * O }, (_, n) => 0.1 * Math.sin(2 * Math.PI * 440 * n / O)); wavYaz(ton, 1, 'f32', T.length, n => T.subarray(n)); await u.cagir('uygula', islemKur(await u.p(), 'Yankıyı kaldır', [{ tablo: 'izler', id: iz.id, alan: 'efektler', deger: [] }])); await u.dosyaEkle('ses', ton);
  p = await u.projede(q => q.klipler.some(x => x.ad === 'Ton'), 'ton'); const tk = p.klipler.find(x => x.ad === 'Ton'); await u.cagir('uygula', islemKur(p, 'Süzgeç', [{ tablo: 'izler', id: tk.iz, alan: 'efektler', deger: [{ id: crypto.randomUUID(), tur: 'klasik-suzgec', surum: 1, acik: true, karisim: 1, konum: 'faderOnce', param: { yon: 1 } }] }, ...(tk.bas ? [{ tablo: 'klipler', id: tk.id, alan: 'bas', deger: 0 }] : [])])); await bekle(300);
  const sonDb = v => { let t = 0; const n = 2 * O / 10; for (const x of v.subarray(v.length - n)) t += x * x; return 10 * Math.log10(t / n); };
  await u.tikla('.pencere input[value=wav]'); await bekle(150); const sw = await al('wav', 'suzgec.wav'), sk = wavOku(sw.y); await u.tikla('.pencere input[value=video]'); await bekle(150); const sv = await al('video', 'suzgec.mp4'), sy = path.join(k, 'suzgec-video.wav'); ffk(k, '-i', sv.y, '-vn', '-c:a', 'pcm_f32le', '-t', String(SN), sy); const vk = wavOku(sy).v.subarray(0, 2 * SN * O);
  denet('yalnız süzgeç açıkken WAV uzamaz, yankıdan söz edilmez', sk.kare === SN * O && ![...sw.notlar, ...sv.notlar].some(x => /Yankı/.test(x)), `${sk.kare} örnek; ${sw.notlar.join(' ')}`);
  denet('yalnız süzgeç açıkken videonun sonu kısılmaz', sonDb(sk.v) > -40 && Math.abs(sonDb(vk) - sonDb(sk.v)) < 1.5, `son 100 ms WAV ${sonDb(sk.v).toFixed(1)}, video ${sonDb(vk).toFixed(1)} dB`);
  await u.tikla('.pencere input[value=wav]'); await bekle(150); await u.tikla(/YouTube yüksekliğine getir/); await bekle(100);
  denet('artık yarım dosya yok', !fs.readdirSync(k).some(x => /yarim|\.ses$/.test(x)), fs.readdirSync(k).join());

  const guzel = async guc => { const is = await u.cagir('guzellestir', [bas.id], { dertler: ['roket'], guc, duzey: true }); const o = await u.kadar(`__o.find(o => o.t === "guzel" && o.is === ${JSON.stringify(is)} && o.bitti)`, 60000); if (o.ileti) throw new Error(o.ileti); };
  await u.tus('Escape'); await guzel(30); await guzel(60); await guzel(90); denet('üç deneme üç dosya bıraktı', islenmis().length === 3);
  await u.cagir('guzellestir', [bas.id], { dertler: ['roket'], guc: 100, duzey: true }); await bekle(60); await u.oldur();
  u = await Kullanici.ac(k); const pr = await u.k_('sonProjeler'); await u.cagir('projeAc', pr[0].kimlik); await u.hazir(); await bekle(6000); p = await u.p();
  const calan = q => { const kl = q.klipler.find(x => x.id === bas.id), b = q.belgeler.find(x => x.id === kl.ekler?.['resona.guzellestir']?.belge); return b?.kanallar[0][0].medya; }, kullanilan = calan(p);
  denet('işlerken zorla kapanınca: proje açılır, geri alınabilen dosyaların hepsi durur', islenmis().length >= 3 && islenmis().includes(`${kullanilan}.wav`) && p.medya.filter(m => m.tur === 'islenmis').every(m => islenmis().includes(`${m.id}.wav`)));
  const wavSec = async () => { await u.tikla(/Dışa aktar$/); await bekle(300); await u.tikla('.pencere input[value=wav]'); await bekle(150); };
  await wavSec(); if (await anahtar() !== 'true') { await u.tikla(/YouTube yüksekliğine getir/); await bekle(150); } await u.kapat();

  const sahipsiz = islenmis().filter(a => !p.medya.some(m => `${m.id}.wav` === a)), saat2 = new Date(Date.now() - 2 * 3600_000); for (const a of sahipsiz) { const y = path.join(P, 'medya', 'islenmis', a); fs.chmodSync(y, 0o666); fs.utimesSync(y, saat2, saat2); fs.chmodSync(y, 0o444); }
  for (let i = 0, z = iz.id; i < 24; i++) { const dp = Depo.ac(P); for (let j = 0; j < 25; j++) dp.uygula(islemKur(dp.proje, 'Düzey', [{ tablo: 'izler', id: z, alan: 'kazanc', deger: -1 - (i * 25 + j) % 30 }])); dp.kapat(); }
  u = await Kullanici.ac(k); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir(); for (let i = 0; i < 100 && islenmis().length > 1; i++) await bekle(100);
  denet('hiçbir adımın başvurmadığı denemeler çöpe gitti, çalan durur', islenmis().join() === `${kullanilan}.wav` && fs.readdirSync(path.join(P, 'cop')).length === 1, `${islenmis().length} kaldı, ${sahipsiz.length} sahipsizdi; ${(u.cikti.match(/Kullanılmayan.*/) ?? [''])[0]}`);
  await wavSec(); denet('anahtar yeniden açılışta hatırlanır', await anahtar() === 'true', String(await anahtar()));
  denet('ham kayıtlar yerinde', hamYol.every((y, i) => oz(y) === hamlar[i]));
  await u.kapat(); u = await Kullanici.ac(k); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();
  denet('sonraki açılışta “dosya kayıp” uyarısı çıkmaz', !(await u.olaylar('uyari')).length && !(await u.durum()).kayipSes, JSON.stringify(await u.olaylar('uyari')));
  denet('hata yok', !/IPC|hatası|Yakalanmayan/.test(u.cikti) && !u.konsol.length, u.konsol.join(' | '));
} catch (e) { denet('betik sonuna kadar gitti', false, e.stack); }
await u.kapat(); bitir(); klasorSil(k);
