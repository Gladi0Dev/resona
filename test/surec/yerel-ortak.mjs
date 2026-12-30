import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const SABIR = process.env.CI ? 6 : 1;
export const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const ORAN = 48000;
export const uyu = ms => new Promise(r => setTimeout(r, ms));
export const crc = b => (zlib.crc32(b) >>> 0).toString(16).padStart(8, '0');
export const sha = d => createHash('sha256').update(fs.readFileSync(d)).digest('hex');
export const yasiyor = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

export let EXE = '';
export function hazirla(ad, sinamaAygiti = false) {
  const enYeni = fs.readdirSync(path.join(kok, 'yerel'), { recursive: true, withFileTypes: true }).filter(e => e.isFile() && /\.(cpp|hpp|mjs)$/.test(e.name)).reduce((m, e) => Math.max(m, fs.statSync(path.join(e.parentPath, e.name)).mtimeMs), 0);
  const aygit = path.join(kok, 'dist/yerel', sinamaAygiti ? 'sinama' : '', 'resona-aygit.exe'), yazici = path.join(kok, 'dist/yerel', process.env.RESONA_URUN ? '' : 'sinama', 'resona-yazici.exe');
  for (const [exe, arg] of [[aygit, sinamaAygiti ? ['--sinama'] : []], [yazici, process.env.RESONA_URUN ? [] : ['--sinama']]]) if (!fs.existsSync(exe) || fs.statSync(exe).mtimeMs < enYeni) {
    const s = spawnSync(process.execPath, [path.join(kok, 'yerel/derle.mjs'), ...arg], { encoding: 'utf8', windowsHide: true });
    if (s.status !== 0) { console.error(s.stdout + s.stderr); process.exit(1); }
  }
  const t = path.join(process.env.RESONA_SINAMA_KLASOR ?? os.tmpdir(), `resona-yerel-${ad}-${randomBytes(4).toString('hex')}`);
  EXE = path.join(t, 'exe'); fs.mkdirSync(EXE, { recursive: true });
  if (process.env.RESONA_EXE_KLASOR) { for (const e of ['resona-aygit.exe', 'resona-yazici.exe']) fs.copyFileSync(path.join(process.env.RESONA_EXE_KLASOR, e), path.join(EXE, e)); return t; }
  fs.copyFileSync(aygit, path.join(EXE, 'resona-aygit.exe')); fs.copyFileSync(yazici, path.join(EXE, 'resona-yazici.exe'));
  process.on('exit', () => { if (!process.exitCode || process.env.RESONA_TEMIZLE) sil(t); else console.error(`Dosyalar duruyor: ${t}`); });
  return t;
}
export function sil(k) {
  try { for (const e of fs.readdirSync(k, { recursive: true, withFileTypes: true })) if (e.isFile()) fs.chmodSync(path.join(e.parentPath, e.name), 0o666); fs.rmSync(k, { recursive: true, force: true, maxRetries: 3 }); } catch { }
}

const acik = new Set(); process.on('exit', () => { for (const c of acik) c.kill('SIGKILL'); });

