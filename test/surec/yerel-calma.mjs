import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Aygit, coz, enc, hazirla, kodla, Motor, ORAN, ozet, paralel, say, sina, uyu, wavOku, yollar } from './yerel-ortak.mjs';
const t = hazirla('calma'); const RAMPA = ORAN / 200;

async function kur(ad, cikis = null) {
  const k = path.join(t, ad); fs.mkdirSync(k); const a = new Aygit(), boru = randomBytes(16).toString('hex'), sir = randomBytes(32).toString('hex');
  const c = await a.tamam({ k: 'cikisAc', id: cikis, kip: 'sahte', oran: ORAN, boru, sir }); say(c.oran === ORAN && c.gecikmeKare > 0, 'cikisAc yanıtı');
  const m = await Motor.baglan(boru, sir); await a.girisAc({ id: 'dongu' }); await uyu(600);
  const y = yollar(k); return { a, m, y, boru, sir, kaydet: () => a.tamam({ k: 'kayitBasla', ...y }), bitir: async () => { await a.tamam({ k: 'kayitDur', kayit: y.kayit }); const b = await a.bekle(o => o.t === 'kayitBitti'); const f = wavOku(b.yol).f; await a.kapat(); return { b, f }; } };
}
function besle(m, nesil, bas, { ufuk = 12000, atla = [], f } = {}) {
  let u = bas; const tik = () => { const g = m.gelen.findLast(x => x.nesil === nesil), hedef = Math.max(g ? g.konum + ufuk : 0, bas + 12480); while (u < hedef) { const n = 480; if (!atla.some(([x, y]) => u >= x && u < y)) m.blok(nesil, u, n, f); u += n; } };
  tik(); const z = setInterval(tik, 5); return () => clearInterval(z);
}
const ilkSes = (f, i = 0) => { while (i < f.length && f[i] === 0) i++; return i; };

