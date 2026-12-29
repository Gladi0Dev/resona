import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, Uygulama, YEREL } from './ana-ortak.mjs';
const SN = Number(process.env.YUK_SN ?? 60), k = klasorAc('yuk');
function wav(yol, oran, tohum) {
  const n = oran * SN, b = Buffer.alloc(44 + n * 3); let s = tohum;
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 3, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(oran, 24); b.writeUInt32LE(oran * 3, 28); b.writeUInt16LE(3, 32); b.writeUInt16LE(24, 34); b.write('data', 36); b.writeUInt32LE(n * 3, 40);
  for (let i = 44; i < b.length; i += 3) { s = (s * 1103515245 + 12345) & 0x7fffffff; b.writeIntLE((s >> 11) - 524288, i, 3); }
  fs.writeFileSync(yol, b);
}
for (let i = 0; i < 4; i++) wav(path.join(k, `k${i}.wav`), i === 3 ? 44100 : 48000, i + 1);
const u = await Uygulama.ac(k, { aygit: YEREL });
try {
  await u.cagir('yeniProje', 'Yük'); await u.hazir();
  for (let i = 0; i < 32; i++) { const y = path.join(k, `iz ${i}.wav`); fs.linkSync(path.join(k, `k${i % 4}.wav`), y); await u.dosyaEkle('ses', y); }
  const p = (await u.durum()).proje;
  denet('32 iz (8\'i 44,1 kHz)', new Set(p.klipler.map(x => x.iz)).size === 32 && p.klipler.length === 32, `${p.izler.length} iz, ${p.klipler.length} klip`);
  await u.js('__o = []; true');
  const cpu = () => JSON.parse(spawnSync('powershell', ['-NoProfile', '-Command', `$m = Get-CimInstance Win32_Process -Filter "Name='electron.exe' and ParentProcessId=${u.s.pid}" | Where-Object { $_.CommandLine -match 'node.mojom.NodeService' }; $g = Get-Process -Id $m.ProcessId; @{ cpu = $g.TotalProcessorTime.TotalSeconds; mb = [int]($g.WorkingSet64 / 1MB); oncelik = "$($g.PriorityClass)" } | ConvertTo-Json -Compress`], { encoding: 'utf8', windowsHide: true }).stdout);
  await u.cagir('cal', 0); await u.kadar('__o.some(o => o.t === "saat" && o.konum > 1000)');
  const a = cpu(), t0 = Date.now();
  for (let i = 0; i < 6; i++) { await bekle(SN * 1000 / 8); await u.cagir('uygula', { ad: 'Düzey', ileri: [{ tablo: 'izler', id: p.izler[i].id, deger: { ...p.izler[i], kazanc: -3 - i } }], geri: [{ tablo: 'izler', id: p.izler[i].id, deger: p.izler[i] }] }); }
  const b = cpu(), gecen = (Date.now() - t0) / 1000;
  await u.kadar('__o.some(o => o.t === "saat" && !o.caliyor)', 40000);
  const son = (await u.olaylar('saat')).at(-1), yok = /yetişmedi|yetişemedi/.exec(u.cikti);
  denet('60 sn sonuna kadar çaldı ve kendiliğinden durdu', son.konum >= 48000 * SN - 4000, String(son.konum));
  denet('hiç kare aç kalmadı', !yok, u.cikti.split('\n').filter(s => /yetiş/.test(s)).join(' ') || '0 kare');
  denet('motor yükü', (b.cpu - a.cpu) / gecen < 0.6, `bir çekirdeğin %${(100 * (b.cpu - a.cpu) / gecen).toFixed(1)}'i, ${b.mb} MB, öncelik ${b.oncelik}`);
} catch (e) { denet('akış', false, e.stack + u.cikti.slice(-2000)); } finally { await u.kapat(); for (const d of fs.readdirSync(k, { recursive: true })) try { fs.chmodSync(path.join(k, d), 0o666); } catch {} fs.rmSync(k, { recursive: true, force: true }); }
bitir();