export class Aygit {
  constructor(ortam = {}, exe = path.join(EXE, 'resona-aygit.exe')) {
    this.olaylar = []; this.bekleyen = []; this.no = 0; this.b = Buffer.alloc(0);
    this.c = spawn(exe, [], { stdio: ['overlapped', 'overlapped', 'pipe'], detached: true, windowsHide: true, env: { ...process.env, ...ortam } });
    this.pid = this.c.pid; acik.add(this.c); this.c.stdin.on('error', () => {});
    this.cikti = new Promise(r => this.c.on('exit', (kod, sinyal) => { this.oldu = true; acik.delete(this.c); r({ kod, sinyal }); for (const w of this.bekleyen) w.red(new Error(`aygıt kapandı (${kod}), beklenen: ${w.ad}`)); this.bekleyen = []; }));
    this.c.stdout.on('data', d => {
      this.b = Buffer.concat([this.b, d]);
      while (this.b.length >= 4) { const n = this.b.readUInt32LE(0); if (n > 65536) throw new Error('dev çerçeve'); if (this.b.length < 4 + n) break; const o = JSON.parse(this.b.subarray(4, 4 + n)); this.b = this.b.subarray(4 + n); o.geldi = performance.now(); this.olaylar.push(o); this.bekleyen = this.bekleyen.filter(w => !(w.f(o) && (w.ok(o), true))); }
    });
  }
  ham(b) { this.c.stdin.write(b); }
  komut(k) { const no = ++this.no, g = Buffer.from(JSON.stringify({ no, ...k })), h = Buffer.alloc(4); h.writeUInt32LE(g.length); this.ham(Buffer.concat([h, g])); return this.bekle(o => o.t === 'yanit' && o.no === no, `yanıt ${k.k}`, 9000); }
  bekle(f, ad = 'olay', ms = 8000) {
    ms *= SABIR;
    const v = this.olaylar.find(f); if (v) return Promise.resolve(v);
    return new Promise((ok, red) => { const w = { f, ad, ok: o => { clearTimeout(z); ok(o); }, red: e => { clearTimeout(z); red(e); } }; const z = setTimeout(() => { this.bekleyen = this.bekleyen.filter(x => x !== w); red(new Error(`zaman aşımı: ${ad}; son: ${JSON.stringify(this.olaylar.slice(-3)).slice(0, 400)}`)); }, ms); this.bekleyen.push(w); });
  }
  async tamam(k) { const y = await this.komut(k); if (!y.tamam) throw new Error(`${k.k}: ${y.kod} ${y.ileti}`); return y; }
  girisAc(ek = {}) { return this.tamam({ k: 'girisAc', id: null, kip: 'sahte', oran: ORAN, kanallar: [0], ...ek }); }
  async kapat() { if (this.oldu) return this.cikti; await this.komut({ k: 'kapat' }); return this.cikti; }
}
export function yollar(k, kopya = false, yedek = false) {
  const kayit = randomUUID(); for (const a of ['ana', 'kopya', 'yedek']) fs.mkdirSync(path.join(k, a), { recursive: true });
  return { kayit, yol: path.join(k, 'ana', `${kayit}.wav`), gunlukYol: path.join(k, 'ana', `${kayit}.gunluk.jsonl`), kopyaYol: kopya ? path.join(k, 'kopya', `${kayit}.wav`) : null, yedekKlasor: yedek ? path.join(k, 'yedek') : null };
}

export class Motor {
  static async baglan(boru, sir) {
    const m = new Motor(); m.s = net.connect(`\\\\.\\pipe\\resona-${boru}`); m.gelen = []; let b = Buffer.alloc(0); m.kapandi = false;
    await new Promise((r, e) => { m.s.once('connect', r); m.s.once('error', e); });
    m.s.on('error', () => {}); m.s.on('close', () => { m.kapandi = true; });
    m.s.on('data', d => { b = Buffer.concat([b, d]); while (b.length >= 32) { if (b.readUInt32LE(0) !== 0x31424b44 || b.readUInt16LE(4) !== 2) throw new Error('bozuk tüketildi'); m.gelen.push({ kare: b.readUInt32LE(8), nesil: b.readUInt32LE(12), konum: Number(b.readBigInt64LE(16)) }); b = b.subarray(32); } });
    m.s.write(Buffer.from(sir, 'hex')); return m;
  }
  blok(nesil, konum, kare, f = kodla) {
    const b = Buffer.alloc(32 + kare * 8); b.writeUInt32LE(0x31424b44, 0); b.writeUInt16LE(1, 4); b.writeUInt16LE(2, 6); b.writeUInt32LE(kare, 8); b.writeUInt32LE(nesil, 12); b.writeBigInt64LE(BigInt(konum), 16);
    for (let i = 0; i < kare; i++) { const v = f(konum + i); b.writeFloatLE(v, 32 + i * 8); b.writeFloatLE(v, 36 + i * 8); }
    this.s.write(b);
  }
  aralik(nesil, bas, son, f) { for (let k = bas; k < son; k += 512) this.blok(nesil, k, Math.min(512, son - k), f); }
}
export const kodla = k => ((k & 0x7fffff) + 1) / 8388608;
export const coz = v => Math.round(v * 8388608) - 1;

