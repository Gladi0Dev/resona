import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Aygit, enc, gunlukOku, hazirla, kurtar, ORAN, ort, ozet, paralel, say, sayacDenetle, sha, sina, uyu, wavOku, yasiyor, yollar } from './yerel-ortak.mjs';

if (process.argv[2] === '--ana') {
  const o = await import('./yerel-ortak.mjs'); const a = new o.Aygit({}, process.argv[3]), y = JSON.parse(process.argv[4]);
  const ac = performance.timeOrigin + (await a.girisAc()).geldi; await a.tamam({ k: 'kayitBasla', ...y }); await a.bekle(x => x.t === 'kayitBasladi');
  process.stdout.write(JSON.stringify({ aygit: a.pid, ac }) + '\n');
  await new Promise(() => {});
}
const TEKRAR = Number(process.argv[2] ?? 40), sec = process.argv[3], t = hazirla('oldur');
const oldur = pid => { try { process.kill(pid, 'SIGKILL'); } catch { } };
const yazicisi = y => gunlukOku(y.gunlukYol)[0].surec;
async function kapanana(pid, ms) { const b = performance.now(); while (yasiyor(pid)) { if (performance.now() - b > ms) return Infinity; await uyu(10); } return performance.now() - b; }
const simdi = () => performance.timeOrigin + performance.now();
function kurtarmaDenetle(y, ac, olum) {
  const k = kurtar(y.yol, y.gunlukYol), s = sayacDenetle(k.f); say(s.hata === 0, `kurtarılanda ${s.hata} hatalı kare`);
  return { eksikMs: Math.max(0, (480 + (olum - ac) / 1000 * ORAN - (s.ilk + s.kare)) / ORAN * 1000), kare: s.kare, k };
}
const artik = [];

