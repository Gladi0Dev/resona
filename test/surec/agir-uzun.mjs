import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, YEREL } from './ana-ortak.mjs';
import { Kullanici, sayac, yuzde } from './kullanici.mjs';
import { boyu, klasorSil, konusma, O, uzunProje, wavYaz } from './uzun-uret.mjs';

const SN = Number(process.env.UZUN_SN ?? 3600), REPLIK = Number(process.env.UZUN_REPLIK ?? Math.round(SN / 6)), YALNIZ = process.env.UZUN_YALNIZ?.split(',') ?? null, ADIM = ['cal', 'surukle', 'islem', 'dayan', 'kayit', 'guzel', 'wav', 'youtube', 'izler', 'video', 'dev', 'oran192'].filter(a => !YALNIZ || YALNIZ.includes(a));
const hazir = process.env.UZUN_KLASOR, k = hazir ? path.resolve(hazir) : klasorAc('uzun'), P = path.join(k, 'projeler', 'Uzun'), yaz = (ad, v) => console.log(`  ölçü   ${ad}: ${v}`), sn = x => `${(x / 1000).toFixed(2)} sn`;
if (!fs.existsSync(P)) { const t = Date.now(); fs.mkdirSync(P, { recursive: true }); const p = uzunProje(P, { sn: SN, replik: REPLIK, ...(process.env.UZUN_KISI ? { kisi: Number(process.env.UZUN_KISI), video: false, muzik: false } : {}) }); yaz('proje üretildi', `${sn(Date.now() - t)}, ${(boyu(P) / 1e9).toFixed(1)} GB, ${p.izler.length} iz, ${p.klipler.length} klip, ${p.replikler.length} replik`); }

const t0 = Date.now(), u = await Kullanici.ac(k, { aygit: YEREL }), saat = () => performance.now();
const surecler = () => {
  const s = JSON.parse(spawnSync('powershell', ['-NoProfile', '-Command', `$c = @(Get-CimInstance Win32_Process -Filter "ParentProcessId=${u.s.pid}"); @(@{ p = ${u.s.pid}; c = 'ana' }) + @($c | ForEach-Object { @{ p = $_.ProcessId; c = "$($_.Name) $($_.CommandLine)" } }) | ForEach-Object { $g = Get-Process -Id $_.p -ErrorAction SilentlyContinue; if ($g) { @{ ad = $_.c; mb = [int]($g.PrivateMemorySize64 / 1MB); enCok = [int]($g.PeakWorkingSet64 / 1MB); cpu = $g.TotalProcessorTime.TotalSeconds; tutamac = $g.HandleCount } } } | ConvertTo-Json -Compress`], { encoding: 'utf8', windowsHide: true }).stdout);
  const ad = x => x === 'ana' ? 'ana' : /type=renderer/.test(x) ? 'arayüz' : /resona-aygit/.test(x) ? 'aygıt' : /node\.mojom/.test(x) ? 'servis' : null, c = {};
  for (const x of [s].flat()) { const a = ad(x.ad); if (!a) continue; const y = c[a]; c[a] = y ? { mb: y.mb + x.mb, enCok: Math.max(y.enCok, x.enCok), cpu: y.cpu + x.cpu, tutamac: y.tutamac + x.tutamac } : x; }
  return c;
};
const bellek = ad => { const s = surecler(); yaz(`${ad}, bellek`, Object.entries(s).map(([a, x]) => `${a} ${x.mb} MB (en çok ${x.enCok}), ${x.tutamac} tutamaç`).join('; ')); return s; };
const son = async (ad, ms) => { const v = await u.kadar(`(() => { const o = __o.findLast(o => o.t === ${JSON.stringify(ad)} && o.bitti); return o ?? null; })()`, ms); return v; };
const aclik = () => (u.cikti.match(/.*(yetişmedi|yetişemedi).*/g) ?? []);
const temiz = (...t) => u.js(`__o = __o.filter(o => !${JSON.stringify(t)}.includes(o.t)); true`);
const kareler = async f => { await u.js('window.__k = []; window.__kd = false; (() => { let s = performance.now(); const g = t => { __k.push(t - s); s = t; if (!__kd) requestAnimationFrame(g); }; requestAnimationFrame(t => { s = t; requestAnimationFrame(g); }); })(); true'); await f(); const l = await u.js('__kd = true; __k'); return { yuzde95: yuzde(l, 0.95), orta: yuzde(l, 0.5), enCok: Math.max(...l), dusen: l.filter(x => x > 25).length, sayi: l.length }; };
const kareYaz = (ad, r) => yaz(ad, `ortanca ${r.orta.toFixed(1)} ms, %95 ${r.yuzde95.toFixed(1)} ms, en çok ${r.enCok.toFixed(0)} ms, 25 ms üstü ${r.dusen}/${r.sayi}`);

