import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import * as I from '../../src/cekirdek/islemler.ts';
import { davetOku } from '../../src/cekirdek/oda.ts';
import { ornekKodla, wavBasligiYaz } from '../../src/cekirdek/wav.ts';
import { konusma } from '../isci/konusma.ts';
import { bekle, bitir, denet, klasorAc, Uygulama } from './ana-ortak.mjs';
import { ff, sha, srtUret } from './kullanici.mjs';
import { duyulan, kadar, Kisi, KURMA, sunucuKodu } from './oda-kisi.mjs';
const { odaSahteAc } = await import('../ana/odaSahte.ts');

const k = klasorAc('oda-canli'), HIZ = 0.02, pano = path.join(k, 'pano.txt'), O = 48_000, s = await odaSahteAc(KURMA), siralama = a => [...a].sort((x, y) => x - y);
let baglantiSayisi = 0;
s['sunucuNesnesi'].on('connection', () => { baglantiSayisi++; });
const ac = (ad, ek = {}) => { fs.mkdirSync(path.join(k, ad), { recursive: true }); return Uygulama.ac(path.join(k, ad), { ortam: { RESONA_SINAMA_PANO: pano, RESONA_SINAMA_ODA_HIZ: String(HIZ), ...ek } }); };
const p = async u => (await u.durum()).proje, oda = u => u.js('__o.filter(o => o.t === "oda").at(-1)?.oda ?? null');
const kadarF = async (ne, f, ms = 30_000) => { for (const t = Date.now(); ;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`olmadı: ${ne}`); await bekle(25); } };
const donusSayisi = () => [...[...s.odalar.values()][0].dosyalar.values()].filter(d => d.tur === 'donus' && d.sira !== null).length;
const wavYaz = (ad, x) => { const y = path.join(k, `${ad}.wav`), b = new Uint8Array(x.length * 4); ornekKodla(x, 'f32', b); fs.writeFileSync(y, Buffer.concat([wavBasligiYaz({ oran: O, kanal: 1, kare: x.length, depo: 'f32' }), b])); return y; };
function disBaglanti(pid) {
  const y = spawnSync('powershell', ['-NoProfile', '-Command', `$l=@(${pid}); $h=Get-CimInstance Win32_Process; do { $n=$l.Count; $l+=@($h | Where-Object { $l -contains $_.ParentProcessId -and $l -notcontains $_.ProcessId } | ForEach-Object ProcessId) } while ($l.Count -gt $n); Get-NetTCPConnection -ErrorAction SilentlyContinue | Where-Object { $l -contains $_.OwningProcess -and $_.State -ne 'Listen' -and $_.RemoteAddress -notin '127.0.0.1','::1','0.0.0.0','::' } | ForEach-Object { "$($_.State)" }`], { encoding: 'utf8', windowsHide: true });
  return y.stdout.trim().split(/\s+/).filter(Boolean).length;
}
const acilan = [];
let u = null;
try {
  fs.writeFileSync(pano, '');
  const film = path.join(k, 'film.mp4');
  ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25:duration=90', '-f', 'lavfi', '-i', `anoisesrc=r=${O}:a=0.2:d=90`, '-vf', 'noise=alls=12:allf=t', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-pix_fmt', 'yuv420p', '-g', '50', '-c:a', 'aac', '-shortest', film);
  const srt = srtUret(k, Array.from({ length: 8 }, (_, i) => [2 + i * 6, 5 + i * 6, `Söz ${i + 1}`]));

  fs.mkdirSync(path.join(k, 'yonetmen/veri/oda'), { recursive: true }); fs.writeFileSync(path.join(k, 'yonetmen/veri/oda/sunucu.json'), JSON.stringify({ sunucu: s.sunucu, ad: 'Yönetmen', sifreli: null }));
  u = await ac('yonetmen'); acilan.push(u);
  await u.cagir('yeniProje', 'Bölüm 1'); await u.hazir(); await u.dosyaEkle('video', film); await u.dosyaEkle('srt', srt);
  for (let i = 0; i < 8; i++) { const q = await p(u); await u.cagir('uygula', I.replikKisi(q, q.replikler[i].id, 'Ayşe')); }
  await kadarF('kişiler', async () => (await p(u)).replikler.every(r => r.karakter));
  await bekle(1000);
  denet('OS21 odasız projede sunucuya bağlantı yok', baglantiSayisi === 0 && s.istekler.length === 0, `${baglantiSayisi} bağlantı`);
  denet('OS21 odasız uygulamanın dışarı bağlantısı yok', disBaglanti(u.s.pid) === 0);
  denet('oda olayı boş gelir', await u.js('__o.some(o => o.t === "oda" && o.oda === null)'));
  denet('kurulum bilgisi', JSON.stringify(await u.cagir('odaKurulumu')) === JSON.stringify({ sunucu: null, ad: 'Yönetmen', video: true, videoUyarisi: false }));
  denet('pano boşken davet yok', (await u.k_('odaDavetOku', null)).kod === 'davetYok');
  await u.cagir('odaAc', { ad: 'Yönetmen', video: true, sunucuKodu: sunucuKodu(s.sunucu) });
  denet('oda açılınca sunucu kaydedilir', (await u.cagir('odaKurulumu')).sunucu === s.sunucu);
  await u.cagir('odaDavetKopyala');
  const davetMetni = fs.readFileSync(pano, 'utf8');
  denet('davet metni', davetMetni.startsWith('“Bölüm 1” dublajına davetlisin.\n1. Resona’yı aç, “Odaya katıl”a bas.\n2. Bu iletinin tamamını yapıştır.\nRESONA1 '));
  await kadarF('video yüklendi', async () => [...[...s.odalar.values()][0].dosyalar.values()].some(d => d.tur === 'video' && d.sira !== null));
  denet('istekler yalnız Resona adıyla gider, dil ve çerez sızmaz', s.istekler.every(x => /^Resona\/\d/.test(x.basliklar['user-agent']) && x.basliklar['accept-language'] === '*' && !x.basliklar.cookie), [...new Set(s.istekler.map(x => x.basliklar['user-agent']))].join());

  const o = new Kisi(path.join(k, 'oyuncu'), { hiz: HIZ });
  await o.katil(davetMetni, 'Ayşe', ['Ayşe']);
  const alimSayisi = async () => (await p(u)).alimlar.length;
  await o.kaydet(o.replik(0).id, 1);
  await kadarF('ilk kayıt', async () => await alimSayisi() === 1);
  denet('oyuncunun kaydı yönetmene bit bit gelir', await (async () => { const q = await p(u), m = q.medya.find(x => x.id === q.alimlar[0].hamMedya); return fs.readFileSync(path.join(k, 'yonetmen/projeler/Bölüm 1', m.konum.yol)).equals(o.ses(o.p.alimlar[0])); })());

  { await u.cagir('noktaKoy', 'Kayıttan önce'); await o.kaydet(o.replik(1).id, 50); await kadarF('ikinci kayıt', async () => (await p(u)).alimlar.length === 2); await u.js('__o = __o.filter(o => o.t === "ses" || o.t === "durum").slice(-2); true');
    await u.cagir('noktayaDon', (await u.k_('noktalar')).find(x => x.ad === 'Kayıttan önce').kimlik); await bekle(300);
    const y = await p(u), uy = await u.js('__o.filter(o => o.t === "uyari").map(o => o.ileti)');
    denet('noktaya dönünce gelen kayıt sayılır ve Tekrarlar’da durur', y.alimlar.length === 2 && !duyulan(y, y.replikler[1].id).length && uy.join() === '1 kayıt bu noktadan sonra gelmişti. Tekrarlar’da duruyor.', JSON.stringify(uy)); }

  let tohum = 1;
  const kapida = async (ad, basla, bitirF) => {
    const n = await alimSayisi();
    await u.js('__o = __o.filter(o => o.t === "ses" || o.t === "durum").slice(-2); true');
    await basla();
    await o.kaydet(o.replik(tohum % 8).id, ++tohum);
    const bekledi = await kadarF(`${ad}: bekler`, async () => { const x = await oda(u); return x?.gelen.bekler || await alimSayisi() > n; });
    const erken = await alimSayisi() > n;
    if (bitirF) { await bekle(500); const e = await alimSayisi(); await bitirF(); denet(`OS17 ${ad} sürerken uygulanmaz`, bekledi && !erken && e === n); await kadarF(`${ad}: sonra`, async () => (await p(u)).alimlar.some(a => a.paket !== null && a.paket !== undefined) && [...[...s.odalar.values()][0].dosyalar.values()].filter(d => d.tur === 'donus').every(d => d.hal === 'alindi')); }
    else {
      await kadarF(`${ad}: sonra`, async () => await alimSayisi() > n, 90_000);
      const l = await u.js(`__o.map(o => o.t === "durum" ? o.durum.proje.alimlar.length : o.t === "__bitti" || ((o.t === "aktar" || o.t === "guzel") && o.bitti) ? "bitti" : null).filter(x => x !== null)`);
      denet(`OS17 ${ad} sürerken uygulanmaz, bitince uygulanır`, !erken && l.indexOf('bitti') >= 0 && l.findIndex(x => x > n) > l.indexOf('bitti'), `erken ${erken}, ${l.slice(0, 12).join()}`);
    }
  };
  const r0 = o.replik(7), sonra = async () => { await u.cagir('kayitDur'); };
  await kapida('kayıt', () => u.cagir('kayitBasla', r0.id, r0.giris, 0), sonra);
  await kapida('geri sayım', () => u.cagir('kayitBasla', r0.id, r0.giris, 10), sonra);
  await kapida('prova', () => u.cagir('provaBasla', r0.id, r0.giris, 0, null, false, true), () => u.cagir('dur'));
  const uzun = wavYaz('uzun', konusma(900, { gurultu: 0.004 }));
  fs.writeFileSync(u.dosyaKancasi, uzun);
  await kapida('ekleme', () => u.js('window.__e = resona.dosyaEkle("ses").then(y => { __o.push({ t: "__bitti", y }); }); true'));
  denet('ekleme başarılı', await u.js('__o.find(o => o.t === "__bitti").y.tamam'));
  const klip = (await p(u)).klipler.find(x => x.ad === 'uzun').id;
  await kapida('güzelleştirme', () => u.cagir('guzellestir', [klip], { dertler: ['roket'], guc: 50, duzey: true }));
  fs.writeFileSync(u.kaydetKancasi, path.join(k, 'cikti.wav'));
  await kapida('aktarma', () => u.cagir('wavAktar', 32));

  const sure = async () => { const t = await u.js(`(async () => { const t = performance.now(), y = await resona.kayitBasla(${JSON.stringify(r0.id)}, ${r0.giris}, 0); return { ms: performance.now() - t, y }; })()`); if (!t.y.tamam) throw new Error(`kayitBasla: ${t.y.kod} ${t.y.ileti}`); return t.ms; };
  const bos = [], dolu = []; let kesilen = 0;
  for (let i = 0; i < 5; i++) { bos.push(await sure()); await bekle(300); await sonra(); await bekle(400); }
  for (let i = 0; i < 10; i++) {
    const n = (await p(u)).alimlar.filter(a => a.paket).length, once = s.istekler.length;
    await o.kaydet(o.replik(i % 6).id, ++tohum, 300 * O);
    await kadarF('indirme sürdü', async () => { const x = s.istekler.slice(once).filter(q => q.yontem === 'GET' && /parca/.test(q.yol)); return x.length >= 7 && x.every(q => q.durum === 200); });
    await bekle(i * 40);
    dolu.push(await sure());
    const simdi = (await p(u)).alimlar.filter(a => a.paket).length;
    if (simdi === n) kesilen++;
    await bekle(500);
    if ((await p(u)).alimlar.filter(a => a.paket).length !== simdi) denet('OS18 kayıt sırasında birleşmez', false);
    await sonra();
    await kadarF('sonra uygulandı', async () => (await p(u)).alimlar.filter(a => a.paket).length === n + 1);
  }
  denet('OS18 birleştirme sürerken kayıt başlar, paket sonra tam gelir', kesilen >= 3, `${kesilen}/10 birleşme kayıt için kesildi`);
  denet('yolVer 2 saniyeyi aşmaz', Math.max(...dolu) < 2000 + Math.max(...bos), `boşta ${siralama(bos).map(Math.round)} ms, birleşirken ${siralama(dolu).map(Math.round)} ms`);
  denet('kayıtlar bir kez gelir', (q => q.alimlar.filter(a => a.paket).length === o.p.alimlar.length)(await p(u)), `${o.p.alimlar.length}`);

  const boyVideo = fs.statSync(film).size, videoNo = [...[...s.odalar.values()][0].dosyalar.values()].find(d => d.tur === 'video').dosya, vSure = [];
  for (const [i, gecikme] of [0, 100, 250, 500, 900].entries()) {
    const v = await ac(`oyuncu${i}`); acilan.push(v);
    const { davet } = await v.cagir('odaDavetOku', null), kt = await v.cagir('odaKatil', davet, `Oyuncu ${i}`), once = s.istekler.length;
    if (!i) denet('katılma projeyi açmaz, karakterleri verir', (await v.durum())?.proje == null && kt.proje === 'Bölüm 1' && kt.karakterler.map(x => [x.ad, x.replik]).join() === 'Ayşe,8' && !kt.secili.length, JSON.stringify([kt.proje, kt.karakterler.map(x => [x.ad, x.replik]), kt.secili]));
    const hazirdi = await v.js(`(async () => { __o = __o.filter(o => o.t !== 'durum'); const y = await resona.odaBasla(${JSON.stringify(kt.karakterler.map(x => x.id))}); return y.tamam && __o.filter(o => o.t === 'durum').at(-1)?.durum.proje?.replikler.length; })()`);
    if (!i) denet('odaBasla yanıtından önce projenin durumu gelir', hazirdi === 8, String(hazirdi));
    const q = await kadarF('proje', async () => (await v.durum())?.proje); await v.hazir();
    const parcalar = () => s.istekler.slice(once).filter(x => x.yontem === 'GET' && x.yol.includes(`${videoNo}/parca`) && x.durum === 200).length, hepsi = Math.ceil(boyVideo / (8 * 2 ** 20 - 16));
    await kadarF('video indi', async () => parcalar() >= hepsi, 60_000);
    await bekle(gecikme);
    const t = await v.js(`(async () => { const t = performance.now(), y = await resona.kayitBasla(${JSON.stringify(q.replikler[i].id)}, ${q.replikler[i].giris}, 0); return { ms: performance.now() - t, y }; })()`);
    vSure.push(t.ms); if (!t.y.tamam) throw new Error(t.y.ileti);
    const vardi = (await p(v)).videolar.length;
    await bekle(700);
    const ayni = (await p(v)).videolar.length === vardi;
    await v.cagir('kayitDur');
    const w = await kadarF('video projede', async () => { const z = await p(v); return z.videolar.length && z.alimlar.length ? z : null; }, 60_000);
    denet(`OS18 video işlenirken kayıt (${gecikme} ms): video tam, yeniden inmez`, ayni && parcalar() === hepsi && sha(path.join(v.k, 'projeler/Bölüm 1', w.medya.find(m => m.tur === 'video').konum.yol)) === sha(film) && !!I.ozgunSes(w), `${vardi ? 'önce bitmişti' : 'yarıda kesildi'}, ${parcalar()}/${hepsi} parça, ${Math.round(t.ms)} ms, ${Math.round(boyVideo / 1e6)} MB`);
    await kadarF('artık yok', async () => !fs.readdirSync(path.join(v.k, 'projeler/Bölüm 1/medya')).some(a => a.startsWith('.oda-')));
    if (i < 4) { await kadarF('kaydı gitti', async () => (await oda(v)).giden.sayi === 0); await v.kapat(); }
    else {
      await v.kadar('__o.filter(o => o.t === "ses").at(-1).ses.hazir');
      await v.cagir('cal', 0, null);
      const rr = (await p(u)).replikler[6]; await u.cagir('uygula', I.replikDegistir(await p(u), rr.id, { metin: 'Çalarken değişen' }));
      await kadarF('paket indi', async () => s.istekler.slice(-3).some(x => /parca/.test(x.yol) && x.yontem === 'GET')); await bekle(1200);
      denet('OS17 oyuncuda çalarken metin değişmez', (await p(v)).replikler[6].metin === 'Söz 7');
      await v.cagir('dur'); await kadarF('metin geldi', async () => (await p(v)).replikler[6].metin === 'Çalarken değişen');
      denet('OS17 çalma durunca metin gelir', true);

      const d = davetOku(davetMetni, true), hexler = [d.odaSirri.toString('hex'), d.katilma.toString('hex'), KURMA, ...new Set(s.istekler.map(x => /^Resona [0-9a-f]{32}\.([0-9a-f]{64})$/.exec(x.basliklar.authorization ?? '')?.[1]).filter(Boolean))], igneler = hexler.flatMap(h => { const b = Buffer.from(h, 'hex'), l = [h, b.toString('base64').replace(/=+$/, ''), b.toString('base64url')]; return [b, ...l.map(x => Buffer.from(x)), ...l.map(x => Buffer.from(x, 'utf16le'))]; });
      const bulunan = []; let dosyaSayisi = 0;
      for (const w2 of [u, v]) { fs.writeFileSync(w2.kaydetKancasi, path.join(w2.k, 'el.resonapaket')); await w2.cagir(w2 === u ? 'gidisPaketi' : 'donusPaketi', w2 === u ? { kisi: 'A', karakterler: [], video: false } : { kisi: 'A', hepsi: true }); await kadarF('elle paket', async () => fs.existsSync(path.join(w2.k, 'el.resonapaket')), 60_000); }
      const gez = d_ => { for (const e of fs.readdirSync(d_, { withFileTypes: true })) { const f = path.join(d_, e.name); if (e.isDirectory()) { gez(f); continue; } let b; try { b = fs.readFileSync(f); } catch { continue; } dosyaSayisi++; if (igneler.some(x => b.includes(x))) bulunan.push(path.relative(k, f)); } };
      for (const x of ['yonetmen', 'oyuncu4']) gez(path.join(k, x));
      for (const w2 of [u, v]) { const b = Buffer.from(w2.cikti + JSON.stringify(await w2.js('__o')) + w2.konsol.join()); if (igneler.some(x => b.includes(x))) bulunan.push('olay ya da günlük'); }
      denet('OS22 sırlar hiçbir dosyada, olayda ve günlükte düz yazılmaz', !bulunan.length && dosyaSayisi > 40 && hexler.length >= 5, `${dosyaSayisi} dosya, ${hexler.length} sır ${bulunan.join()}`);
      denet('sırlar diskte şifreli durur', fs.readdirSync(path.join(k, 'yonetmen/veri/oda')).filter(a => a.length === 32).every(a => typeof JSON.parse(fs.readFileSync(path.join(k, 'yonetmen/veri/oda', a, 'oda.json'), 'utf8')).sifreli === 'string'));

      await v.cagir('kayitBasla', w.replikler[5].id, w.replikler[5].giris, 0); await bekle(1000); await v.cagir('kayitDur'); await kadarF('kayıt', async () => (await p(v)).alimlar.length === 2);
      fs.writeFileSync(v.soruKancasi, '2'); denet('kapanışta geri dön kapatmaz', (await v.k_('projeKapat')).kod === 'vazgecildi' && !!(await v.durum()).proje, (await oda(v)).giden.sayi + ' bekleyen');
    }
  }
  denet('video işlenirken kayda başlama 2 saniyeyi aşmaz', Math.max(...vSure) < 2500, `${vSure.map(Math.round)} ms`);

  const v = acilan.at(-1), kay = path.join(v.k, 'projeler/Bölüm 1'), kopya = path.join(v.k, 'projeler/Kopya');
  { const x = (await p(v)).replikler[7], once = donusSayisi(); await v.cagir('kayitBasla', x.id, x.giris, 0); await bekle(900); const t = Date.now(); fs.writeFileSync(v.soruKancasi, '0'); await v.cagir('projeKapat');
    denet('kayıt sürerken "Gönder, sonra kapat": kayıt durur, son kayıt da gider', donusSayisi() >= once + 1 && Date.now() - t < 2400, `${Date.now() - t} ms, ${once} → ${donusSayisi()}`); await v.cagir('projeAc', (await v.cagir('sonProjeler'))[0].kimlik); await kadarF('bağlandı', async () => (await oda(v))?.baglanti === 'bagli'); }
  { const x = (await p(v)).replikler[3], n = (await p(v)).alimlar.length; await kadarF('mikrofon', async () => (await v.k_('kayitBasla', x.id, x.giris, 0)).tamam); await bekle(900); await v.cagir('kayitDur'); s.boz({ ne: 'gecik', ms: 1800 }, { yontem: 'PUT', yol: /dosya/ });
    await v.js('window.__kapat = resona.projeKapat(); true'); await bekle(500); const acikti = !!(await v.durum()).proje, l = []; for (const c of [['kayitBasla', x.id, x.giris, 0], ['provaBasla', x.id, x.giris, 0, null, false, false], ['wavAktar', 32]]) l.push(await v.k_(...c));
    const y = await v.js('window.__kapat'); denet('gönderip kapatırken kayıt, prova ve aktarma başlamaz', acikti && y.tamam && l.every(z => z.kod === 'mesgul' && z.ileti.startsWith('Proje kapanıyor.')), JSON.stringify(l.map(z => z.kod ?? 'başladı')));
    s.duzelt(); await v.cagir('projeAc', (await v.cagir('sonProjeler'))[0].kimlik); const q = await p(v); denet('kapanırken kayıt yarım kalmaz, açılınca kayıt başlar', q.alimlar.length === n + 1 && q.medya.every(m => !m.kayit?.yarim)); await kadarF('bağlandı', async () => (await oda(v))?.baglanti === 'bagli'); }
  { const x = (await p(v)).replikler[4]; await kadarF('mikrofon', async () => (await v.k_('kayitBasla', x.id, x.giris, 0)).tamam); await bekle(900); await v.cagir('kayitDur'); }
  fs.writeFileSync(v.soruKancasi, '1'); await v.cagir('projeKapat');
  const l = await v.cagir('sonProjeler');
  denet('proje listesinde gitmeyen sayısı durur', l.length === 1 && (l[0].gitmeyen === undefined || l[0].gitmeyen === 1), String(l[0].gitmeyen));
  fs.cpSync(kay, kopya, { recursive: true });
  await v.js('__o = []; true'); await v.cagir('projeAc', (await v.cagir('sonProjeler')).find(x => x.kimlik !== l[0].kimlik).kimlik); await bekle(700);
  denet('OS22 kopyalanan proje bağlanmaz', await v.js('__o.filter(o => o.t === "oda").every(o => o.oda === null)'));
  await v.cagir('projeKapat'); await v.cagir('projeAc', l[0].kimlik); await kadarF('yeniden bağlandı', async () => (await oda(v))?.baglanti === 'bagli');
  await v.js('location.reload(); true').catch(() => {}); await bekle(500); await v.kadar('!!window.resona && document.readyState === "complete"');
  await kadarF('kalan kayıt geldi', async () => [...[...s.odalar.values()][0].dosyalar.values()].filter(d => d.tur === 'donus' && d.sira !== null).every(d => d.hal === 'alindi'));
  await u.cagir('odaKapat'); await kadarF('kapandı', async () => (await oda(u)).neden === 'kapandi');
  denet('oda kapanınca sunucu boşalır, proje durur', s.odalar.size === 0 && (await p(u)).alimlar.length > 10);
  await u.cagir('odaAyril'); denet('bitmiş odanın bağı kalkar', await oda(u) === null && fs.readdirSync(path.join(k, 'yonetmen/veri/oda')).join() === 'sunucu.json');
  await o.kapat();
} catch (e) { denet('akış', false, e.stack + '\n' + acilan.map(x => x.cikti.slice(-1500)).join('\n---\n')); }
for (const x of acilan) await x.kapat();
await s.dur();
bitir(); process.exit();