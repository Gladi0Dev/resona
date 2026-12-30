import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { KAYNAK_ADRESI, UCRETSIZ_METNI } from '../../src/ortak/sozlesme.ts';
import { konusma } from '../isci/konusma.ts';
import { bekle, bitir, denet, KOK, klasorAc, PAKET, wavOku } from './ana-ortak.mjs';
import { filmUret, Kullanici, sha, srtUret } from './kullanici.mjs';
import { izler, probe } from './video-ortak.mjs';

if (!PAKET) { const s = spawnSync(process.execPath, [new URL(import.meta.url).pathname.slice(1)], { stdio: 'inherit', windowsHide: true, env: { ...process.env, RESONA_PAKET: path.join(KOK, 'cikti/sinama/win-unpacked/ResonaSinama.exe') } }); process.exit(s.status ?? 1); }
const k = klasorAc('paket-uctan'), y = (...a) => path.join(k, ...a), PENCERE = { en: 1366, boy: 768 };
const kos = (exe, arg, env = {}, ms = 15000) => new Promise(c => { const s = spawn(exe, arg, { env: { ...process.env, RESONA_VERI: y('baska'), RESONA_KLASOR: y('baska-projeler'), RESONA_SAHTE: '1', RESONA_GIZLI: '1', ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let cikti = ''; s.stdout.on('data', d => { cikti += d; }); s.stderr.on('data', d => { cikti += d; }); const z = setTimeout(() => { s.kill(); c({ kod: 'süre', cikti }); }, ms); s.on('error', e => { clearTimeout(z); c({ kod: e.code, cikti }); }); s.on('exit', kod => { clearTimeout(z); c({ kod, cikti }); }); });
const ses = konusma(12, { gurultu: 0.004, duzey: 0.05 }); fs.writeFileSync(y('mikrofon.f32'), Buffer.from(ses.buffer));
const film = filmUret(k, { sure: 12, bipler: [1] }), altyazi = srtUret(k, [[2, 5, 'Bir'], [6, 9, 'İki']]);
const uyarilar = () => u.js('__o.filter(o => o.t === "uyari").map(o => o.ileti)'), ekran = () => u.js('document.body.innerText'), ac = arg => Kullanici.ac(k, { ...PENCERE, arg, ortam: { SAHTE_SES: y('mikrofon.f32') } });
const ikinci = dosya => kos(PAKET, dosya === null ? [] : [dosya], { RESONA_VERI: y('veri') });

let u = await ac([]);
try {
  await u.tikla('.acAd input'); await u.tus('ctrl+a'); await u.yaz('Ağaç & şemsiye');
  u.sec(film.mp4); await u.tikla(/^Video seç$/);
  let p = await u.projede(q => q.videolar.length === 1 && q.klipler.length === 1, 'video', 180000);
  await u.hazir();
  u.sec(altyazi); await u.tikla(/^Dosya$/); await u.tikla(/^Altyazı ekle/);
  await u.projede(q => q.replikler.length === 2, 'altyazı');
  const K = u.klasoru(), dosya = path.join(K, `${path.basename(K)}.resona`);
  denet('proje dosyası klasörün içinde', fs.existsSync(dosya), path.basename(dosya));

  await u.tikla('.replik'); await u.tikla('.kayitD');
  await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"', 15000);
  await bekle(800);
  const r0 = await ikinci(null), r1 = await ikinci(dosya);
  fs.mkdirSync(y('diger', 'nesil'), { recursive: true }); fs.writeFileSync(y('diger', 'diger.resona'), '{}');
  const r2 = await ikinci(y('diger', 'diger.resona'));
  await bekle(300);
  denet('ikinci süreç açılmaz', [r0, r1, r2].every(r => r.kod === 0), [r0, r1, r2].map(r => r.kod).join());
  denet('kayıt sürerken başka proje açılmaz, söylenir', (await uyarilar()).some(i => /^Kayıt sürüyor\. Önce kaydı durdur, sonra “diger”/.test(i)) && u.klasoru() === K, (await uyarilar()).join(' | '));
  await bekle(1500); await u.tikla('.kayitD');
  p = await u.projede(q => q.alimlar.length === 1, 'tekrar', 20000);
  const ham = path.join(K, p.medya.find(m => m.id === p.alimlar[0].medya)?.konum.yol ?? p.medya.find(m => m.tur !== 'video' && /kayit/.test(m.konum.yol)).konum.yol), hamOzet = sha(ham), w = wavOku(ham);
  denet('kayıt kesilmeden sürdü', w.kare / w.oran > 2.4, `${(w.kare / w.oran).toFixed(2)} sn`);

  await u.tikla(/^3Sesi güzelleştir$/); await u.tikla(/^Sesimi dinle$/); await u.kadar('!!document.querySelector(".oneriV")', 20000);
  await u.tikla(/^Bunları seç$/); await u.tikla(/^Düzeyi topla$/); await u.tikla(/^Uygula$/); await u.kadar('!document.querySelector(".islemS")', 60000);
  p = await u.projede(q => q.medya.some(m => m.tur === 'islenmis'), 'işlenmiş ses');
  denet('güzelleştir yeni dosya yazar, ham kayıt aynı', p.medya.filter(m => m.tur === 'islenmis').every(m => sha(path.join(K, m.konum.yol)) === m.sha256 && path.join(K, m.konum.yol) !== ham) && sha(ham) === hamOzet);

  fs.writeFileSync(u.kaydetKancasi, y('bitmis.mp4'));
  await u.tikla(/^4Dışa aktar$/); await u.tikla(/^Videoyu al$/); await u.kadar('!!document.querySelector(".sonuc")', 120000);
  const b = probe(y('bitmis.mp4'));
  denet('bitmiş video', await u.js('!!document.querySelector(".sonuc.iyi")') && izler(b, 'video').length === 1 && izler(b, 'audio').length === 1 && Math.abs(Number(b.format.duration) - 12) < 0.1, `${b.format.duration} sn`);
  await u.js('document.querySelector("dialog")?.close(); true'); await bekle(200);

  await u.js('__o = __o.filter(o => o.t !== "uyari"); true');
  await ikinci(dosya); await bekle(500);
  denet('açık projeye çift tıklamak bir şey değiştirmez', !(await uyarilar()).length && u.klasoru() === K && (await u.p()).alimlar.length === 1, (await uyarilar()).join(' | '));
  await ikinci(film.mp4); await bekle(400);
  denet('yabancı dosya reddedilir', /“film\.mp4” bir Resona projesi değil/.test(await ekran()) && (await u.p()).alimlar.length === 1);
  fs.mkdirSync(y('tek')); fs.copyFileSync(dosya, y('tek', 'tek.resona')); await ikinci(y('tek', 'tek.resona')); await bekle(400);
  denet('klasöründen ayrılmış dosya anlaşılır biçimde reddedilir', /tek başına açılmaz/.test(await ekran()) && (await u.p()).alimlar.length === 1);

  fs.mkdirSync(y('kirik', 'nesil'), { recursive: true }); fs.writeFileSync(y('kirik', 'kirik.resona'), '{}'); await ikinci(y('kirik', 'kirik.resona')); await bekle(400);
  denet('bozuk proje açık projeyi kapatmaz, adı söylenir', /“kirik\.resona” açılamadı/.test(await ekran()) && (await u.p())?.alimlar.length === 1);

  await u.tikla(/^Dosya$/); await u.tikla(/^Hakkında$/); await bekle(300);
  const h = await u.js('document.querySelector("dialog.hakkinda")?.innerText ?? ""'), surum = JSON.parse(fs.readFileSync(path.join(KOK, 'package.json'), 'utf8')).version;
  denet('Hakkında: sürüm, ücretsiz yazısı, kaynak adresi, lisans', h.includes(`Resona ${surum}`) && h.includes(UCRETSIZ_METNI) && h.includes(KAYNAK_ADRESI) && h.includes(`v${surum}`) && h.includes('GPL-3.0'), h.split('\n')[0]);
  if (process.env.RESIM) await u.resim(path.join(process.env.RESIM, 'hakkinda.png'));
  await u.js('document.querySelector("dialog.hakkinda").close(); true');
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));
  const once = await u.p(); await u.kapat();

  u = await ac([dosya]);
  await u.kadar('!document.querySelector(".acAd") && document.querySelectorAll(".replik").length === 2 && !!document.querySelector("video")', 30000);
  denet('kapalıyken çift tıklanan proje kendiliğinden açılır', (await ekran()).includes('Ağaç & şemsiye'));
  if (process.env.RESIM) await u.resim(path.join(process.env.RESIM, 'proje.png'));
  denet('konsol temiz (ikinci açılış)', !u.konsol.length, u.konsol.join(' | '));
  await u.kapat();
  p = JSON.parse(fs.readFileSync(dosya, 'utf8')).proje;
  denet('açıp kapatınca her şey yerinde', p.alimlar.length === 1 && p.klipler.length === once.klipler.length && p.replikler.length === 2 && p.videolar.length === 1 && sha(ham) === hamOzet);

  u = await ac([y('yok', 'olmayan.resona')]);
  await u.kadar('/bulunamadı/.test(document.body.innerText)', 5000).catch(() => {});
  denet('açılış ekranında ücretsiz yazısı ve kaynak adresi', (await ekran()).includes(`${UCRETSIZ_METNI} ${KAYNAK_ADRESI}`));
  denet('olmayan dosyayla açılınca açılış ekranı ve ileti', /“olmayan\.resona” bulunamadı/.test(await ekran()) && await u.js('!!document.querySelector(".acAd")'));
  if (process.env.RESIM) await u.resim(path.join(process.env.RESIM, 'acilis.png'));
  await u.kapat();
} catch (e) { denet('akış', false, e.stack + u.cikti.slice(-1500)); await u.oldur(); }

const iz = y('iz.txt'), yazan = y('yazan.cjs'); fs.writeFileSync(yazan, `require('fs').writeFileSync(${JSON.stringify(iz)}, 'calisti')`);
const izsiz = () => { const v = !fs.existsSync(iz); fs.rmSync(iz, { force: true }); return v; };
{
  const s = spawn(PAKET, [yazan], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', RESONA_VERI: y('sg1'), RESONA_KLASOR: y('sg1p'), RESONA_GIZLI: '1' }, windowsHide: true, stdio: 'ignore' }); await bekle(2500); s.kill();
  denet('ELECTRON_RUN_AS_NODE ile Node olarak çalışmaz', izsiz());
}
{
  const s = spawn(PAKET, [], { env: { ...process.env, NODE_OPTIONS: `--require ${yazan.replaceAll('\\', '/')}`, RESONA_VERI: y('sg2'), RESONA_KLASOR: y('sg2p'), RESONA_GIZLI: '1' }, windowsHide: true, stdio: 'ignore' }); await bekle(2500); s.kill();
  denet('NODE_OPTIONS yok sayılır', izsiz());
}
{
  const s = spawn(PAKET, ['--inspect=0'], { env: { ...process.env, RESONA_VERI: y('sg3'), RESONA_KLASOR: y('sg3p'), RESONA_GIZLI: '1' }, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }); let c = ''; s.stderr.on('data', d => { c += d; }); await bekle(2500); s.kill();
  denet('--inspect hata ayıklayıcı açmaz', !/Debugger listening/.test(c), c.slice(0, 200));
}
{
  const kopya = y('bozuk'); fs.cpSync(path.dirname(PAKET), kopya, { recursive: true });
  const a = path.join(kopya, 'resources/app.asar'), b = fs.readFileSync(a), n = b.indexOf('requestSingleInstanceLock'); b[n] ^= 1; fs.writeFileSync(a, b);
  const r = await kos(path.join(kopya, path.basename(PAKET)), [], { RESONA_VERI: y('sg4'), RESONA_KLASOR: y('sg4p') }, 8000);
  denet('değiştirilmiş kod arşivi çalışmaz', n > 0 && r.kod !== 0 && r.kod !== 'süre' && !fs.existsSync(y('sg4', 'ayar.json')), `çıkış ${r.kod}`);
  fs.rmSync(a); fs.mkdirSync(path.join(kopya, 'resources/app')); fs.writeFileSync(path.join(kopya, 'resources/app/package.json'), '{"main":"a.cjs"}'); fs.copyFileSync(yazan, path.join(kopya, 'resources/app/a.cjs'));
  await kos(path.join(kopya, path.basename(PAKET)), [], { RESONA_VERI: y('sg5'), RESONA_KLASOR: y('sg5p') }, 4000);
  denet('arşiv yerine konan klasör çalışmaz', izsiz());
}
bitir();
if (!process.exitCode) fs.rmSync(k, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