try {
  yaz('program açıldı', sn(Date.now() - t0));
  let t = saat(); const l = await u.k_('sonProjeler'); yaz('proje listesi', sn(saat() - t));
  t = saat(); await u.cagir('projeAc', l[0].kimlik); const acilis = saat() - t;
  await u.kadar('document.querySelectorAll(".replik").length > 0'); const ekran = saat() - t;
  let p = await u.p();
  denet('açılış 5 saniyenin altında', ekran < 5000, `çekirdek ${sn(acilis)}, ekran ${sn(ekran)}; ${p.izler.length} iz, ${p.klipler.length} klip, ${p.replikler.length} replik, ${p.medya.length} dosya`);
  await u.js('window.__cik(); window.__cik = resona.dinle(o => { if (o.t === "olcer" || o.t === "miksOlcer") { window.__olcer = o; return; } if (o.t === "durum") __o = __o.filter(x => x.t !== "durum"); __o.push(o); }); true');
  await u.hazir(); yaz('ses hazır', sn(saat() - t));
  bellek('açılış');

  if (ADIM.includes('cal')) {
    const basla = async konum => { await temiz('saat'); const s = saat(); await u.cagir('cal', konum); await u.kadar('__o.some(o => o.t === "saat" && o.caliyor)', 8000); return saat() - s; };
    yaz('ilk çalma', `${(await basla(0)).toFixed(0)} ms`); await bekle(1500);
    const atla = []; for (let i = 1; i <= 12; i++) { atla.push(await basla(Math.round(SN * O * ((i * 0.37) % 1) * 0.98))); await bekle(300); }
    denet('atlayınca ses yarım saniyede başlar', yuzde(atla, 0.95) < 500, `ortanca ${yuzde(atla, 0.5).toFixed(0)}, en çok ${Math.max(...atla).toFixed(0)} ms`);
    const a = surecler(), s0 = saat(); await bekle(12000); const b = surecler(), g = (saat() - s0) / 1000;
    yaz('çalarken işlemci', Object.keys(b).map(x => `${x} %${(100 * (b[x].cpu - a[x].cpu) / g).toFixed(0)}`).join(', '));
    denet('çalarken ses hiç kesilmedi', !aclik().length, aclik().slice(0, 3).join(' '));
  }
  if (ADIM.includes('surukle')) {
    await u.tikla(/^2Düzelt$/); await bekle(500);
    await u.js('window.__uz = []; new PerformanceObserver(l => { for (const e of l.getEntries()) __uz.push(Math.round(e.duration)); }).observe({ entryTypes: ["longtask"] }); true');
    const n = aclik().length; await u.cagir('cal', Math.round(SN * O / 2)); await bekle(600);
    const c = await u.cizelge(), kl = p.klipler.filter(x => x.uzunluk < 20 * O), b = kl.find(x => c.y(x) < 850 && c.x(x.bas) > c.x(0) + 300) ?? kl.find(x => c.y(x) < 850);
    kareYaz('boşta, bütün proje ekranda, çalarken', await kareler(() => bekle(2000)));
    const x = c.x(b.bas + b.uzunluk / 2), y = c.y(b);
    kareYaz('klip sürüklerken, bütün proje ekranda', await kareler(() => u.surukle(x, y, x + 260, y, 120)));
    denet('sürüklenen klip yerini aldı', (await u.p()).klipler.find(q => q.id === b.id).bas > b.bas + 100 * c.sik);
    const imlec = await u.kutu('.cizAlan');
    for (let i = 0; i < 5; i++) await u.fare('mouseWheel', imlec.ox, imlec.oy, { deltaX: 0, deltaY: -600 });
    await bekle(700);
    const r = await kareler(async () => { for (let i = 0; i < 90; i++) { await u.fare('mouseWheel', imlec.ox, imlec.oy, { deltaX: 0, deltaY: i % 2 ? 90 : -100, modifiers: i % 3 ? 8 : 0 }); await bekle(16); } });
    kareYaz('yakınken kaydırma ve yakınlaştırma', r); yaz('uzun işler', (await u.js('__uz')).sort((a, b) => b - a).slice(0, 8).join(', ') || 'yok');
    denet('sürüklerken ve kaydırırken ses hiç kesilmedi', aclik().length === n, aclik().slice(n, n + 3).join(' ')); await u.cagir('dur'); p = await u.p(); bellek('sürükleme');
  }
  if (ADIM.includes('islem')) {
    const olc = async (ad, f, adet = 15) => { const c = []; for (let i = 0; i < adet; i++) { const s = (await u.js('__o.findLast(o => o.t === "durum").durum.surum')); c.push(await u.js(`(async () => { const t = performance.now(); await ${f(i)}; while (__o.findLast(o => o.t === 'durum').durum.surum === ${s}) await new Promise(c => setTimeout(c, 1)); await new Promise(c => requestAnimationFrame(() => setTimeout(c, 0))); return performance.now() - t; })()`)); } yaz(ad, `ortanca ${yuzde(c, 0.5).toFixed(0)} ms, en çok ${Math.max(...c).toFixed(0)} ms`); return c; };
    const z = p.izler[3], d = await olc('değişiklik, ekrana kadar', i => `resona.uygula({ ad: 'Düzey', geri: [], ileri: [{ tablo: 'izler', id: '${z.id}', alan: 'kazanc', deger: ${-1 - i % 7} }] })`);
    const g = await olc('geri alma, ekrana kadar', () => 'resona.geriAl()');
    denet('değişiklik ve geri alma 100 ms altında', yuzde(d, 0.5) < 100 && yuzde(g, 0.5) < 100);
    let en = 0; for (let i = 0; i < 520; i++) { const s = saat(); await u.k_('uygula', { ad: 'Düzey', geri: [], ileri: [{ tablo: 'izler', id: z.id, alan: 'kazanc', deger: -1 - i % 7 }] }); en = Math.max(en, saat() - s); }
    const son_ = kl => { const l = fs.readdirSync(path.join(P, kl)).filter(x => /^\d{6}/.test(x)).sort(); return { sayi: l.length, mb: (fs.statSync(path.join(P, kl, l.at(-1))).size / 1e6).toFixed(2), toplam: (boyu(path.join(P, kl)) / 1e6).toFixed(1) }; }, ne = son_('nesil'), is = son_('islem');
    yaz('520 değişiklik', `en uzunu (içinde kendiliğinden tam kayıt) ${en.toFixed(0)} ms; proje dosyası ${ne.mb} MB, ${ne.sayi} nesil ${ne.toplam} MB, günlükler ${is.toplam} MB`); bellek('520 değişiklik');
  }
  if (ADIM.includes('dayan')) {
    const n = aclik().length, z = p.izler[2], olcu = []; let atlama = 0, islem = 0;
    for (let tur = 0; tur < 8; tur++) {
      for (let i = 0; i < 40; i++) {
        await u.k_('cal', Math.round(SN * O * ((atlama++ * 0.618) % 1) * 0.97));
        for (let j = 0; j < 3; j++, islem++) await u.k_(j === 2 ? 'geriAl' : 'uygula', ...(j === 2 ? [] : [{ ad: 'Düzey', geri: [], ileri: [{ tablo: 'izler', id: z.id, alan: 'kazanc', deger: -1 - (islem % 9) }] }]));
        await bekle(60);
      }
      await u.cagir('dur'); await u.cdp('HeapProfiler.collectGarbage'); await bekle(300); const s = surecler(); olcu.push(Object.values(s).reduce((t, x) => t + x.mb, 0)); if (tur === 7) bellek(`${atlama} atlama ve ${islem} değişiklik sonunda`);
    }
    denet('uzun kullanımda bellek büyümeyi sürdürmez', olcu.at(-1) - olcu[3] < 100, `turlar boyunca toplam ${olcu.join(', ')} MB`); denet('atlayıp değiştirirken ses hiç kesilmedi', aclik().length === n, aclik().slice(n, n + 3).join(' '));
  }
  if (ADIM.includes('kayit')) {
    p = await u.p(); const n = aclik().length, konum = Math.round(SN * O * 0.985), once = p.alimlar.length, l = [];
    await temiz('kayit'); let s = saat(); await u.cagir('kayitBasla', null, konum, 0, null, false); await u.kadar('__o.some(o => o.t === "kayit" && o.durum === "kayitta")', 10000); yaz('kayıt başladı', `${(saat() - s).toFixed(0)} ms`);
    for (let i = 0; i < 12; i++) { await bekle(500); const f = fs.readdirSync(path.join(P, 'medya/kayit')).filter(a => a.endsWith('.wav')).map(a => path.join(P, 'medya/kayit', a)).reduce((a, b) => fs.statSync(a).mtimeMs > fs.statSync(b).mtimeMs ? a : b); l.push(fs.statSync(f).size); }
    denet('kayıt sırasında dosya her yarım saniyede büyür', l.every((x, i) => !i || x > l[i - 1]), `${l[0]} → ${l.at(-1)}`);
    s = saat(); await u.cagir('kayitDur'); p = await u.projede(q => q.alimlar.length === once + 1, 'kayıt'); yaz('kayıt durdu, projeye girdi', `${(saat() - s).toFixed(0)} ms`);
    const a = p.alimlar.at(-1), m = p.medya.find(x => x.id === a.hamMedya), kp = p.klipler.find(x => x.kaynak.belge === a.belge), ny = fs.readFileSync(path.join(P, 'medya/kayit', `${m.id}.niyet.jsonl`), 'utf8').split('\n').filter(Boolean).map(x => JSON.parse(x.slice(9))).find(x => x.tur === 'basladi');
    const b = fs.readFileSync(path.join(P, ...m.konum.yol.split('/'))), v = new Float32Array(b.buffer.slice(b.byteOffset + b.length - m.ses.ornekSayisi * 4, b.byteOffset + b.length)), sy = sayac(v);
    denet('kayıt kesintisiz ve klip duyulan yerde', sy.kopuk === 0 && Math.abs(kp.bas - kp.icerikBas - ny.duyulan) <= 1 && kp.bas >= konum - 1, `${v.length} örnek, ${sy.kopuk} kopuk, yer farkı ${kp.bas - kp.icerikBas - ny.duyulan}`);
    denet('kayıtta ses hiç kesilmedi', aclik().length === n, aclik().slice(n, n + 3).join(' '));
  }
  if (ADIM.includes('guzel')) {
    p = await u.p(); const kayitlar = new Set(p.alimlar.map(a => a.belge)), hedef = p.klipler.filter(x => kayitlar.has(x.kaynak.belge)).map(x => x.id), n = aclik().length; await temiz('guzel'); const s = saat();
    await u.cagir('cal', 0); await u.cagir('guzellestir', hedef, { dertler: ['roket', 'yilan'], guc: 100, duzey: true }); const cevap = saat() - s;
    const o = await son('guzel', 600000), g = saat() - s, r = await u.p(); if (o.ileti) throw new Error(o.ileti);
    const ses = hedef.reduce((t, id) => t + p.klipler.find(x => x.id === id).uzunluk, 0) / O; denet(`${hedef.length} klibe güzelleştirme uygulandı`, r.klipler.filter(x => x.ekler?.['resona.guzellestir']).length === hedef.length, `${sn(g)}, ${ses.toFixed(0)} sn ses, düğme ${cevap.toFixed(0)} ms`);
    denet('uygularken çalan ses kesilmedi', aclik().length === n, aclik().slice(n, n + 3).join(' ')); await u.cagir('dur'); bellek('güzelleştirme');
  }
  let duzLufs = null;
  if (ADIM.includes('wav')) {
    const s = saat(), y = path.join(k, 'cikti.wav'); fs.writeFileSync(u.kaydetKancasi, y); await temiz('aktar'); await u.cagir('wavAktar', 24); const o = await son('aktar', 600000); if (!o.dosyaAdi) throw new Error(o.ileti); duzLufs = o.lufs;
    denet('WAV alındı', fs.statSync(y).size > SN * O * 6, `${sn(saat() - s)}, gerçek zamanın ${(SN * 1000 / (saat() - s)).toFixed(0)} katı, ${(fs.statSync(y).size / 1e9).toFixed(2)} GB, ${o.lufs} LUFS`); const m = bellek('WAV'); denet('aktarırken bellek 1,5 GB altında', Object.values(m).every(x => x.enCok < 1500)); fs.rmSync(y);
  }
  if (ADIM.includes('youtube')) {
    const s = saat(), y = path.join(k, 'cikti-yt.wav'); fs.writeFileSync(u.kaydetKancasi, y); await temiz('aktar'); await u.cagir('wavAktar', 24, true); const o = await son('aktar', 900000); if (!o.dosyaAdi) throw new Error(o.ileti);
    denet('YouTube yüksekliğinde WAV alındı, hedefe gelmediyse doğru söylenir', Math.abs(o.lufs + 14) <= 0.2 || o.notlar.some(x => (duzLufs === null ? /ezerdi|kısık|kısıldı/ : o.lufs < duzLufs - 0.1 ? /LUFS’a kısıldı/ : /ezerdi|kısık/).test(x)), `${sn(saat() - s)}, ${o.lufs} LUFS; ${o.notlar.join(' ')}`); bellek('YouTube WAV'); fs.rmSync(y);
  }
  if (ADIM.includes('izler')) {
    p = await u.p(); const s = saat(); await temiz('aktar'); await u.cagir('izleriAyir', { islenmis: true, bit: 24, izler: p.izler.map(z => z.id) }); const o = await son('aktar', 1200000), g = path.join(P, o.klasorAdi ?? 'yok'); if (!o.klasorAdi) throw new Error(o.ileti);
    const d = fs.readdirSync(g); denet(`${p.izler.length} iz ayrıldı`, d.length === p.izler.length, `${sn(saat() - s)}, gerçek zamanın ${(SN * 1000 / (saat() - s)).toFixed(0)} katı, ${(boyu(g) / 1e9).toFixed(1)} GB`); bellek('izleri ayır'); klasorSil(g);
  }
  if (ADIM.includes('video')) {
    const s = saat(), y = path.join(k, 'cikti.mp4'); fs.writeFileSync(u.kaydetKancasi, y); await temiz('aktar'); await u.cagir('videoAktar'); const o = await son('aktar', 600000); if (!o.dosyaAdi) throw new Error(o.ileti);
    denet('bitmiş video alındı', true, `${sn(saat() - s)}, gerçek zamanın ${(SN * 1000 / (saat() - s)).toFixed(0)} katı, ${(fs.statSync(y).size / 1e9).toFixed(2)} GB`); bellek('video');
    const pr = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,duration', '-of', 'json', y], { encoding: 'utf8', windowsHide: true }).stdout).streams, v = Number(pr.find(x => x.codec_type === 'video').duration), a = Number(pr.find(x => x.codec_type === 'audio').duration);
    denet('videonun görüntüsü ve sesi aynı uzunlukta', Math.abs(v - a) < 0.05 && Math.abs(v - SN) < 0.1, `${v} / ${a} sn`); fs.rmSync(y);
  }
  if (ADIM.includes('oran192')) {
    const DAK = Number(process.env.UZUN_192_DK ?? 60), R = 192000, kare = DAK * 60 * R, y = path.join(k, 'yuksek.wav'), b = konusma(R * 5, 2, 4, 0.2); wavYaz(y, 2, 's24', kare, () => b, R);
    await u.cagir('yeniProje', 'Yuksek'); let s = saat(); await u.dosyaEkle('ses', y); let q = await u.p(); const m = q.medya.find(x => x.ses?.oran === R), kl = q.klipler[0], K = path.join(k, 'projeler', 'Yuksek');
    denet('192 kHz dosya eklendi', m?.ses.ornekSayisi === kare && kl?.uzunluk === DAK * 60 * O, `${DAK} dk, ${(m.boy / 1e9).toFixed(2)} GB, ${sn(saat() - s)}`);
    const iste = async (bas, uz) => { const t = saat(); await u.k_('tepeler', kl.kaynak.belge, 0, bas, bas + uz, 1024); return saat() - t; }, ac = async () => { await u.cagir('projeAc', (await u.k_('sonProjeler')).find(x => x.ad === 'Yuksek').kimlik); };
    yaz('eklendikten sonra ilk görüntü (ölçüt 1 sn)', sn(await iste(0, kare)));
    await u.cagir('projeKapat'); fs.rmSync(path.join(K, 'onbellek', `${m.id}.tepe`), { force: true }); s = saat(); await ac(); const a = saat() - s, l = await Promise.all([iste(0, R * 10), iste(0, kare)]); denet('192 kHz: ön bellek yokken bütün dalga 15 saniyede', a + l[1] < 15000, `açılış ${a.toFixed(0)} ms, ilk 10 sn’nin dalgası ${sn(a + l[0])}, bütünü ${sn(a + l[1])}`);
    await u.cagir('projeKapat'); s = saat(); await ac(); const c = await iste(0, kare); denet('192 kHz: yeniden açınca ilk görüntü 1 saniyede', saat() - s < 1000, `${(saat() - s).toFixed(0)} ms, dalga ${c.toFixed(0)} ms`);
    const n = aclik().length; await u.hazir(); await u.cagir('cal', Math.round(DAK * 30 * O)); await bekle(5000); await u.cagir('dur'); denet('192 kHz: çalarken ses kesilmedi', aclik().length === n, aclik().slice(n, n + 3).join(' '));
    const x = bellek('192 kHz'); denet('192 kHz: bellek 1,5 GB altında', Object.values(x).every(z => z.enCok < 1500)); await u.cagir('projeKapat'); klasorSil(K); fs.rmSync(y);
  }
  denet('ana süreçte hata yok', !/IPC|hatası|Yakalanmayan/.test(u.cikti) && !u.konsol.length, `${u.konsol.slice(0, 3).join(' | ')} ${(u.cikti.match(/.*(IPC|hatası|Yakalanmayan).*/g) ?? []).slice(0, 3).join(' | ')}`);
} catch (e) { denet('betik sonuna kadar gitti', false, e.stack + u.cikti.slice(-1500)); }
{ const s = Date.now(); await u.kapat(); yaz('kapanış', sn(Date.now() - s)); }
if (ADIM.includes('dev')) try {
  const K = f => new URL(`../../src/${f}`, import.meta.url).href, { aktar } = await import(K('motor/aktar.ts')), { Okuyucu } = await import(K('motor/okuyucu.ts')), a = path.join(k, 'dev-kaynak.wav'), y = path.join(k, 'dev.wav'), BOY = 60 * O, N = 210, uzunluk = N * BOY;
  wavYaz(a, 1, 'f32', BOY, () => Float32Array.from({ length: BOY }, (_, n) => 0.25 * Math.sin(n / 50)));
  const kaynak = { id: 'a', yol: a, oran: O, kanal: 1, kare: BOY }, kl = (i, bas, uz, kaynakBas = 0) => ({ kaynak: 'a', iz: 0, bas, uzunluk: uz, kaynakBas, kazanc: 1, girisFade: 0, cikisFade: 0, kat: 0 }), g = { surum: 1, oran: O, kaynaklar: [kaynak], izler: [{ id: 'i', kazanc: 1, pan: 0, mono: 1, sustur: false, solo: false, zincir: [] }], klipler: Array.from({ length: N }, (_, i) => kl(i, i * BOY, BOY)), anaZincir: [], anaKazanc: 1, uzunluk };
  let o = new Okuyucu(); const s = saat(), c = await aktar(g, { yol: y, bit: 32, bas: 0, son: uzunluk }, o, null, () => false, () => {}); const bas = o.al(a, BOY - 1000, 1000, true).slice(); o.kapat();
  const fd = fs.openSync(y, 'r'), h = Buffer.alloc(12); fs.readSync(fd, h, 0, 12, 0); fs.closeSync(fd);
  denet('4 GB üstü WAV yazıldı', c.kare === uzunluk && h.toString('latin1', 0, 4) === 'RF64', `${sn(saat() - s)}, ${(fs.statSync(y).size / 1e9).toFixed(2)} GB, ${h.toString('latin1', 0, 4)}`);
  o = new Okuyucu(); const ac = await o.ac({ id: 'd', yol: y, oran: O, kanal: 2, kare: uzunluk }), v = o.al(y, uzunluk - 1000, 1000, true), kat = v[1998] / bas[999];
  denet('4 GB üstü WAV geri okununca son örnek yerinde', ac === null && o.kareSayisi(y) === uzunluk && bas.every((x, i) => Math.abs(v[2 * i] - x * kat) < 1e-6) && Math.abs(kat - 1) < 0.5, `${o.kareSayisi(y)} örnek`); o.kapat();
  const d = Number(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=duration', '-of', 'csv=p=0', y], { encoding: 'utf8', windowsHide: true }).stdout); denet('ffprobe da aynı süreyi okur', Math.abs(d - N * 60) < 0.001, `${d} sn`); fs.rmSync(y); fs.rmSync(a);
} catch (e) { denet('4 GB üstü sınaması bitti', false, e.stack); }
bitir();
if (!hazir) klasorSil(k);