export function wavOku(d) {
  const b = fs.readFileSync(d); const ad = b.toString('latin1', 0, 4); if (ad !== 'RIFF' && ad !== 'RF64') throw new Error('WAV değil');
  let p = 12, ds = null, r = { rf64: ad === 'RF64', riffBoy: b.readUInt32LE(4), dosyaBoy: b.length };
  while (p + 8 <= b.length) {
    const t = b.toString('latin1', p, p + 4); let n = b.readUInt32LE(p + 4);
    if (t === 'ds64') ds = { riff: Number(b.readBigUInt64LE(p + 8)), veri: Number(b.readBigUInt64LE(p + 16)), kare: Number(b.readBigUInt64LE(p + 24)) };
    if (t === 'fmt ') Object.assign(r, { etiket: b.readUInt16LE(p + 8), kanal: b.readUInt16LE(p + 10), oran: b.readUInt32LE(p + 12), bit: b.readUInt16LE(p + 22) });
    if (t === 'data') { if (r.rf64) n = ds.veri; r.veriBas = p + 8; r.veriBoy = n; break; }
    p += 8 + n + (n & 1);
  }
  r.ds = ds; r.f = new Float32Array(b.buffer.slice(b.byteOffset + r.veriBas, b.byteOffset + r.veriBas + Math.min(r.veriBoy, Math.floor((b.length - r.veriBas) / 4) * 4))); return r;
}
export function sayacDenetle(f, kanal = 1, bosluk = []) {
  const kare = f.length / kanal; let hata = 0; const bos = new Uint8Array(kare); for (const { bas, boy } of bosluk) bos.fill(1, bas, bas + boy);
  const n = bos.indexOf(0), ilk = (coz0(f[n * kanal]) - n) & 0x7fffff;
  for (let i = 0; i < kare; i++) for (let c = 0; c < kanal; c++) if (f[i * kanal + c] !== (bos[i] ? 0 : ((ilk + i) & 0x7fffff) / 8388608)) { hata++; break; }
  return { kare, hata, ilk };
}
const coz0 = v => Math.round(v * 8388608);
export function gunlukOku(d) {
  const s = []; for (const l of fs.readFileSync(d, 'utf8').split('\n')) { if (!l) continue; const g = l.slice(9); if (l[8] !== ' ' || crc(Buffer.from(g)) !== l.slice(0, 8)) break; s.push(JSON.parse(g)); } return s;
}
export function kurtar(wav, gunluk) {
  const g = gunlukOku(gunluk), b = fs.readFileSync(wav), vb = g[0].veriBas; let son = 0;
  for (const x of g) if (x.tur === 'blok') { const p = b.subarray(vb + x.bas, vb + x.bas + x.bayt); if (x.bas !== son || p.length !== x.bayt || crc(p) !== x.crc) break; son += x.bayt; }
  return { f: new Float32Array(b.buffer.slice(b.byteOffset + vb, b.byteOffset + vb + son)), basla: g[0], bitti: g.find(x => x.tur === 'bitti'), dosyaKare: Math.floor((b.length - vb) / 4 / g[0].kanal) };
}

let gecen = 0, kalan = 0;
export async function sina(ad, f) { const t = performance.now(); try { const s = await f(); gecen++; console.log(`GEÇTİ  ${ad}${s ? `: ${s}` : ''} (${((performance.now() - t) / 1000).toFixed(1)} sn)`); } catch (e) { kalan++; process.exitCode = 1; console.log(`KALDI  ${ad}: ${String(e.stack ?? e).split('\n').slice(0, 3).join(' ')}`); } }
export const say = (k, ileti) => { if (!k) throw new Error(ileti); };
export async function paralel(n, isci, f) { if (process.env.CI) isci = Math.min(2, isci); let i = 0; const s = []; await Promise.all(Array.from({ length: isci }, async () => { while (i < n) { const x = i++; s[x] = await f(x); } })); return s; }
export const ozet = () => console.log(`${gecen} geçti, ${kalan} kaldı`);
export const enc = a => Math.max(...a).toFixed(1), ort = a => [...a].sort((x, y) => x - y)[a.length >> 1].toFixed(1);
