import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { anaSinirlayiciKoy } from '../../src/cekirdek/miks.ts';
import { izDegistir, klipBol } from '../../src/cekirdek/islemler.ts';
import { crcSatiri } from '../../src/cekirdek/wavDosya.ts';
import { bekle, bitir, denet, klasorAc, wavOku } from './ana-ortak.mjs';
import { ff, filmUret, Kullanici, O, srtUret } from './kullanici.mjs';

const k = klasorAc('tur1-ana'), y = (...a) => path.join(k, ...a), kok = y('projeler'), parca = process.argv[2] ?? 'hepsi';
fs.writeFileSync(y('kanca.txt'), ''); fs.mkdirSync(kok);
const ayar = { en: 1366, boy: 768, aygit: fileURLToPath(new URL('./ana-aygit.mjs', import.meta.url)), ortam: { ARACI_KANCA: y('kanca.txt') } };
let u = await Kullanici.ac(k, ayar);
const iletiler = () => u.js('[...document.querySelectorAll(".uyariS,.bilgiY")].map(e => e.innerText.replace(/\\s+/g, " "))'), hepsi = async () => (await iletiler()).join(' | ');
const temizle = () => u.js('document.querySelectorAll(\'.uyariS [aria-label="Kapat"],.bilgiY [aria-label="Kapat"]\').forEach(b => b.click())');
const resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `${ad}.png`)) : null;
const kapali = () => u.kadar('!!document.querySelector(".acAd") && !document.querySelector(".mesgul")'), projeler = () => fs.readdirSync(kok), menu = async ad => { await u.tikla(/^Dosya$/); await u.tikla(ad); };
const klip = (p, no) => { const r = p.replikler.find(x => x.no === no), a = p.alimlar.findLast(x => x.replik === r.id); return p.klipler.find(x => x.kaynak.belge === a?.belge); };
async function bolum(ad, is) { if (parca !== 'hepsi' && parca !== ad) return; try { await is(); denet(`${ad}: konsolda hata yok`, u.konsol.length === 0, u.konsol.join(' | ')); } catch (e) { denet(`${ad}: beklenmeyen hata`, false, String(e.stack).slice(0, 900)); } }

await bolum('acilis', async () => {
  const kim = process.env.USERNAME, icacls = (...a) => { const s = spawnSync('icacls', [path.win32.normalize(kok), ...a], { encoding: 'utf8', windowsHide: true }); if (s.status) throw new Error(s.stdout + s.stderr); };
  icacls('/deny', `${kim}:(WD,AD)`);
  try { await u.tikla(/^Videosuz başla$/); await u.kadar('!!document.querySelector(".uyariS")'); await resim('22'); } finally { icacls('/remove:d', kim); }
  denet('klasöre yazılamayınca neresi olduğu ve ne yapılacağı söylenir', /Belgeler\\Resona klasörüne yazılamıyor.*izin ver/.test(await hepsi()) && !/EPERM|EACCES/.test(await hepsi()), await hepsi());

  const film = filmUret(k, { sure: 12, boy: '640x360' }).mp4, b = fs.readFileSync(film);
  ff('-i', film, '-c', 'copy', y('film.mkv')); fs.renameSync(y('film.mkv'), y('adi.mp4')); fs.writeFileSync(y('bas.mp4'), b.subarray(0, 3000));
  for (const [dosya, birak] of [['adi.mp4', false], ['adi.mp4', true], ['bas.mp4', false]]) {
    await temizle(); u.sec(y(dosya));
    if (birak) { const r = await u.kutu('.acYeni'); await u.dosyaBirak(y(dosya), r.ox, r.oy); } else await u.tikla(/^Video seç$/);
    await u.kadar('!!document.querySelector(".uyariS")'); await kapali(); await bekle(200);
    if (dosya === 'adi.mp4') denet(`içi MP4 olmayan .mp4 ${birak ? 'bırakınca' : 'seçince'} doğru anlatılır`, /Adı \.mp4 ama içi başka türde/.test(await hepsi()), await hepsi());
    denet(`açılmayan video (${dosya}) geriye boş proje bırakmaz`, projeler().length === 0 && await u.js('document.querySelectorAll(".pr").length') === 0, projeler().join());
    if (dosya === 'adi.mp4' && !birak) await resim('5');
  }
  fs.mkdirSync(path.join(kok, 'Benim')); await u.k_('yeniProje', 'Benim', 'sec'); await u.cagir('projeKapat'); await kapali();
  denet('önceden duran klasör silinmez', fs.existsSync(path.join(kok, 'Benim')) && fs.existsSync(path.join(kok, 'Benim', 'nesil'))); fs.rmSync(path.join(kok, 'Benim'), { recursive: true, force: true });

  await temizle(); await u.tikla(/^Videosuz başla$/); await u.projede(() => true, 'proje'); await u.cagir('projeKapat'); await kapali();
  const p = path.join(kok, projeler()[0]), ad = fs.readdirSync(p).find(a => a.endsWith('.resona')); denet('boş proje kendi isteğiyle açılınca kalır', !!ad);
  fs.mkdirSync(y('tek')); fs.copyFileSync(path.join(p, ad), y('tek', ad)); u.sec(y('tek', ad)); await u.tikla(/^Proje aç/); await u.kadar('!!document.querySelector(".uyariS")');
  denet('tek başına gelen proje dosyası “Proje aç”ta da anlatılır', /tek başına açılmaz.*klasörün tamamını/.test(await hepsi()), await hepsi()); await temizle();
  u.sec(path.join(p, ad)); await u.tikla(/^Proje aç/); await u.projede(() => true, 'aç'); denet('klasörüyle duran proje dosyası açılır', true); await u.cagir('projeKapat'); await kapali();
});