const isler = [
  ['doğru konum, 5 ms rampa, açlık 0', async () => {
    const o = await kur('konum'); await o.kaydet(); const dur = besle(o.m, 7, 100000); await o.a.tamam({ k: 'cal', nesil: 7, konum: 100000 }); await o.a.bekle(x => x.t === 'basladi' && x.nesil === 7); await uyu(2500); await o.a.tamam({ k: 'dur' }); dur(); await uyu(200); const { f } = await o.bitir();
    const j = ilkSes(f); let son = j; while (son < f.length && f[son] !== 0) son++; let hata = 0; for (let i = j + RAMPA; i < son - RAMPA; i++) if (f[i] !== kodla(100000 + i - j)) hata++;
    let rampa = 0; for (let i = 0; i < RAMPA; i++) { if (Math.abs(f[j + i] - kodla(100000 + i) * (i + 1) / RAMPA) > 1e-6) rampa++; }
    say(hata === 0 && rampa === 0, `${hata} yanlış kare, ${rampa} rampa hatası`); say(son - j > 2.3 * ORAN, `kısa ${son - j}`); say(ilkSes(f, son) === f.length, 'durduktan sonra ses var');
    const s = o.a.olaylar.filter(x => x.t === 'saat'); say(s.length > 55 && s.every(x => x.aclik === 0 && x.nesil === 7), `saat ${s.length}`); const k = s.map(x => x.duyulan - x.qpc * ORAN / 1e7), sap = Math.max(...k) - Math.min(...k); say(sap <= 2, `saat sapması ${sap}`);
    say(o.m.gelen.every(x => x.kare === 0), 'açlık'); return `${son - j} kare birebir; saat ${s.length} olay, sapma ${sap.toFixed(2)} kare`;
  }],
  ['nesil değişimi', async () => {
    const o = await kur('nesil'); await o.kaydet(); let dur = besle(o.m, 1, 0); await o.a.tamam({ k: 'cal', nesil: 1, konum: 0 }); await o.a.bekle(x => x.t === 'basladi' && x.nesil === 1); await uyu(600);
    dur(); const d2 = besle(o.m, 2, 2000000); await uyu(150); await o.a.tamam({ k: 'cal', nesil: 2, konum: 2000000 }); o.m.aralik(1, 0, 48000); await o.a.bekle(x => x.t === 'basladi' && x.nesil === 2); await uyu(500);
    await o.a.tamam({ k: 'cal', nesil: 3, konum: -4800 }); d2(); const d3 = besle(o.m, 3, -4800, { f: k => kodla(k + 10000) }); await o.a.bekle(x => x.t === 'basladi' && x.nesil === 3); await uyu(500); d3(); const eski = await o.a.komut({ k: 'cal', nesil: 2, konum: 5 }); say(!eski.tamam && eski.kod === 'eskiNesil', 'eski nesil kabul edildi'); await o.a.tamam({ k: 'dur' }); await uyu(100); const { f } = await o.bitir();
    const par = []; for (let i = ilkSes(f); i < f.length; i = ilkSes(f, i)) { let s = i; while (s < f.length && f[s] !== 0) s++; par.push([i, s]); i = s; }
    say(par.length === 3, `${par.length} bölüm`); let hata = 0; [0, 2000000, 5200].forEach((k, n) => { const [i, s] = par[n]; for (let x = i + RAMPA; x < s - RAMPA; x++) if (f[x] !== kodla(k + x - i)) hata++; }); say(hata === 0, `${hata} yanlış kare`); return `3 nesil, ${par.map(([i, s]) => s - i).join('+')} kare birebir`;
  }],
  ['açlık sayımı, konum kaymaz', async () => {
    const o = await kur('aclik'); await o.kaydet(); const dur = besle(o.m, 1, 0, { atla: [[24000, 28800], [48000, 48480]] }); await o.a.tamam({ k: 'cal', nesil: 1, konum: 0 }); await o.a.bekle(x => x.t === 'basladi'); await uyu(1700); await o.a.tamam({ k: 'dur' }); dur(); await uyu(100); const { f } = await o.bitir();
    const j = ilkSes(f); let hata = 0, sifir = 0; for (let k = RAMPA; k < 60000; k++) { const b = k >= 24000 && k < 28800 || k >= 48000 && k < 48480, r = [24000, 48000].some(x => k >= x - RAMPA && k < x) || [28800, 48480].some(x => k >= x && k < x + RAMPA); if (b) { if (f[j + k] === 0) sifir++; else hata++; } else if (!r && f[j + k] !== kodla(k)) hata++; }
    const s = o.a.olaylar.findLast(x => x.t === 'saat').aclik, m = o.m.gelen.reduce((n, x) => n + x.kare, 0); say(hata === 0 && sifir === 5280 && s === 5280 && m === 5280, `hata ${hata}, sıfır ${sifir}, saat ${s}, boru ${m}`); return `5280 kare aç; saat ${s}, boru ${m}; sonrası yerinde`;
  }],
  ['ileriyi yeniden üretme, kazanç, son sınır, motor kopması', async () => {
    const o = await kur('yeniden'); await o.kaydet(); o.m.aralik(1, 0, 60000); await o.a.tamam({ k: 'cal', nesil: 1, konum: 0 }); await o.a.bekle(x => x.t === 'basladi'); await uyu(200); o.m.aralik(1, 24000, 36000, k => -kodla(k)); o.m.blok(1, 36000, 480, k => [NaN, Infinity, 10, -10, 0.25][k % 5]);
    await uyu(700); await o.a.tamam({ k: 'kazanc', eslik: 0.5 }); o.m.s.destroy(); await uyu(200); const m2 = await Motor.baglan(o.boru, o.sir); m2.aralik(1, 60000, 90000); await uyu(700); say(!(await o.a.komut({ k: 'kazanc', eslik: 3 })).tamam, 'aşırı kazanç'); await o.a.tamam({ k: 'dur' }); const { f } = await o.bitir(); const j = ilkSes(f); let hata = 0;
    for (let k = RAMPA; k < 24000; k++) if (f[j + k] !== kodla(k)) hata++; for (let k = 24000; k < 36000; k++) if (f[j + k] !== -kodla(k)) hata++; for (let k = 36000; k < 36480; k++) if (f[j + k] !== [0, 0, 1, -1, 0.25][k % 5]) hata++; for (let k = 58000; k < 70000; k++) if (f[j + k] !== Math.fround(kodla(k) * 0.5)) hata++;
    say(hata === 0, `${hata} yanlış kare`); return 'yeniden üretilen bölüm birebir; NaN/sonsuz 0, 10 -> 1; ×0,5; kopan motor yeniden bağlandı';
  }],
  ...[60, 150, 400].map(ms => [`kayıtta ${ms} ms duraklama: eşlik geri kalmaz`, async () => {
    const o = await kur(`kes${ms}`, `kesinti=2200:${ms}`), dur = besle(o.m, 1, 50000, { ufuk: 96000 }); await o.a.tamam({ k: 'cal', nesil: 1, konum: 50000 }); await o.a.bekle(x => x.t === 'basladi'); await uyu(200); await o.kaydet(); const b = await o.a.bekle(x => x.t === 'kayitBasladi'); await uyu(2600 + ms); dur(); const son = o.a.olaylar.findLast(x => x.t === 'saat'), { f } = await o.bitir();
    const kay = i => coz(f[i]) - i - b.duyulanKonum, bas = kay(4800), sonra = kay(f.length - 4800), uy = o.a.olaylar.filter(x => x.t === 'uyari'), beklenen = Math.max(0, ms - 100); let enGeri = 0; for (let i = 4800; i < f.length - 4800; i += 97) if (coz(f[i + 1]) - coz(f[i]) === 1) enGeri = Math.min(enGeri, kay(i));
    say(Math.abs(bas) <= 48, `baş ${bas}`); say(Math.abs(sonra) <= 48, `kesintiden sonra eşlik ${(sonra / 48).toFixed(1)} ms kaydı`);
    if (beklenen) say(uy.length === 1 && uy[0].kod === 'cikisKesildi' && son.aclik >= (beklenen - 2) * 48 && enGeri < -(beklenen - 2) * 48, `uyarı ${JSON.stringify(uy)}, açlık ${son.aclik}, en geri ${enGeri}`); else say(!uy.length && son.aclik === 0 && enGeri > -48, `gereksiz: ${JSON.stringify(uy)} ${son.aclik} ${enGeri}`);
    const sk = Math.max(...o.a.olaylar.filter(x => x.t === 'saat').slice(-10).map(x => x.duyulan - x.qpc * ORAN / 1e7)) - Math.max(...o.a.olaylar.filter(x => x.t === 'saat').slice(0, 10).map(x => x.duyulan - x.qpc * ORAN / 1e7)); say(Math.abs(sk) <= 48, `saat ${sk} kare kaydı`);
    return `en çok ${(-enGeri / 48).toFixed(1)} ms geriledi, sonunda ${(sonra / 48).toFixed(2)} ms; ${uy[0]?.ileti ?? 'uyarı yok'}`;
  }]),
];
const kos = isler.map(([ad, f]) => () => sina(ad, f));
kos.push(() => sina('duyulanKonum × 30', async () => {
  const s = await paralel(30, 5, async i => {
    const o = await kur(`d${i}`), konum = 1000 + Math.floor(Math.random() * 3e6), bekleyen = i % 3 === 2, dur = besle(o.m, 1, konum);
    await o.a.tamam({ k: 'cal', nesil: 1, konum }); if (!bekleyen) { await o.a.bekle(x => x.t === 'basladi'); await uyu(60 + Math.random() * 900); }
    await o.kaydet(); const b = await o.a.bekle(x => x.t === 'kayitBasladi'); await uyu(700); dur(); const { f } = await o.bitir(); say(b.duyulanKonum !== null, 'null');
    const j = ilkSes(f), n = j + RAMPA + 10, gercek = coz(f[n]) - n; say(coz(f[n + 1000]) - 1000 - n === gercek, 'kayıt kesintili'); return Math.abs(b.duyulanKonum - gercek) / ORAN * 1000;
  }); say(Math.max(...s) <= 1, `hata en çok ${Math.max(...s)} ms`); return `hata en çok ${Math.max(...s).toFixed(3)} ms (10'u çalma başlamadan önce)`;
}));
const sec = process.argv[2]; if (sec) kos.splice(0, kos.length, ...kos.filter((_, i) => i === Number(sec)));
await paralel(kos.length - (sec ? 0 : 1), 4, i => kos[i]()); if (!sec) await kos.at(-1)(); ozet(); process.exit();
