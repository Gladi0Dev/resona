import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, Uygulama, YEREL } from './ana-ortak.mjs';
const k = klasorAc('arayuz-ana'), y = a => path.join(k, a), secenek = { aygit: YEREL };
spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25:duration=20', '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=48000:duration=20', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', y('film.mp4')], { windowsHide: true });
fs.writeFileSync(y('alt.srt'), '1\n00:00:01,000 --> 00:00:02,000\nAyşe: Merhaba.\n\n2\n00:00:04,000 --> 00:00:05,500\nAli: Selam, nasılsın?\n');
let u = await Uygulama.ac(k, secenek);
try {
  await bekle(400); if (process.env.RESIM) await u.resim(y('1-acilis.png'));
  await u.cagir('yeniProje', 'Deneme'); await u.hazir();
  await u.dosyaEkle('video', y('film.mp4')); await u.dosyaEkle('srt', y('alt.srt')); await bekle(800);
  if (process.env.RESIM) await u.resim(y('2-kayit.png'));
  const p = (await u.durum()).proje, r = p.replikler[1];
  denet('görüntü yüklendi', await u.js('(() => { const v = document.querySelector("video"); return !!v && v.videoWidth === 640 && v.muted; })()'));
  await u.cagir('cal', 0); await bekle(1500);
  denet('görüntü çalarken ilerler', await u.js('document.querySelector("video").currentTime > 0.8'), String(await u.js('document.querySelector("video").currentTime')));
  await u.cagir('dur');
  for (const [n, yol] of ['carpi', 'sayfa'].entries()) {
    const r = p.replikler[1 - n];
    await u.cagir('kayitBasla', r.id, r.giris, 0); await u.kadar('__o.some(o => o.t === "kayit" && o.durum === "kayitta")'); await bekle(n ? 1500 : 3000);
    if (process.env.RESIM && !n) await u.resim(y('3-kayitta.png'));
    denet('konsolda hata yok', !u.konsol.length, u.konsol.join('\n'));
    await u.kapat(yol);
    denet(`kayıtta kapanış (${yol}): günlük temiz`, !/Yakalanmayan|IPC hatası|kapatılamadı/.test(u.cikti), u.cikti.split('\n').filter(s => /hata/i.test(s)).join());
    u = await Uygulama.ac(k, secenek);
    await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir(); await bekle(500);
    const d = await u.durum(), a = d.proje.alimlar.at(-1), kl = a && d.proje.klipler.find(x => x.kaynak.belge === a.belge);
    denet(`kayıtta kapanış (${yol}): tekrar kaydedilmiş ve yerinde, kurtarmaya gerek kalmamış`, d.kurtarilan === 0 && d.proje.alimlar.length === n + 1 && a.replik === r.id && kl?.bas === r.giris - 24000, `klip ${kl?.bas}, kurtarılan ${d.kurtarilan}`);
  }
  if (process.env.RESIM) await u.resim(y('4-acildi.png'));
  denet('yeniden açılışta konsolda hata yok', !u.konsol.length, u.konsol.join('\n'));
} catch (e) { denet('akış', false, e.stack + u.cikti.slice(-2000)); } finally { await u.kapat(); }
if (process.env.RESIM) console.log(k);
bitir();
