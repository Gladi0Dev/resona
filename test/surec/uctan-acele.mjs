import fs from 'node:fs';
import path from 'node:path';
import { bitir, bekle, denet, klasorAc, wavOku, YEREL } from './ana-ortak.mjs';
import { ff, Kullanici, sha } from './kullanici.mjs';
import { solCoz } from './video-ortak.mjs';

const k = klasorAc('acele'), y = a => path.join(k, a), KEZ = 5;
for (let i = 0; i < KEZ; i++) ff('-f', 'lavfi', '-i', `sine=frequency=${300 + i * 90}:sample_rate=48000:duration=1.5`, '-c:a', 'pcm_s24le', y(`s${i}.wav`));
ff('-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=0.12', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', y('uc-kare.mp4'));
const u = await Kullanici.ac(k, { aygit: YEREL });
const temiz = () => u.js('__o = __o.filter(o => o.t !== "aktar"); true'), bitti = () => u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 60000);
const enYuksek = v => { let t = 0; for (const x of v) t = Math.max(t, Math.abs(x)); return t; };
async function ekleVeAl(ses, komut, hedef) {
  fs.writeFileSync(u.dosyaKancasi, ses); fs.writeFileSync(u.kaydetKancasi, hedef); await temiz();
  const r = await u.js(`resona.dosyaEkle('ses').then(a => a.tamam ? resona.${komut} : a)`);
  return r.tamam ? bitti() : r;
}
try {
  const ilk = [], fark = [];
  for (let i = 0; i < KEZ; i++) {
    await u.cagir('yeniProje', `Acele ${i}`);
    const a = await ekleVeAl(y(`s${i}.wav`), 'wavAktar(32)', y(`ilk${i}.wav`));
    ilk.push(a.dosyaAdi && enYuksek(wavOku(y(`ilk${i}.wav`)).v) > 0.05 ? 'sesli' : a.ileti ?? 'sessiz');
    const b = await ekleVeAl(y(`s${(i + 1) % KEZ}.wav`), 'wavAktar(32)', y(`iki${i}.wav`));
    await bekle(400); await u.wavAl(32, y(`sonra${i}.wav`));
    fark.push(b.dosyaAdi && sha(y(`iki${i}.wav`)) === sha(y(`sonra${i}.wav`)) ? 'aynı' : b.ileti ?? 'eski miks');
  }
  denet('yeni projede ses ekler eklemez alınan WAV sesli', ilk.every(x => x === 'sesli'), ilk.join(', '));
  denet('ikinci ses eklenir eklenmez alınan WAV yeni sesi içerir', fark.every(x => x === 'aynı'), fark.join(', '));

  const acilis = [];
  for (let i = 0; i < KEZ; i++) {
    const l = await u.k_('sonProjeler'), id = l.find(p => p.ad === `Acele ${i}`).kimlik; fs.writeFileSync(u.kaydetKancasi, y(`acilis${i}.wav`)); await temiz();
    const r = await u.js(`resona.projeAc(${JSON.stringify(id)}).then(a => a.tamam ? resona.wavAktar(32) : a)`), o = r.tamam ? await bitti() : r;
    acilis.push(o.dosyaAdi && sha(y(`acilis${i}.wav`)) === sha(y(`sonra${i}.wav`)) ? 'aynı' : o.ileti ?? 'farklı');
  }
  denet('proje açılır açılmaz WAV alınır', acilis.every(x => x === 'aynı'), acilis.join(', '));

  const video = [];
  for (let i = 0; i < KEZ; i++) {
    await u.cagir('yeniProje', `Video ${i}`); await u.dosyaEkle('video', y('uc-kare.mp4'));
    const o = await ekleVeAl(y(`s${i}.wav`), 'videoAktar()', y(`v${i}.mp4`));
    video.push(o.dosyaAdi && enYuksek(solCoz(y(`v${i}.mp4`))) > 0.03 ? 'sesli' : o.ileti ?? 'sessiz');
  }
  denet('ses ekler eklemez alınan video sesli', video.every(x => x === 'sesli'), video.join(', '));
  denet('konsolda hata yok', !u.konsol.length, u.konsol.join(' | '));
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-1500)}`); }
await u.kapat(); bitir();
if (!process.exitCode) fs.rmSync(k, { recursive: true, force: true, maxRetries: 3 });
