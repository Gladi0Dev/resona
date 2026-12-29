import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const c = spawn(process.execPath, [fileURLToPath(new URL('./sahte-aygit.mjs', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
const yaz = (s, o) => { const g = Buffer.from(JSON.stringify(o)), b = Buffer.alloc(4); b.writeUInt32LE(g.length); s.write(Buffer.concat([b, g])); };
function oku(s, f) { let g = Buffer.alloc(0); s.on('data', d => { g = Buffer.concat([g, d]); while (g.length >= 4) { const n = g.readUInt32LE(0); if (g.length < 4 + n) break; f(JSON.parse(g.toString('utf8', 4, 4 + n))); g = g.subarray(4 + n); } }); }
const var_ = { giris: true, cikis: true };
let yavas = false, kip = 'kayitAc', kayit = null, neden = null;
const istek = new Map();
oku(process.stdin, o => {
  istek.set(o.no, o.k);
  const ret = (kod, ileti) => yaz(process.stdout, { t: 'yanit', no: o.no, tamam: false, kod, ileti });
  if ((o.k === 'girisAc' && !var_.giris) || (o.k === 'cikisAc' && !var_.cikis)) return ret('aygitYok', 'Aygıt bağlı değil.');
  if (o.k === 'kayitBasla') { if (kip === 'kayitRed') return ret('deneme', 'Kayıt başlatılamadı (deneme).'); if (kip === 'kayitSus') return yaz(process.stdout, { t: 'yanit', no: o.no, tamam: true }); kayit = o.kayit; }
  if (o.k === 'girisAc' && yavas) return void setTimeout(() => yaz(c.stdin, o), 1500);
  yaz(c.stdin, o);
});
process.stdin.on('end', () => c.stdin.end());
oku(c.stdout, o => {
  if (o.t === 'yanit' && o.no >= 1e9) return;
  if (o.t === 'yanit' && istek.get(o.no) === 'listele') o.aygitlar = o.aygitlar.filter(a => var_[a.yon]);
  if (o.t === 'saat' && !var_.cikis) return;
  if (o.t === 'kayitBitti') { if (neden) o.neden = neden; neden = null; kayit = null; }
  yaz(process.stdout, o);
});
c.on('exit', kod => process.exit(kod ?? 0));
let yer = 0, no = 1e9;
setInterval(() => {
  let s; try { s = fs.readFileSync(process.env.ARACI_KANCA, 'utf8'); } catch { return; }
  const l = s.slice(yer).split('\n').slice(0, -1); yer += l.reduce((n, x) => n + x.length + 1, 0);
  for (const b of l) {
    if (b === 'girisKop') { var_.giris = false; yaz(process.stdout, { t: 'koptu', yon: 'giris', neden: 'deneme' }); if (kayit) { neden = 'koptu'; yaz(c.stdin, { k: 'kayitDur', no: no++, kayit }); } }
    else if (b === 'cikisKop') { var_.cikis = false; yaz(c.stdin, { k: 'dur', no: no++ }); yaz(process.stdout, { t: 'koptu', yon: 'cikis', neden: 'deneme' }); }
    else if (b === 'girisTak') var_.giris = true; else if (b === 'cikisTak') var_.cikis = true; else if (b === 'yavas' || b === 'hizli') yavas = b === 'yavas'; else kip = b;
  }
}, 20);
