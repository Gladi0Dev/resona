import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as O from './yerel-ortak.mjs';
const { Aygit, hazirla, Motor, ORAN, ozet, paralel, say, sayacDenetle, sha, sina, uyu, wavOku, yollar } = O;

if (process.argv[2] === '--yabanci') {
  const a = new Aygit({}, process.argv[3]), boru = randomBytes(16).toString('hex'), sir = randomBytes(32).toString('hex'); await a.tamam({ k: 'cikisAc', id: null, kip: 'sahte', oran: ORAN, boru, sir });
  process.stdout.write(JSON.stringify({ boru, sir, pid: a.pid }) + '\n'); process.stdin.on('end', () => a.kapat().then(() => process.exit(0))).resume(); await new Promise(() => {});
}
const t = hazirla('bozuk');
const cer = (g, boy = Buffer.from(g).length) => { const h = Buffer.alloc(4); h.writeUInt32LE(boy >>> 0); return Buffer.concat([h, Buffer.from(g)]); };
const DUZGUN = [0, 3];
const sureli = async (a, ms = 2500) => { const b = performance.now(), r = await Promise.race([a.cikti, uyu(ms).then(() => null)]); if (!r) { a.c.kill('SIGKILL'); throw new Error('kapanmadı'); } return { ...r, ms: performance.now() - b }; };

const kotu = {
  'dev uzunluk': cer('{}', 0xffffffff), '64 KB + 1': cer('{}', 65537), 'sıfır uzunluk': cer(''), 'JSON değil': cer('selam dünya'), 'nesne değil': cer('[1,2]'), 'no yok': cer('{"k":"listele"}'), 'no kesirli': cer('{"no":1.5,"k":"dur"}'), 'k yok': cer('{"no":1}'),
  'bozuk UTF-8': cer(Buffer.from([0x7b, 0x22, 0xff, 0xfe, 0x22, 0x3a, 0x31, 0x7d])), 'derin iç içe': cer('{"no":1,"k":"dur","x":' + '['.repeat(5000) + ']'.repeat(5000) + '}'), 'yinelenen anahtar': cer('{"no":1,"no":2,"k":"dur"}'), 'artık bayt': cer('{"no":1,"k":"dur"}}'), 'yarım çerçeve': cer('{"no"', 500), 'sonsuz sayı': cer('{"no":1e999,"k":"dur"}'),
};
await sina(`bozuk stdin × ${Object.keys(kotu).length}`, async () => { const s = await paralel(Object.keys(kotu).length, 6, async i => { const [ad, b] = Object.entries(kotu)[i], a = new Aygit(); a.ham(b); if (ad === 'yarım çerçeve') a.c.stdin.end(); const r = await sureli(a); say(r.kod === (ad === 'yarım çerçeve' ? 0 : 3), `${ad}: kod ${r.kod}`); return r.ms; }); return `hepsi kendiliğinden kapandı, en geç ${Math.max(...s).toFixed(0)} ms`; });
await sina('rastgele stdin × 60', async () => { const say2 = {}; await paralel(60, 6, async i => {
  const a = new Aygit(); if (i % 2) a.ham(randomBytes(randomInt(1, 5000))); else { const g = Buffer.from(JSON.stringify({ no: 1, k: 'girisAc', id: null, kip: 'sahte', oran: ORAN, kanallar: [0] })); for (let n = randomInt(1, 6); n--;) g[randomInt(g.length)] = randomInt(256); a.ham(cer(g)); }
  await uyu(30); a.c.stdin.end(); const r = await sureli(a); say(DUZGUN.includes(r.kod), `kod ${r.kod}`); say2[r.kod] = (say2[r.kod] ?? 0) + 1; }); return `çıkış kodları ${JSON.stringify(say2)}`; });
