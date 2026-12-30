import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { Depo } from '../../src/cekirdek/depo.ts';
import { bekle, bitir, denet, KOK, klasorAc, PAKET, Uygulama } from './ana-ortak.mjs';
import { ff, sha } from './kullanici.mjs';

const k = klasorAc('uctan-cift-tik'), y = (...a) => path.join(k, ...a), exe = PAKET ?? createRequire(import.meta.url)('electron'), on = PAKET ? [] : [process.env.RESONA_UYG ?? KOK];
const kur = ad => { const d = Depo.olustur(y('baska', ad), ad, 48000), id = d.proje.id; d.kapat(); return { ad, id, dosya: y('baska', ad, `${ad}.resona`) }; };
fs.mkdirSync(y('bozuk', 'nesil'), { recursive: true }); fs.writeFileSync(y('bozuk', 'bozuk.resona'), '{}');
const bozuk = y('bozuk', 'bozuk.resona'), iki = kur('Iki'), uc = kur('Uc'), dort = kur('Dort');
ff('-f', 'lavfi', '-i', 'anoisesrc=r=48000:d=1800:a=0.2', '-c:a', 'libmp3lame', '-b:a', '128k', y('uzun.mp3'));

let u = await Uygulama.ac(k);
const cift = dosya => new Promise((c, r) => { const env = { ...u.env }; delete env.RESONA_CDP; const s = spawn(exe, [...on, dosya], { env, windowsHide: true, stdio: 'ignore' }), z = setTimeout(() => { s.kill(); r(new Error('ikinci süreç kapanmadı')); }, 20000); s.on('exit', kod => { clearTimeout(z); c(kod); }); });
const temiz = () => u.js('(() => { const d = __o.filter(o => o.t === "durum").at(-1); __o = d ? [d] : []; return true; })()'), acik = async () => (await u.durum())?.proje?.id ?? null, ekran = () => u.js('document.body.innerText');
const aktar = async ad => { fs.writeFileSync(u.kaydetKancasi, y(ad)); await temiz(); await u.cagir('wavAktar', 32); }, bitti = () => u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 90000), suruyor = () => u.js('!__o.some(o => o.t === "aktar" && o.bitti)');
const olunca = async (f, ms = 30000) => { for (const s = Date.now(); Date.now() - s < ms; await bekle(50)) if (await f()) return true; return false; };

try {
  await u.cagir('yeniProje', 'Bir'); await u.hazir(); await u.dosyaEkle('ses', y('uzun.mp3'));
  await u.js('window.__d = 0; resona.dinle(o => { if (o.t === "durum" && !o.durum.proje) __d++; }); true');
  const birId = await acik();

  await cift(bozuk); await olunca(async () => /okunamadı/.test(await ekran()), 5000);
  denet('bozuk projeye çift tıklayınca açık proje hiç kapanmaz', await acik() === birId && await u.js('__d') === 0);
  denet('ileti hangi dosyanın açılamadığını ve açık projenin durduğunu söyler', /“bozuk\.resona” açılamadı\. Projenin hiçbir kaydı okunamadı\..*Açık projen/.test(await ekran()), (await ekran()).split('\n').filter(s => /açılamadı|okunamadı/.test(s)).join(' | '));
  await u.cagir('noktaKoy', 'Sınama');

  await aktar('tam.wav'); await bitti(); await temiz();
  fs.writeFileSync(u.soruKancasi, '1'); await aktar('bozukken.wav'); await cift(bozuk); await bekle(300);
  const surdu = await suruyor(), b1 = await bitti();
  denet('bozuk projeye çift tıklamak süren aktarımı kesmez', surdu && b1.dosyaAdi === 'bozukken.wav' && sha(y('bozukken.wav')) === sha(y('tam.wav')) && await acik() === birId, `ileti gelince ${surdu ? 'sürüyordu' : 'bitmişti'}`);

  fs.writeFileSync(u.soruKancasi, '2'); await aktar('geri.wav'); await cift(iki.dosya); await bekle(300);
  const surdu2 = await suruyor(), b2 = await bitti();
  denet('aktarım sürerken “Geri dön” açık projeyi ve aktarımı korur', surdu2 && b2.dosyaAdi === 'geri.wav' && await acik() === birId && await u.js('__d') === 0);
  { let d = null; try { d = Depo.ac(path.dirname(iki.dosya)); } catch { } denet('vazgeçilen proje kilitli kalmaz', d?.salt === null && d.proje.id === iki.id); d?.kapat(); }

  fs.writeFileSync(u.soruKancasi, '0'); await aktar('bitsin.wav'); await cift(iki.dosya); await cift(iki.dosya);
  const surdu3 = await suruyor(); await cift(uc.dosya);
  denet('açılış sürerken gelen istek unutulmaz, son istenen proje açılır', surdu3 && await olunca(async () => await acik() === uc.id), `açık ${await acik() === uc.id ? 'Uc' : await acik() === iki.id ? 'Iki' : 'başka'}`);
  await bekle(700);
  denet('açılış sürerken çift tıklamak hata çıkarmaz', !/zaten açılıyor/.test(await ekran()) && await acik() === uc.id, (await ekran()).split('\n').filter(s => /zaten/.test(s)).join(' | '));
  denet('beklenen aktarım bitti', sha(y('bitsin.wav')) === sha(y('tam.wav')));

  await Promise.all([dort, dort, dort].map(p => cift(p.dosya))); await olunca(async () => await acik() === dort.id); await bekle(500);
  denet('aynı dosyaya sabırsızca çift tıklamak sorunsuz açar', await acik() === dort.id && !/zaten açılıyor|başka bir pencerede/.test(await ekran()));
  await u.cagir('projeKapat'); await u.kadar('!!document.querySelector(".acAd")');
  fs.writeFileSync(u.dosyaKancasi, bozuk);
  const r = await u.k_('projeAc', null);
  denet('“Proje aç” da açılamayan dosyanın adını söyler', r.kod === 'bozuk' && /^“bozuk\.resona” açılamadı\. Projenin hiçbir kaydı okunamadı\. Dosyalar yerinde duruyor\.$/.test(r.ileti), r.ileti);
  denet('sonra sağlam proje açılır', (await u.cagir('projeAc', (await u.k_('sonProjeler')).find(p => p.ad === 'Bir').kimlik), await acik()) === birId);
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));
  const kirli = /Yakalanmayan|TypeError|ReferenceError|IPC hatası/.test(u.cikti);
  denet('ana süreç günlüğü temiz', !kirli, kirli ? u.cikti.slice(-1500) : '');
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-2000)}`); } finally { await u.kapat(); }
bitir();
fs.rmSync(k, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
