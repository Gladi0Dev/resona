import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Depo } from '../../src/cekirdek/depo.ts';
import { bekle, bitir, denet, klasorAc, wavOku, YEREL } from './ana-ortak.mjs';
import { filmUret, kayma, Kullanici, O, sha } from './kullanici.mjs';
import { izler, kareler, ozetler, probe, solCoz } from './video-ortak.mjs';

const uzun = process.argv[2] === 'uzun', SN = uzun ? 3600 : 16, bipler = uzun ? [1.5, 1800.5, 3598.5] : [1.5, 5.25, 9.5, 13], hiz = uzun ? '24' : '24000/1001', kareOrnek = uzun ? O / 24 : O * 1001 / 24000;
const k = klasorAc('uctan-video'), y = a => path.join(k, a);
const film = filmUret(k, { hiz, sure: SN, bipler, boy: uzun ? '192x108' : '1280x720' });
const PENCERE = { en: Number(process.env.EN ?? 1920), boy: Number(process.env.BOY ?? 1080) }, resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `${ad}.png`)) : null;
const kalinti = () => fs.readdirSync(k).filter(a => /resona-|yarim/.test(a));
const ses = (yol, kaynak = wavOku(film.wav).v, bp = bipler) => { const sol = solCoz(yol); return { kare: sol.length, x: bp.map(b => kayma(sol, Math.round(b * O), kaynak, Math.round(b * O))) }; };
async function al(yol, ms = 120000) {
  fs.writeFileSync(u.kaydetKancasi, yol);
  await u.js('__o = __o.filter(o => o.t !== "aktar" && o.t !== "uyari"); true');
  await u.tikla(/^Videoyu al$/);
  await u.kadar('!!document.querySelector(".sonuc")', ms);
  return u.js('({ iyi: !!document.querySelector(".sonuc.iyi"), yazi: document.querySelector(".sonuc").textContent, not: [...document.querySelectorAll(".sonuc + .denetim li")].map(x => x.textContent), oranlar: __o.filter(o => o.t === "aktar").map(o => o.oran) })');
}
let u = await Kullanici.ac(k, { aygit: YEREL, ...PENCERE });
try {
  await u.tikla('.acAd input'); await u.tus('ctrl+a'); await u.yaz('Bitmiş');
  u.sec(film.mp4); await u.tikla(/^Video seç$/);
  let p = await u.projede(q => q.videolar.length === 1 && q.klipler.length === 1, 'video', 180000);
  await u.hazir();
  const K = u.klasoru(), asil = path.join(K, p.medya.find(m => m.tur === 'video').konum.yol), asilOzet = sha(asil);
  await u.tikla(/^4Dışa aktar$/); await bekle(150); await resim('v1-secim');
  denet('video varken ilk seçenek bitmiş video', await u.js('document.querySelector(".secenek.yan .secili b").textContent === "Bitmiş video" && [...document.querySelectorAll("dialog footer button")].map(b => b.textContent).join() === "Videoyu al"'));

  const c1 = y('bitmis.mp4'), t0 = Date.now(), s1 = await al(c1, 300000), sure = Date.now() - t0;
  await resim('v2-hazir');
  denet('bitmiş video hazır', s1.iyi && s1.yazi === 'bitmis.mp4 hazır.' && fs.existsSync(c1), `${sure} ms, ${(fs.statSync(c1).size / 1e6).toFixed(1)} MB; ${s1.yazi} ${s1.not}`);
  denet('ilerleme geri gitmez', s1.oranlar.length > 2 && s1.oranlar.every((x, i) => !i || x >= s1.oranlar[i - 1]), `${s1.oranlar.length} adım`);
  const a = probe(film.mp4), b = probe(c1), v = izler(b, 'video')[0], ss = izler(b, 'audio');
  denet('görüntü paketleri kaynakla bayt bayt aynı', ozetler(film.mp4, '0:v:0') === ozetler(c1, '0:v:0') && kareler(film.mp4, 'v:0').join() === kareler(c1, 'v:0').join(), `${v.nb_frames} kare`);
  denet('tek ses izi, AAC, 48 kHz stereo', ss.length === 1 && ss[0].codec_name === 'aac' && ss[0].profile === 'LC' && ss[0].sample_rate === '48000' && ss[0].channels === 2, `${Math.round(ss[0].bit_rate / 1000)} kbit/sn`);
  const r = ses(c1), beklenen = Math.round(Number(izler(a, 'video')[0].duration) * O);
  denet('başta ve sonda ses-görüntü farkı en çok yarım kare', r.x.every(q => Math.abs(q.kayma) <= kareOrnek / 2 && q.guc > 0.95), r.x.map((q, i) => `${bipler[i]}. sn: ${q.kayma} örnek (${q.guc.toFixed(3)})`).join(', '));
  denet('gerçekte bir örnekten iyi', r.x.every(q => Math.abs(q.kayma) <= 1));
  denet('sesin boyu görüntünün boyu', Math.abs(r.kare - beklenen) <= 1024, `${r.kare} / ${beklenen}`);
  denet('çözerken uyarı yok', spawnSync('ffmpeg', ['-v', 'error', '-i', c1, '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true }).stderr === '');
  denet('moov başta', (() => { const x = fs.readFileSync(c1).subarray(0, 4096).toString('latin1'); return x.indexOf('moov') > 0 && x.indexOf('moov') < 64; })());
  denet('özgün video değişmedi, geçici dosya kalmadı', sha(asil) === asilOzet && !kalinti().length, kalinti().join());
  if (uzun) throw 'bitti';

  const s2 = await al(asil);
  denet('projenin medya klasörüne yazılmaz', !s2.iyi && /medya klasörüne/.test(s2.yazi) && sha(asil) === asilOzet, s2.yazi);
  const filmOzet = sha(film.mp4), s3 = await al(film.mp4);
  denet('kullanıcının özgün videosunun üstüne yazılmaz', !s3.iyi && /özgün/.test(s3.yazi) && sha(film.mp4) === filmOzet, s3.yazi);
  fs.writeFileSync(y('var.mp4'), 'eski'); fs.writeFileSync(u.kaydetKancasi, y('var'));
  await u.tikla(/^Videoyu al$/); await bekle(400);
  denet('uzantı eklenince var olan dosya sorulmadan ezilmez', fs.readFileSync(y('var.mp4'), 'utf8') === 'eski' && !kalinti().length);
  fs.writeFileSync(u.soruKancasi, '1'); const s4 = await al(y('var')); fs.rmSync(u.soruKancasi);
  denet('onaylanınca üstüne yazılır', s4.iyi && sha(y('var.mp4')) === sha(c1), 'iki çıktı birebir aynı');

  fs.writeFileSync(y('kilitli.mp4'), 'eski');
  const kilit = spawn('powershell', ['-NoProfile', '-Command', `$f = [IO.File]::Open('${y('kilitli.mp4')}', 'Open', 'Read', 'Read'); 'acik'; Start-Sleep 60`], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise(c => kilit.stdout.once('data', c));
  const s5 = await al(y('kilitli.mp4')); kilit.kill(); await bekle(200);
  denet('hedef başka programda açıksa: ileti, eski dosya durur, kalıntı yok', !s5.iyi && fs.readFileSync(y('kilitli.mp4'), 'utf8') === 'eski' && !kalinti().length, s5.yazi);

  await u.tikla('dialog .yan [value="wav"]'); denet('yalnız ses seçilince WAV seçenekleri gelir', await u.js('document.querySelectorAll("dialog .secenek:not(.ekip)").length === 2 && /WAV al/.test(document.querySelector("dialog footer").textContent)'));
  await u.tikla('dialog [aria-label="Kapat"]');

  await u.cagir('projeKapat'); await u.cagir('yeniProje', 'Geri okuma', null); await u.projede(q => q.ad === 'Geri okuma', 'yeni proje');
  await u.dosyaEkle('video', c1); p = await u.projede(q => q.videolar.length === 1 && q.klipler.length === 1, 'çıktıyı geri okuma');
  const K2 = path.join(k, 'projeler', 'Geri okuma'), oz = p.medya.find(m => m.tur === 'acilmis'), w = wavOku(path.join(K2, oz.konum.yol)), geri = bipler.map(x => kayma(w.kanalAl(0), x * O, wavOku(film.wav).v, x * O));
  denet('kendi okuyucumuz: kare hızı ve ses aynı yerde', p.medya.find(m => m.tur === 'video').video.hiz?.pay === 24000 && p.klipler[0].bas === 0 && geri.every(q => Math.abs(q.kayma) <= 1), geri.map(q => q.kayma).join(', '));
  await u.kadar('document.querySelector("video")?.readyState >= 2');
  const cr = await u.js(`(async () => { const v = document.querySelector('video'), l = []; for (const n of [0, 1, 100, 382]) { const k = new Promise(c => { v.requestVideoFrameCallback((_n, m) => c(m.mediaTime)); setTimeout(() => c(-1), 1500); }); v.currentTime = (n + 0.5) * 1001 / 24000 + (n ? 0 : 0.001); l.push([n, Math.round(await k * 24000 / 1001)]); } return { en: v.videoWidth, boy: v.videoHeight, l }; })()`);
  denet('Chromium: görüntü dolu, istenen kare geliyor', cr.en === 1280 && cr.boy === 720 && cr.l.slice(1).every(([a, b]) => a === b), JSON.stringify(cr));

  await u.cagir('projeKapat');
  const buyuk = filmUret(k, { ad: 'buyuk', hiz: '25', sure: 900, bipler: [1.5, 898.5], boy: '320x180' });
  { const d = Depo.olustur(path.join(k, 'projeler', 'Yuksek'), 'Yuksek', 96000); d.kapat(); }
  await u.js('(async () => { const l = await resona.sonProjeler(), y = await resona.projeAc(l.find(x => x.ad === "Yuksek").kimlik); if (!y.tamam) throw new Error(y.ileti); })()');
  await u.projede(q => q.ad === 'Yuksek', '96 kHz proje'); await u.dosyaEkle('video', buyuk.mp4); p = await u.projede(q => q.videolar.length === 1 && q.klipler.length === 1, 'büyük video', 60000);
  await u.tikla(/^4Dışa aktar$/); await bekle(150);
  denet('96 kHz projede sesin 48 kHz olacağı önceden yazar', /Proje 96 kHz, videonun sesi 48 kHz olur/.test(await u.js('document.querySelector("dialog").textContent')));
  for (const [esik, ne] of [[0.02, 'miks'], [0.45, 'kodlama'], [0.85, 'yazma']]) {
    fs.writeFileSync(u.kaydetKancasi, y('vazgec.mp4')); await u.js('__o = __o.filter(o => o.t !== "aktar"); true');
    await u.tikla(/^Videoyu al$/); const o = await u.kadar(`__o.filter(o => o.t === "aktar" && (o.oran >= ${esik} || o.bitti)).at(-1)?.oran`, 60000);
    const t = Date.now(); await u.js('[...document.querySelectorAll("dialog footer button")].find(b => b.textContent === "Vazgeç")?.click(); true'); await u.kadar('__o.some(o => o.t === "aktar" && o.bitti)'); const son = await u.js('__o.find(o => o.t === "aktar" && o.bitti)');
    await bekle(150);
    denet(`vazgeç (${ne}): dosya ve kalıntı yok`, son.vazgecildi === true && !fs.existsSync(y('vazgec.mp4')) && !kalinti().length && await u.js('document.querySelector(".sonuc")?.textContent === "Vazgeçildi, dosya oluşmadı." && !document.querySelector(".cubukI[role]")'), `yüzde ${Math.round(o * 100)}, ${Date.now() - t} ms`);
  }
  await resim('v3-96');
  const c2 = y('yuksek.mp4'), s6 = await al(c2), r2 = ses(c2, wavOku(buyuk.wav).v, [1.5, 898.5]);
  denet('vazgeçtikten sonra yeniden alınır; 96 → 48 kHz çevrimde de kayma yok', s6.iyi && probe(c2).streams.find(x => x.codec_type === 'audio').sample_rate === '48000' && r2.x.every(q => Math.abs(q.kayma) <= 1 && q.guc > 0.95) && ozetler(buyuk.mp4, '0:v:0') === ozetler(c2, '0:v:0'), r2.x.map(q => `${q.kayma} (${q.guc.toFixed(3)})`).join(', '));
  fs.writeFileSync(u.kaydetKancasi, y('kapanis.mp4')); fs.writeFileSync(u.soruKancasi, '1');
  await u.tikla(/^Videoyu al$/); await u.kadar('__o.some(o => o.t === "aktar" && o.oran > 0.05)'); await u.kapat();
  denet('yazarken kapatınca yarım dosya kalmaz', !fs.existsSync(y('kapanis.mp4')) && !kalinti().length, kalinti().join());
  denet('ana süreç günlüğü temiz', !/Yakalanmayan|TypeError|ReferenceError|IPC hatası|IPC geçersiz/.test(u.cikti), u.cikti.split('\n').filter(x => /hata|Error/i.test(x)).slice(0, 5).join('\n'));
} catch (e) { if (e !== 'bitti') { denet('akış', false, `${e.stack}\n--- ana süreç\n${u.cikti.slice(-2500)}\n--- konsol\n${u.konsol.join('\n')}`); if (!u.oldu) await u.resim(y('hata.png')).catch(() => {}); console.log(k); } } finally { await u.kapat(); }
if (process.env.TUT) console.log(k); else fs.rmSync(k, { recursive: true, force: true });
bitir();