await bolum('proje', async () => {
  const film = filmUret(k, { sure: 12, boy: '640x360' }).mp4, iki = filmUret(k, { sure: 6, boy: '640x360', ad: 'ikinci', bipler: [1.5] }).mp4;
  await temizle(); u.sec(film); await u.tikla(/^Video seç$/); await u.projede(q => q.videolar.length === 1 && q.klipler.length === 1, 'video'); await u.hazir();
  denet('ilk videoda yerine geçti denmez', !/yerine geçti/.test(await hepsi()));
  u.sec(iki); await menu(/^Video ekle/); await u.projede(q => q.videolar.length === 2, 'ikinci'); await bekle(300); await resim('4');
  denet('ikinci video öncekinin yerine geçince söylenir', /Yeni video öncekinin yerine geçti\. Geri al/.test(await hepsi()), await hepsi());
  await u.tus('ctrl+z'); await u.projede(q => q.videolar.length === 1, 'geri'); await temizle();

  const elle = async () => (await u.k_('noktalar')).filter(n => !n.oto).length;
  await u.tus('ctrl+s'); await bekle(250); denet('Ctrl+S nokta koyar', await elle() === 1 && /Dönüş noktası kondu/.test(await hepsi()), await hepsi());
  await temizle(); for (let i = 0; i < 4; i++) { await u.tus('ctrl+s'); await bekle(120); } await bekle(200);
  denet('değişiklik yokken Ctrl+S satır eklemez ama kaydedildiğini söyler', await elle() === 1 && /kaydedildi/.test(await hepsi()), `${await elle()} nokta: ${await hepsi()}`); await resim('42');
  await menu(/^Dönüş noktasına dön/); await u.tikla(/Elle kaydedildi: bu hâline dön/); await bekle(300);
  denet('zaten o hâldeyken dönmek hata değil bilgidir', await u.js('[...document.querySelectorAll(".bilgiY")].some(e => /zaten bu noktadaki/.test(e.textContent)) && !document.querySelector(".uyariS")'), await hepsi());
  await u.tikla('dialog [aria-label="Kapat"]'); await u.cagir('uygula', izDegistir(await u.p(), (await u.p()).izler[0].id, { ad: 'Başka' }, 'Ad')); await u.js('document.activeElement?.blur()'); await u.tus('ctrl+s'); await bekle(300);
  denet('değişince Ctrl+S yeniden nokta koyar', await elle() === 2, String(await elle()));
  const nesil = projeler().map(d => path.join(kok, d, 'nesil')).find(d => fs.existsSync(path.join(d, 'noktalar.jsonl'))), kimlik = (await u.k_('noktalar')).find(n => !n.oto).kimlik;
  fs.appendFileSync(path.join(nesil, 'noktalar.jsonl'), Buffer.concat(Array.from({ length: 505 }, (_, i) => Buffer.from(crcSatiri({ ad: `n${i}`, zaman: new Date(Date.now() - (600 - i) * 60_000).toISOString(), dosya: kimlik })))));
  denet('elle konan noktaların hepsi listede', await elle() === 507, String(await elle()));

  fs.writeFileSync(y('kayit.mp3.wav'), 'eski'); fs.writeFileSync(u.kaydetKancasi, y('kayit.mp3'));
  const uygun = async () => { await u.js('__o = __o.filter(o => o.t !== "aktar"); true'); return u.k_('wavAktar', 24); };
  fs.writeFileSync(u.soruKancasi, '0'); const h = await uygun();
  denet('WAV al: eklenen .wav var olan dosyayı sormadan ezmez', h.tamam === false && fs.readFileSync(y('kayit.mp3.wav'), 'utf8') === 'eski', h.kod);
  fs.writeFileSync(u.soruKancasi, '1'); await uygun(); await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 60000); fs.rmSync(u.soruKancasi);
  denet('WAV al: “Üstüne yaz” deyince yazılır', wavOku(y('kayit.mp3.wav')).kare > O && !fs.existsSync(y('kayit.mp3')));

  await u.cagir('uygula', anaSinirlayiciKoy(await u.p(), true)); await u.tikla(/^4Dışa aktar$/); await bekle(300); await u.js('[...document.querySelectorAll("dialog[open] label")].find(e => /İzleri ayır/.test(e.textContent)).click()'); await bekle(300); await resim('18');
  const yazi = await u.js('document.querySelector("dialog[open]").innerText');
  denet('İzleri ayır: sınırlayıcı açıkken izlere girmediği söylenir', /Sınırlayıcı izlere girmez/.test(yazi) && !/Üst üste koyunca miks çıkar/.test(yazi));
  await u.js('__o = __o.filter(o => o.t !== "aktar"); true'); await u.cagir('izleriAyir', { islenmis: true, bit: 32, izler: [(await u.p()).klipler[0].iz] });
  denet('sonuç notunda da söylenir', /Sınırlayıcı izlere girmez/.test((await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 60000)).notlar.join(' ')));
  await u.cagir('uygula', anaSinirlayiciKoy(await u.p(), false)); await bekle(200);
  denet('kapalıyken eski yazı durur', /Üst üste koyunca miks çıkar/.test(await u.js('document.querySelector("dialog[open]").innerText'))); await u.tus('Escape'); await u.cagir('projeKapat'); await kapali();
});

