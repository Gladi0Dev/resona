import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { ff, Kullanici, sha, srtUret } from './kullanici.mjs';

const k = klasorAc('sesx'), y = a => path.join(k, a), P = y('projeler/Şimşek & Çığ'), A = path.join(P, 'Audition');
ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25:d=8', '-f', 'lavfi', '-i', 'sine=f=300:r=48000:d=8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', y('film.mp4'));
const u = await Kullanici.ac(k, { en: 1366, boy: 768 }), sonuc = () => u.js('document.querySelector(".aktarAlt .sonuc")?.textContent ?? ""'), resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `sesx-${ad}.png`)) : null;
const hepsi = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? hepsi(path.join(d, e.name)) : [path.join(d, e.name)]), ham = () => hepsi(path.join(P, 'medya')).sort().map(f => [f, sha(f)]);
try {
  await u.cagir('yeniProje', 'Şimşek & Çığ'); await u.dosyaEkle('video', y('film.mp4')); await u.dosyaEkle('srt', srtUret(k, [[2, 3, 'Ayşe: Gel.'], [5, 6, 'Can: Olmaz.']])); await u.hazir(); await bekle(400);
  await u.tikla('.replik'); await u.kaydet(900); const once = ham(), surum = (await u.durum()).surum, p = await u.p();
  await u.tikla(/^4Dışa aktar$/); await bekle(300); await u.tikla('input[value="sesx"]'); await bekle(150); await resim('sec');
  denet('seçim pencereye sığar', await u.js('(() => { const r = document.querySelector("dialog[open]").getBoundingClientRect(), l = [...document.querySelectorAll("dialog[open] .secenek.yan label")].map(e => e.getBoundingClientRect()); return l.length === 4 && r.top >= 0 && r.bottom <= innerHeight && l.every(x => x.left >= r.left && x.right <= r.right); })()'));
  await u.tikla(/^Hazırla$/); await u.kadar('!!document.querySelector(".aktarAlt .sonuc")'); await resim('sonuc');
  denet('hazır olduğu söylenir, klasörü açan düğme gelir', /Şimşek & Çığ\.sesx hazır/.test(await sonuc()) && await u.js('!!document.querySelector(".aktarAlt .sonuc button")'), await sonuc());
  const x = fs.readFileSync(path.join(A, 'Şimşek & Çığ.sesx'), 'utf8'), yollar = [...x.matchAll(/relativePath="([^"]*)"/g)].map(m => m[1].replaceAll('&amp;', '&'));
  denet('dosyaların göreli yolu gerçekten var', yollar.length === 3 && yollar.every(g => fs.existsSync(path.join(A, g))), yollar.join(' '));
  denet('her klip yerinde', p.klipler.every(c => x.includes(`startPoint="${c.bas}"`) && x.includes(`endPoint="${c.bas + c.uzunluk}"`)) && (x.match(/<audioClip /g) ?? []).length === p.klipler.length && x.includes('<videoClip ') && x.includes('Ayşe: Gel.'));
  fs.appendFileSync(path.join(A, 'Şimşek & Çığ.sesx'), '<!-- Audition -->'); await u.tikla(/^Hazırla$/); await u.kadar('/ 2\\.sesx hazır/.test(document.querySelector(".aktarAlt .sonuc")?.textContent ?? "")');
  denet('ikincisi ayrı dosya olur, önceki ezilmez', fs.readFileSync(path.join(A, 'Şimşek & Çığ.sesx'), 'utf8').endsWith('<!-- Audition -->') && fs.readdirSync(A).length === 2, fs.readdirSync(A).join(', '));
  denet('ham dosyalara ve projeye dokunulmaz', JSON.stringify(ham()) === JSON.stringify(once) && (await u.durum()).surum === surum);
  fs.mkdirSync(path.join(A, 'Backup')); fs.writeFileSync(path.join(A, 'Backup', 'a.sesx'), 'x');
  denet('konsolda hata yok', u.konsol.length === 0, u.konsol.join(' | '));
} catch (e) { denet('beklenmeyen hata', false, String(e.stack)); } finally { await u.kapat(); }
const v = await Kullanici.ac(k, { en: 1366, boy: 768 });
try { await v.tikla('.pr'); const p = await v.projede(q => q.klipler.length === 2, 'yeniden açılış'); denet('Audition klasörü varken proje sorunsuz açılır', p.klipler.length === 2 && !(await v.durum()).salt && fs.existsSync(path.join(A, 'Backup', 'a.sesx'))); } catch (e) { denet('yeniden açılış', false, String(e.stack)); } finally { await v.kapat(); }
if (!process.exitCode) fs.rmSync(k, { recursive: true, force: true });
bitir();
