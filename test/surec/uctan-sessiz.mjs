import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { filmUret, Kullanici, srtUret } from './kullanici.mjs';

const k = klasorAc('uctan-sessiz'), film = filmUret(k, { sure: 12, bipler: [1] }), srt = srtUret(k, [[2, 5, 'Bu cümle kayıt sırasında okunur.']]), kapat = path.join(k, 'mikrofon-sessiz');
fs.writeFileSync(kapat, '');
const u = await Kullanici.ac(k, { en: Number(process.env.EN ?? 1366), boy: Number(process.env.BOY ?? 768), ortam: { SAHTE_SESSIZ: kapat } });
const yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `sessiz-${ad}.png`)) : null;
const yerler = () => u.js('JSON.stringify([".metinA", ".kayitD", ".olcer", ".sagS select", ".hedef"].map(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && [s, Math.round(r.x), Math.round(r.y)]; }))');
try {
  await u.cagir('yeniProje', 'Sessiz'); await u.dosyaEkle('video', film.mp4); await u.dosyaEkle('srt', srt); await u.hazir(); await u.projede(p => p.replikler.length === 1, 'replik');
  await u.kadar('/hiç ses gelmiyor/.test(document.querySelector(".giris .not")?.textContent ?? "")', 6000);
  denet('kayıttan önce mikrofonun sustuğu yazar', /Mikrofon açık ama hiç ses gelmiyor/.test(await yazi('.giris .not')) && !!(await u.js('!!document.querySelector(".giris .not.uyari")')));
  await u.kadar('!document.querySelector(".bilgiY")', 9000); await resim('once'); const sessizYer = await yerler();
  fs.unlinkSync(kapat); await u.kadar('!/hiç ses/.test(document.querySelector(".giris .not").textContent)', 4000); await bekle(100);
  denet('ses gelince uyarı kalkar, hiçbir şey yerinden oynamaz', await yerler() === sessizYer, `${sessizYer} / ${await yerler()}`);
  fs.writeFileSync(kapat, ''); await bekle(3000); denet('konuşma arasındaki kısa sessizlikte uyarmaz', !/hiç ses/.test(await yazi('.giris .not')));
  await u.kadar('/hiç ses/.test(document.querySelector(".giris .not").textContent)', 12000); denet('uzun süre tam sessizse yine söyler', true);
  await u.tikla(/^2Düzelt$/); await u.kadar('!!document.querySelector(".duzeltE") || !document.querySelector(".kayitE")'); await bekle(100); await resim('duzelt'); denet('Giriş paneli görünmeyen ekranda altta yazar', /Mikrofondan hiç ses gelmiyor/.test(await yazi('.oluY'))); await u.tikla(/^1Kayıt yap$/); await bekle(150);
  const n = (await u.p()).alimlar.length;
  await u.tikla('.kayitD'); await u.kadar('/KAYIT/.test(document.querySelector(".kayitYazi")?.textContent ?? "")', 12000); await bekle(1200); await resim('kayitta');
  denet('kayıt sürerken replik satırında ve altta yazar', /hiç ses gelmiyor/.test(await yazi('.metinU')) && /Ses gelmiyor/.test(await yazi('.kayitYazi')), `${await yazi('.metinU')} / ${await yazi('.kayitYazi')}`);
  denet('okunacak metin yerinde durur', /Bu cümle/.test(await yazi('.metinA')));
  await u.kadar('__o.some(o => o.t === "kayit" && o.durum === "kayitta" && o.kare > 48000 * 3)', 15000); await u.tikla('.kayitD'); await u.projede(p => p.alimlar.length === n + 1, 'kayıt'); await bekle(300); await resim('sonra');
  denet('kayıt bitince hangi mikrofonun boş kaydettiği yazar', /“Sahte mikrofon” mikrofonundan hiç ses gelmedi, bu kayıt boş/.test(await u.js('document.body.textContent')));
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-800)}`); await resim('hata'); } finally { await u.kapat(); }
bitir();