await bolum('kayit', async () => {
  await temizle(); await u.tikla(/^Videosuz başla$/); await u.projede(q => !q.klipler.length, 'proje'); await u.hazir();
  await u.dosyaEkle('srt', srtUret(k, [[2, 4, 'Ayşe: Birinci cümle.'], [4.2, 6, 'Ayşe: İkinci cümle hemen ardından.'], [8, 10, 'Ali: Peki.']], 'pes')); await u.projede(q => q.replikler.length === 3, 'srt');
  const kay = async (no, ms) => { await u.tikla(`.replik[data-no="${no}"]`); const { p } = await u.kaydet(ms); await bekle(250); return p; };
  let p = await kay(1, 2500); p = await kay(2, 1200); await resim('13');
  denet('önceki repliğin kuyruğu örtülünce eski kayıt denmez', klip(p, 1).bas + klip(p, 1).uzunluk > klip(p, 2).bas && /Kaydedildi: 2 · Ayşe/.test(await hepsi()) && !/Eskisine dön|eski kayıt/.test(await hepsi()), await hepsi());
  p = await kay(1, 3800); await resim('15'); denet('erken bitirilen kaydın adı söylenir', /1 · Ayşe, aynı izdeki sonraki kaydı örtmesin diye .* erken bitirildi/.test(await hepsi()), await hepsi());
  await u.tikla('.replik[data-no="3"]'); await u.tikla('.kayitD'); await u.kadar('!!document.querySelector(".kayitYazi")'); await bekle(150);
  denet('yeni kayıt başlayınca önceki kaydın uyarısı kalkar', !/erken bitirildi/.test(await hepsi()), await hepsi());
  await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"'); await bekle(2000); fs.appendFileSync(y('kanca.txt'), 'girisKop\n');
  p = await u.projede(q => q.alimlar.length === 4, 'kopan'); await bekle(400); await resim('26');
  denet('mikrofon kopunca söylenen süre geri sayımı içermez', /kaydedildi \(00:02\)/.test(await hepsi()) && p.medya.at(-1).ses.ornekSayisi / p.medya.at(-1).ses.oran > 4, `${await hepsi()} ham ${(p.medya.at(-1).ses.ornekSayisi / O).toFixed(1)} sn`);
  fs.appendFileSync(y('kanca.txt'), 'girisTak\n'); await u.hazir(); await bekle(1500);
});