const aygitOldur = async i => {
  const k = path.join(t, `a${i}`); fs.mkdirSync(k); const y = yollar(k, i % 2 === 0), a = new Aygit(); const ac = performance.timeOrigin + (await a.girisAc()).geldi; await a.tamam({ k: 'kayitBasla', ...y }); await a.bekle(o => o.t === 'kayitBasladi'); const yz = yazicisi(y);
  await uyu(300 + Math.random() * 1700); const olum = simdi(); oldur(a.pid); await a.cikti;
  const sure = await kapanana(yz, 6000); if (sure === Infinity) { artik.push(yz); oldur(yz); }
  const g = gunlukOku(y.gunlukYol), bit = g.find(x => x.tur === 'bitti'); say(bit && bit.sha256 === sha(y.yol) && bit.neden === 'aygitOldu', 'mühürlenmemiş'); const w = wavOku(y.yol); say(w.f.length === bit.kare && w.dosyaBoy === w.veriBas + w.veriBoy, 'başlık');
  if (y.kopyaYol) say(sha(y.kopyaYol) === bit.sha256, 'kopya farklı');
  return { eksik: kurtarmaDenetle(y, ac, olum).eksikMs, sure };
};
const yaziciOldur = async i => {
  const k = path.join(t, `y${i}`); fs.mkdirSync(k); const y = yollar(k, i % 2 === 0), a = new Aygit(); const ac = performance.timeOrigin + (await a.girisAc()).geldi; await a.tamam({ k: 'kayitBasla', ...y }); await a.bekle(o => o.t === 'kayitBasladi'); const yz = yazicisi(y);
  await uyu(100 + Math.random() * 1500); const olum = simdi(); oldur(yz); await kapanana(yz, 2000);
  const kes = kurtarmaDenetle(y, ac, olum);
  await uyu(200 + Math.random() * 900); await a.tamam({ k: 'kayitDur', kayit: y.kayit }); const bas = a.olaylar.find(o => o.t === 'kayitBasladi').geldi, dur = performance.now();
  const b = await a.bekle(o => o.t === 'kayitBitti', 'kayitBitti', 10000); say(sha(b.yol) === b.sha256 && b.yol !== y.yol, 'SHA'); const s = sayacDenetle(wavOku(b.yol).f); say(s.hata === 0 && s.kare === b.kare && !b.bosluklar.length, `birleşik: ${s.hata} hata`);
  say(Math.abs(b.kare / ORAN * 1000 - (dur - bas)) < 150, `süre farkı ${b.kare / ORAN * 1000 - (dur - bas)}`); if (y.kopyaYol) say(b.kopyaSha256 === b.sha256 && sha(b.kopyaYol) === b.sha256, 'kopya');
  say(a.olaylar.some(o => o.t === 'uyari' && o.kod === 'yaziciYeniden'), 'uyarı'); const tp = a.olaylar.filter(o => o.t === 'kayitIlerledi').flatMap(o => o.tepeler).length; say(tp === Math.floor(b.kare / 256) * 2, `özet ${tp}`);
  say(gunlukOku(y.gunlukYol).at(-1).birlesik === path.basename(b.yol), 'ilk parça kapanmadı');
  const yeni = gunlukOku(path.join(k, 'ana', `${y.kayit}.p2.gunluk.jsonl`))[0].surec; await a.kapat(); if (await kapanana(yeni, 3000) === Infinity) { artik.push(yeni); oldur(yeni); } return { eksik: kes.eksikMs, sure: 0 };
};
const anaOldur = async i => {
  const k = path.join(t, `n${i}`); fs.mkdirSync(k); const y = yollar(k); const { EXE } = await import('./yerel-ortak.mjs');
  const c = spawn(process.execPath, [fileURLToPath(import.meta.url), '--ana', path.join(EXE, 'resona-aygit.exe'), JSON.stringify(y)], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  let b = '', aygit = 0, ac = 0; const hazir = new Promise(r => c.stdout.on('data', d => { b += d; let n; while ((n = b.indexOf('\n')) >= 0) { const o = JSON.parse(b.slice(0, n)); b = b.slice(n + 1); if (o.aygit) { aygit = o.aygit; ac = o.ac; r(); } } }));
  await hazir; const yz = yazicisi(y); await uyu(200 + Math.random() * 1500); const olum = simdi(); oldur(c.pid);
  const sure = await kapanana(aygit, 6000), sure2 = await kapanana(yz, 6000); for (const [p, s] of [[aygit, sure], [yz, sure2]]) if (s === Infinity) { artik.push(p); oldur(p); }
  const bit = gunlukOku(y.gunlukYol).at(-1); say(bit.tur === 'bitti' && bit.neden === 'anaOldu' && bit.sha256 === sha(y.yol), `mühür: ${JSON.stringify(bit)}`);
  return { eksik: kurtarmaDenetle(y, ac, olum).eksikMs, sure: sure + sure2 };
};
const ikisiOldur = async i => {
  const k = path.join(t, `h${i}`); fs.mkdirSync(k); const y = yollar(k), a = new Aygit(); const ac = performance.timeOrigin + (await a.girisAc()).geldi; await a.tamam({ k: 'kayitBasla', ...y }); await a.bekle(o => o.t === 'kayitBasladi'); const yz = yazicisi(y);
  await uyu(300 + Math.random() * 1700); const olum = simdi(); oldur(yz); oldur(a.pid); await a.cikti; await kapanana(yz, 2000);
  const r = kurtarmaDenetle(y, ac, olum); say(!r.k.bitti, 'mühür olmamalıydı'); return { eksik: r.eksikMs, sure: 0 };
};
for (const [ad, f] of [['yazici', yaziciOldur], ['aygit', aygitOldur], ['ana', anaOldur], ['ikisi', ikisiOldur]]) if (!sec || sec === ad || sec === 'hepsi') await sina(`${ad} öldürme × ${TEKRAR}`, async () => {
  const s = await paralel(TEKRAR, 6, async i => { try { return await f(i); } catch (e) { throw new Error(`tekrar ${i}: ${e.message}`); } }); const e = s.map(x => x.eksik), u = s.map(x => x.sure);
  say(Math.max(...e) <= 200, `eksik en çok ${enc(e)} ms`); say(Math.max(...u) <= 2000, `kapanma en çok ${enc(u)} ms`); say(!artik.length, `artık süreç ${artik}`);
  return `eksik ortanca ${ort(e)}, en çok ${enc(e)} ms${Math.max(...u) ? `; kapanma ortanca ${ort(u)}, en çok ${enc(u)} ms` : ''}; artık süreç 0`;
});
ozet();
