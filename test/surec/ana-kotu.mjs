import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, Uygulama } from './ana-ortak.mjs';

const k = klasorAc('kotu'), y = a => path.join(k, a), KOKU = path.join(k, 'projeler'), O = 48000;
const ff = (...a) => { const s = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { encoding: 'utf8', windowsHide: true }); if (s.status !== 0) throw new Error(s.stderr); };
const boy = d => fs.readdirSync(d, { withFileTypes: true, recursive: true }).filter(e => e.isFile()).reduce((n, e) => n + fs.statSync(path.join(e.parentPath, e.name)).size, 0);
let u = await Uygulama.ac(k);
try {
  await u.cagir('yeniProje', 'A'); await u.hazir(); const A = path.join(KOKU, 'A');
  ff('-f', 'lavfi', '-i', 'testsrc2=size=64x64:rate=25:duration=1', '-itsoffset', '0.5', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', y('bosluk.mp4'));
  { const b = fs.readFileSync(y('bosluk.mp4')), birim = b.readUInt32BE(b.indexOf('mvhd', 0, 'latin1') + 16); let n = -1, yama = 0; while ((n = b.indexOf('elst', n + 1, 'latin1')) >= 0) if (b.readInt32BE(n + 16) === -1) { b.writeUInt32BE(3000 * birim, n + 12); yama++; } fs.writeFileSync(y('bosluk.mp4'), b); denet('örnek hazır', yama === 1); }
  const once = boy(A); let s = await u.birak(y('bosluk.mp4')), p = (await u.durum()).proje;
  denet('B32: 3000 sn boşluk diske yazılmaz, klibin yeri olur', s.tamam && boy(A) - once < 2e6 && Math.abs(p.klipler.at(-1).bas - 3000 * O) < O, `${boy(A) - once} bayt, klip ${p.klipler.at(-1).bas / O} sn`);
  await u.cagir('geriAl'); for (const [ad, sn] of [['uzun', 30], ['kisa', 1]]) { ff('-f', 'lavfi', '-i', `testsrc2=size=64x64:rate=25:duration=${sn}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', y(`${ad}.mp4`)); await u.birak(y(`${ad}.mp4`)); }
  await u.js('__o = __o.filter(o => o.t !== "saat"); true'); await u.cagir('cal', 0); await u.kadar('__o.some(o => o.t === "saat" && o.caliyor)'); await u.kadar('__o.some(o => o.t === "saat" && !o.caliyor)', 5000);
  { const v = (await u.durum()).proje.videolar, d = (await u.olaylar('saat')).at(-1).konum; denet('B66: çalma görünen videonun sonunda durur', v.length === 2 && d < 1.3 * O, `${(d / O).toFixed(2)} sn`); }
  fs.writeFileSync(y('a.srt'), '1\r\n00:00:01,000 --> 00:00:02,000\r\nAyşe: Bir.\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,000\r\nAli: İki.\r\n');
  fs.writeFileSync(y('b.srt'), '1\r\n00:00:01,000 --> 00:00:02,000\r\nAyşe: Bir.\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,000\r\nAli: İki.\r\n\r\n3\r\n00:00:07,000 --> 00:00:08,000\r\nAli: Üç.\r\n');
  await u.birak(y('a.srt')); const altyazi = () => fs.readdirSync(path.join(A, 'medya', 'altyazi')).length, a1 = altyazi();
  await u.js('__o = __o.filter(o => o.t !== "uyari"); true'); s = await u.birak(y('a.srt'));
  denet('B22: aynı altyazı ikinci kez replik çiftlemez, söylenir', s.tamam && (await u.durum()).proje.replikler.length === 2 && altyazi() === a1 && (await u.olaylar('uyari')).length === 1, (await u.olaylar('uyari')).map(o => o.ileti).join());
  await u.js('__o = __o.filter(o => o.t !== "uyari"); true'); await u.birak(y('b.srt'));
  denet('B22: yalnız yeni satır eklenir', (await u.durum()).proje.replikler.length === 3, (await u.olaylar('uyari')).map(o => o.ileti).join());
  const dis = y('disarisi'), kay = path.join(A, 'medya', 'kayit'); fs.mkdirSync(dis); fs.rmdirSync(kay); fs.symlinkSync(dis, kay, 'junction');
  s = await u.k_('kayitBasla', null, 0, 0, null);
  denet('B33: yönlendirilmiş klasöre kayıt başlamaz, dışarıya yazılmaz', s.kod === 'bag' && !fs.readdirSync(dis).length, s.ileti); fs.rmdirSync(kay); fs.mkdirSync(kay);
  denet('klasör düzelince kayıt başlar', (await u.k_('kayitBasla', null, 0, 0, null)).tamam); await bekle(600); await u.cagir('kayitDur');
  await u.cagir('projeKapat');
  const l1 = await u.k_('sonProjeler'), oz = JSON.parse(fs.readFileSync(path.join(A, 'onbellek', 'ozet.json'), 'utf8'));
  denet('B08: kapanan projenin özeti yazılır, liste ondan okunur', l1[0].ad === 'A' && l1[0].replik === oz.o.replik && l1[0].replik === 4 && !JSON.stringify(oz).includes(k.replaceAll('\\', '\\\\')), JSON.stringify(l1[0]));
  for (const [ad, n] of [['Kotu', 1500], ['Dev', 0]]) { const d = path.join(KOKU, ad); fs.cpSync(A, d, { recursive: true }); fs.rmSync(path.join(d, 'onbellek'), { recursive: true }); const g = fs.readdirSync(path.join(d, 'islem'))[0], v = fs.readFileSync(path.join(d, 'islem', g)); for (let i = 0; i < n; i++) fs.writeFileSync(path.join(d, 'islem', `${String(i + 100).padStart(6, '0')}-${String(i).padStart(32, '0')}.gunluk`), v); if (!n) fs.writeFileSync(path.join(d, 'nesil', `000999-${'0'.repeat(32)}.json`), Buffer.alloc(40e6, 32)); }
  const t0 = performance.now(), l2 = await u.k_('sonProjeler'), ms = Math.round(performance.now() - t0);
  denet('B08: 1500 günlüklü ve 40 MB nesilli klasörler listeyi dondurmaz, adıyla görünür', ms < 1500 && l2.length === 3 && l2.some(x => x.ad === 'Kotu') && l2.some(x => x.ad === 'Dev'), `${ms} ms`);
  await u.cagir('projeAc', l1[0].kimlik); ff('-f', 'lavfi', '-i', 'anoisesrc=r=48000:d=1800:a=0.2', '-c:a', 'libmp3lame', '-b:a', '128k', y('uzun.mp3'));
  const dosyalar = () => ['islenmis', 'ice-alinan'].flatMap(d => fs.readdirSync(path.join(A, 'medya', d))), eskiler = new Set(dosyalar());
  fs.writeFileSync(u.dosyaKancasi, y('uzun.mp3')); u.js('resona.dosyaEkle("ses")').catch(() => {}); await bekle(1200); const t1 = Date.now(); await u.kapat();
  const art = dosyalar().filter(x => !eskiler.has(x));
  denet('B32: dosya eklenirken program hemen kapanır, yarım dosya kalmaz', Date.now() - t1 < 6000 && !u.zorla && !art.length, `${Date.now() - t1} ms ${art.join()}`);
} catch (e) { denet('akış', false, `${e.stack}\n--- ana süreç\n${u.cikti.slice(-3000)}`); } finally { await u.kapat(); }
if (/Yakalanmayan|TypeError|ReferenceError|IPC hatası/.test(u.cikti)) denet('ana süreç günlüğü temiz', false, u.cikti.slice(-3000));

registerHooks({ resolve: (s, b, n) => s === 'electron' ? { url: 'data:text/javascript,export const ipcMain={},BrowserWindow={},session={},protocol={},net={},app={},powerSaveBlocker={};', shortCircuit: true } : n(s, b) });
{
  const { Oturum } = await import('../../src/ana/oturum.ts'), { izEkle } = await import('../../src/cekirdek/islemler.ts'), olay = [];
  const o = Oturum.yeni(y('disk'), 'D', { mainKlasor: '', yedek: null, yay: x => olay.push(x), miks: () => {} }), asil = fs.fsyncSync; let dolu = true, deneme = 0;
  fs.fsyncSync = fd => { if (dolu) { deneme++; throw Object.assign(new Error('dolu'), { code: 'ENOSPC' }); } return asil(fd); };
  await o.islemUygula(izEkle(o.proje, 'X')); const d0 = o.durum().diskte, n0 = deneme; await bekle(3300); const denendi = deneme > n0; dolu = false; await bekle(3300);
  denet('B31: disk dolunca denenir, yer açılınca kendiliğinden yazılır ve duyurulur', !d0 && denendi && o.durum().diskte && olay.filter(x => x.t === 'durum').at(-1).durum.diskte && olay.some(x => x.t === 'uyari' && /diske yazıldı/.test(x.ileti)));
  fs.fsyncSync = asil; await o.kapat();
}
bitir();