await bolum('oldur', async () => {
  if (!(await u.durum())?.proje) { await u.tikla(/^Videosuz başla$/); await u.projede(() => true, 'proje'); await u.hazir(); await u.dosyaEkle('srt', srtUret(k, [[6, 8, 'Ayşe: Bir.']], 'gs')); }
  const kes = async ms => { await u.tikla('.kayitD'); await u.kadar('!!document.querySelector(".geriSayim")'); if (ms === null) { await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"'); await bekle(1500); } else await bekle(ms); spawnSync('taskkill', ['/F', '/T', '/PID', String(u.s.pid)], { windowsHide: true }); await u.cikis; await bekle(400); u = await Kullanici.ac(k, ayar); await u.kadar('!!document.querySelector(".pr")'); await bekle(400); };
  await u.hazir(); const once = (await u.p()).alimlar.length; await kes(1400); await resim('23');
  denet('geri sayımda kesilen kayıt için kurtarıldı kartı çıkmaz', !(await u.js('!!document.querySelector(".acKurtar")')));
  await u.tikla('.pr'); let p = await u.projede(() => true, 'aç'); await u.hazir(); await bekle(300);
  denet('açılınca eklenmediği söylenir', p.alimlar.length === once && /yerine gelmeden kesilmiş/.test(await hepsi()), await hepsi());
  await temizle(); await kes(null); denet('repliğe ulaşmış kayıt için kart çıkar', await u.js('/Yarım kalan kayıt/.test(document.querySelector(".acKurtar")?.textContent ?? "")'));
  await u.tikla('.pr'); p = await u.projede(() => true, 'aç'); denet('o kayıt kurtarılır', p.alimlar.length === once + 1, `${once} → ${p.alimlar.length}`); await u.hazir(); await u.cagir('projeKapat'); await kapali();
});

await bolum('guzel', async () => {
  ff('-f', 'lavfi', '-i', `aevalsrc='0.2*sin(2*PI*180*t)*gt(sin(2*PI*0.4*t),0)+0.004*(random(0)-0.5)':s=${O}:d=150`, '-c:a', 'pcm_f32le', y('Ayse.wav'));
  await temizle(); await u.tikla(/^Videosuz başla$/); await u.projede(q => !q.klipler.length, 'proje'); await u.hazir(); await u.dosyaEkle('ses', y('Ayse.wav')); await u.projede(q => q.klipler.length === 1, 'ses');
  await u.tikla(/^3Sesi güzelleştir$/); await u.tikla(/^Roket/); await bekle(150); await u.tikla(/^Uygula$/); await u.kadar('__o.some(o => o.t === "guzel")');
  const p0 = await u.p(); await u.cagir('uygula', klipBol(p0, [p0.klipler[0].id], 75 * O)); const erken = !(await u.js('__o.some(o => o.t === "guzel" && o.bitti)'));
  await u.kadar('__o.some(o => o.t === "guzel" && o.bitti)', 90000); await bekle(300); await resim('41');
  const p = await u.p(), belge = p.klipler.map(x => x.ekler?.['resona.guzellestir']?.belge ?? null);
  denet('iş sürerken kesilen klibin iki parçası da işlenir', erken && belge.length === 2 && belge[0] !== null && belge[0] === belge[1] && /Ayse hazır\./.test(await hepsi()), `${erken ? '' : 'iş kesmeden önce bitti; '}${JSON.stringify(belge)} ${await hepsi()}`);
  await u.cagir('projeKapat'); await kapali();
});

await u.kapat();
if (!process.exitCode) fs.rmSync(k, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
bitir();