await sina('kayıt sürerken bozuk çerçeve: mühürlenir', async () => { const a = new Aygit(), y = yollar(path.join(t, '.')); await a.girisAc(); await a.tamam({ k: 'kayitBasla', ...y }); await a.bekle(o => o.t === 'kayitBasladi'); await uyu(400); a.ham(cer('{}', 0x7fffffff)); const b = await a.bekle(o => o.t === 'kayitBitti'); const r = await sureli(a); say(r.kod === 3 && sha(b.yol) === b.sha256 && sayacDenetle(wavOku(b.yol).f).hata === 0, `kod ${r.kod}`); return `${b.kare} kare, kod 3`; });
await sina('geçersiz ama düzgün komutlar: ret, süreç yaşar', async () => {
  const a = new Aygit(), g = { id: null, kip: 'sahte', oran: ORAN }, k = [{ k: 'olmayan' }, { k: 'girisAc', ...g, kanallar: [] }, { k: 'girisAc', ...g, kanallar: [-1] }, { k: 'girisAc', ...g, kanallar: Array(9).fill(0) }, { k: 'girisAc', ...g, oran: 12345, kanallar: [0] }, { k: 'girisAc', ...g, kip: 'asio', kanallar: [0] }, { k: 'girisAc', ...g, kip: 'paylasimli', id: 'olmayan-aygit', kanallar: [0] },
    { k: 'cikisAc', ...g, boru: 'kısa', sir: '00' }, { k: 'cikisAc', ...g, boru: '..\\'.padEnd(32, 'a'), sir: 'a'.repeat(64) }, { k: 'kayitBasla', ...yollar(path.join(t, '.')) }, { k: 'kayitDur', kayit: 'x' }, { k: 'cal', nesil: 1, konum: 0 }, { k: 'cal', nesil: -1, konum: 1e300 }, { k: 'kazanc', eslik: -1 }];
  for (const x of k) { const y = await a.komut(x); say(!y.tamam && y.kod && y.ileti, `kabul edildi: ${JSON.stringify(x)}`); } say((await a.komut({ k: 'dur' })).tamam, 'yaşamıyor'); const r = await a.kapat(); return `${k.length} ret, kod ${r.kod}`;
});
await sina('bozuk boru', async () => {
  const a = new Aygit(), boru = randomBytes(16).toString('hex'), sir = randomBytes(32).toString('hex'), y = yollar(path.join(t, '.')); await a.girisAc(); await a.tamam({ k: 'cikisAc', id: null, kip: 'sahte', oran: ORAN, boru, sir }); await a.tamam({ k: 'kayitBasla', ...y });
  const bas = (o = {}) => { const v = { sihir: 0x31424b44, tur: 1, kanal: 2, kare: 480, nesil: 1, konum: 0n, ...o }, b = Buffer.alloc(32); b.writeUInt32LE(v.sihir, 0); b.writeUInt16LE(v.tur, 4); b.writeUInt16LE(v.kanal, 6); b.writeUInt32LE(v.kare, 8); b.writeUInt32LE(v.nesil, 12); b.writeBigInt64LE(v.konum, 16); return b; };
  const kapandiMi = async (m, ad, ms = 1000) => { const b = performance.now(); while (!m.kapandi) { say(performance.now() - b < ms, `${ad}: bağlantı kapanmadı`); await uyu(5); } };
  const baglan = async s => { for (let i = 0; ; i++) try { return await Motor.baglan(boru, s); } catch (e) { if (i > 100) throw e; await uyu(10); } };
  let n = 0; for (const s of [randomBytes(32).toString('hex'), '00'.repeat(32), sir.slice(0, 62) + (sir.endsWith('00') ? '01' : '00')]) { const m = await baglan(s); await kapandiMi(m, 'yanlış sır'); n++; }
  { const m = await baglan(sir.slice(0, 20)); await kapandiMi(m, 'yarım sır', 3500); n++; }
  for (const [ad, o] of Object.entries({ sihir: { sihir: 1 }, tur: { tur: 2 }, 'kanal 0': { kanal: 0 }, 'kanal 9': { kanal: 9 }, 'kare 0': { kare: 0 }, 'kare 8193': { kare: 8193 }, 'dev kare': { kare: 0xffffffff }, 'dev konum': { konum: 2n ** 62n }, 'eksi dev konum': { konum: -(2n ** 63n) } })) { const m = await baglan(sir); m.s.write(bas(o)); await kapandiMi(m, ad); n++; }
  for (let i = 0; i < 30; i++) { const m = await baglan(sir); m.s.write(randomBytes(randomInt(32, 70000))); await kapandiMi(m, 'rastgele'); n++; }
  const m = await baglan(sir); m.aralik(5, 0, 24000); m.blok(5, 2 ** 51, 480); m.blok(5, -(2 ** 51), 480); m.s.write(bas({ kanal: 8, kare: 8192 })); m.s.write(randomBytes(8192 * 32)); const ikinci = await Promise.race([Motor.baglan(boru, sir).then(x => { x.s.destroy(); return 'bağlandı'; }, e => e.code), uyu(1500).then(() => 'beklemede kaldı')]); say(ikinci !== 'bağlandı', 'ikinci istemci kabul edildi');
  await a.tamam({ k: 'cal', nesil: 5, konum: 0 }); await a.bekle(o => o.t === 'basladi'); say(!m.kapandi, 'geçerli bağlantı koptu'); await a.tamam({ k: 'kayitDur', kayit: y.kayit }); const b = await a.bekle(o => o.t === 'kayitBitti'); say(sayacDenetle(wavOku(b.yol).f).hata === 0 && !b.bosluklar.length, 'kayıt bozuldu'); const r = await a.kapat(); say(r.kod === 0, 'kod'); return `${n} ret, ikinci istemci ${ikinci}; bu sırada süren kayıt ${b.kare} kare, 0 hata`;
});
await sina('soy dışı süreç doğru sırla bile bağlanamaz', async () => {
  const c = spawn(process.execPath, [fileURLToPath(import.meta.url), '--yabanci', path.join(O.EXE, 'resona-aygit.exe')], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true }); const { boru, sir } = await new Promise(r => { let b = ''; c.stdout.on('data', d => { b += d; if (b.includes('\n')) r(JSON.parse(b)); }); });
  const m = await Motor.baglan(boru, sir); const b = performance.now(); while (!m.kapandi && performance.now() - b < 1500) await uyu(5); c.stdin.end(); await new Promise(r => c.on('exit', r)); say(m.kapandi, 'kabul edildi'); return 'ret';
});
await sina('ad önceden alınmışsa boru açılmaz', async () => { const boru = randomBytes(16).toString('hex'), net = (await import('node:net')).default, s = net.createServer().listen(`\\\\.\\pipe\\resona-${boru}`); await new Promise(r => s.on('listening', r)); const a = new Aygit(); const y = await a.komut({ k: 'cikisAc', id: null, kip: 'sahte', oran: ORAN, boru, sir: randomBytes(32).toString('hex') }); s.close(); await a.kapat(); say(!y.tamam && y.kod === 'boru', JSON.stringify(y)); return y.kod; });
await sina('elle çalıştırma: aygıta dokunmadan çıkar', () => { for (const e of ['resona-aygit.exe', 'resona-yazici.exe']) { const r = spawnSync(path.join(O.EXE, e), [], { stdio: 'ignore', windowsHide: true, timeout: 3000 }); say(r.status === 2, `${e}: ${r.status}`); } return 'kod 2'; });
ozet();
process.exit();
