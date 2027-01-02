import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import zlib from 'node:zlib';

const crc = b => zlib.crc32(b).toString(16).padStart(8, '0');
const satir = o => { const j = Buffer.from(JSON.stringify(o)); return Buffer.concat([Buffer.from(crc(j) + ' '), j, Buffer.from('\n')]); };
const qpc = () => Number(process.hrtime.bigint() / 100n);
if (process.env.SAHTE_PID) fs.writeFileSync(process.env.SAHTE_PID, String(process.pid));
const GECIKME = Number(process.env.SAHTE_GECIKME ?? 1200);
const yolla = o => { const g = Buffer.from(JSON.stringify(o)), b = Buffer.alloc(4); b.writeUInt32LE(g.length); process.stdout.write(Buffer.concat([b, g])); };

let oran = 48000, sunucu = null, soket = null, sir = null, c = null, giris = false, k = null;
let dokum = process.env.SAHTE_DOKUM ? fs.openSync(process.env.SAHTE_DOKUM, 'w') : null, sonSaat = 0, sonOlcer = 0;
const SES = process.env.SAHTE_SES ? (b => new Float32Array(b.buffer, b.byteOffset, b.length >> 2))(Buffer.from(new Uint8Array(fs.readFileSync(process.env.SAHTE_SES)).buffer)) : null;
let sesYeri = 0;
const sessiz = () => !!process.env.SAHTE_SESSIZ && fs.existsSync(process.env.SAHTE_SESSIZ);
const HALKA = 1 << 19;
const hSol = new Float32Array(HALKA), hSag = new Float32Array(HALKA), hKon = new Float64Array(HALKA).fill(NaN);
const yer = x => ((x % HALKA) + HALKA) % HALKA;

function blok(b) {
  const kanal = b.readUInt16LE(6), kare = b.readUInt32LE(8), nesil = b.readUInt32LE(12), konum = Number(b.readBigInt64LE(16));
  if (!c || nesil !== c.nesil) { if (!c || nesil > c.nesil) (bekleyen.get(nesil) ?? bekleyen.set(nesil, []).get(nesil)).push(b); return; }
  const g = b.subarray(32);
  for (let i = 0; i < kare; i++) {
    const p = konum + i, y = yer(p);
    if (c.t0 !== null && p < c.tuketilen) { c.gec++; continue; }
    hSol[y] = g.readFloatLE(i * kanal * 4); hSag[y] = g.readFloatLE((i * kanal + (kanal > 1 ? 1 : 0)) * 4); hKon[y] = p;
  }
  c.son = Math.max(c.son, konum + kare);
}
const bekleyen = new Map();

function borula(s) {
  let b = Buffer.alloc(0), tamam = false;
  s.on('data', d => {
    b = b.length ? Buffer.concat([b, d]) : d;
    if (!tamam) { if (b.length < 32) return; if (b.subarray(0, 32).toString('hex') !== sir) { s.destroy(); return; } b = b.subarray(32); tamam = true; soket = s; }
    while (b.length >= 32) {
      const kanal = b.readUInt16LE(6), kare = b.readUInt32LE(8);
      if (b.readUInt32LE(0) !== 0x31424b44 || b.readUInt16LE(4) !== 1 || kanal > 8 || !kanal || kare > 8192) { s.destroy(); return; }
      const n = 32 + kanal * kare * 4;
      if (b.length < n) break;
      blok(b.subarray(0, n)); b = b.subarray(n);
    }
    b = Buffer.from(b);
  });
  s.on('error', () => {}); s.on('close', () => { if (soket === s) soket = null; });
}
function tuketildi(aclik) {
  if (!soket) return;
  const b = Buffer.alloc(32);
  b.writeUInt32LE(0x31424b44, 0); b.writeUInt16LE(2, 4); b.writeUInt32LE(aclik, 8); b.writeUInt32LE(c.nesil, 12); b.writeBigInt64LE(BigInt(c.tuketilen), 16);
  soket.write(b);
}

setInterval(() => {
  const simdi = performance.now();
  if (c) {
    if (c.t0 === null && c.son - c.konum >= oran / 5) { c.t0 = simdi; yolla({ t: 'basladi', nesil: c.nesil }); }
    if (c.t0 !== null) {
      const hedef = c.konum + Math.floor((simdi - c.t0) * oran / 1000);
      let ac = 0;
      const n = hedef - c.tuketilen, d = dokum !== null && n > 0 ? Buffer.alloc(n * 16) : null;
      for (let p = c.tuketilen, i = 0; p < hedef; p++, i++) {
        const y = yer(p), var_ = hKon[y] === p;
        if (!var_) ac++;
        if (d) { d.writeDoubleLE(var_ ? p : -1e15, i * 16); d.writeFloatLE(var_ ? hSol[y] : 0, i * 16 + 8); d.writeFloatLE(var_ ? hSag[y] : 0, i * 16 + 12); }
      }
      if (d) fs.writeSync(dokum, d);
      c.tuketilen = Math.max(c.tuketilen, hedef); c.aclik += ac;
      if (n > 0) tuketildi(ac);
      if (simdi - sonSaat > 33) { sonSaat = simdi; yolla({ t: 'saat', nesil: c.nesil, duyulan: c.konum + (performance.now() - c.t0) * oran / 1000 - GECIKME, qpc: qpc(), aclik: c.aclik }); }
    }
  }
  if (giris && simdi - sonOlcer > 33) { sonOlcer = simdi; yolla({ t: 'olcer', tepe: [sessiz() ? 0 : 0.5], rms: [sessiz() ? 0 : 0.1], kirpma: false }); }
  if (k) kaydet(simdi);
}, 5);

function kaydet(simdi, son = false) {
  const hedef = Math.floor((simdi - k.t0) * oran / 1000), n = hedef - k.kare;
  if (n > 0) {
    const f = new Float32Array(n), sus = sessiz();
    for (let i = 0; i < n; i++) {
      if (process.env.SAHTE_DUYAR) { const p = k.ilk === null ? NaN : k.ilk + k.kare + i, y = yer(p); f[i] = hKon[y] === p ? hSol[y] : 0; }
      else f[i] = sus ? 0 : SES ? SES[sesYeri++ % SES.length] : ((k.kare + i) % 8388608) / 8388608;
    }
    k.kare += n; k.bekleyen.push(Buffer.from(f.buffer)); for (const x of f) k.akum.push(x);
  }
  if (simdi - k.sonYaz > 100 || son) {
    k.sonYaz = simdi;
    const v = Buffer.concat(k.bekleyen); k.bekleyen = [];
    if (v.length) {
      fs.writeSync(k.fd, v, 0, v.length, k.veriBas + k.bayt); fs.fsyncSync(k.fd);
      fs.writeSync(k.gfd, satir({ tur: 'blok', bas: k.bayt, bayt: v.length, crc: crc(v), tepe: 0.5 })); fs.fsyncSync(k.gfd);
      k.bayt += v.length;
    }
    const t = [];
    while (k.akum.length >= 256) { const x = k.akum.splice(0, 256); t.push(Math.min(...x), Math.max(...x)); }
    yolla({ t: 'kayitIlerledi', kayit: k.id, kare: k.kare, diskte: k.bayt / 4, tepeler: t });
  }
}
function wavBasligi(kare) {
  const b = Buffer.alloc(56);
  b.write('RIFF', 0); b.writeUInt32LE(48 + kare * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(oran, 24); b.writeUInt32LE(oran * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(32, 34); b.write('LIST', 36); b.writeUInt32LE(4, 40); b.write('INFO', 44); b.write('data', 48); b.writeUInt32LE(kare * 4, 52);
  return b;
}
function kayitBitir(neden) {
  kaydet(performance.now(), true);
  const x = k; k = null;
  fs.writeSync(x.fd, wavBasligi(x.kare), 0, 56, 0); fs.fsyncSync(x.fd); fs.closeSync(x.fd);
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(x.yol)).digest('hex');
  fs.writeSync(x.gfd, satir({ tur: 'bitti', kare: x.kare, sha256 })); fs.fsyncSync(x.gfd); fs.closeSync(x.gfd);
  yolla({ t: 'kayitBitti', kayit: x.id, yol: x.yol, kopyaYol: null, kare: x.kare, oran, kanal: 1, sha256, kopyaSha256: null, bosluklar: [], yedegeGecti: false, neden });
}

function komut(o) {
  const [takilan, ms] = process.env.SAHTE_TAKIL && fs.existsSync(process.env.SAHTE_TAKIL) ? fs.readFileSync(process.env.SAHTE_TAKIL, 'utf8').trim().split(' ') : [];
  if (takilan === o.k) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms ? Number(ms) : Infinity);
  const y = (ek = {}) => yolla({ t: 'yanit', no: o.no, tamam: true, ...ek }), ret = (kod, ileti) => yolla({ t: 'yanit', no: o.no, tamam: false, kod, ileti });
  const hizmet = process.env.SAHTE_HIZMET && fs.existsSync(process.env.SAHTE_HIZMET) ? fs.readFileSync(process.env.SAHTE_HIZMET, 'utf8') || 'ac' : null, HIZMET = "Windows'un ses sistemi yanıt vermiyor, mikrofon ve kulaklık açılamıyor. Bilgisayarı yeniden başlat.";
  if (hizmet?.startsWith('kop') && giris && o.k === 'listele') { giris = false; for (const yon of ['cikis', 'giris']) yolla({ t: 'koptu', yon, kod: 'aygitKoptu', ileti: 'Ses aygıtının bağlantısı koptu ya da ayarı değişti.' }); }
  if (hizmet?.endsWith('liste') && o.k === 'listele') return y({ aygitlar: [], listeHatasi: HIZMET });
  if (hizmet === 'baska' && (o.k === 'girisAc' || o.k === 'cikisAc')) return ret('aygitKoptu', 'Ses aygıtının bağlantısı koptu ya da ayarı değişti.');
  if (hizmet === 'mesgul' && o.k === 'cikisAc') return ret('aygitMesgul', 'Kulaklık çıkışı şu an meşgul.');
  if (hizmet && hizmet !== 'mesgul' && (o.k === 'girisAc' || (o.k === 'cikisAc' && hizmet !== 'giris'))) return ret('sesHizmeti', HIZMET);
  switch (o.k) {
    case 'listele': return y({ aygitlar: ['giris', 'cikis'].map(yon => ({ id: `sahte-${yon}`, ad: yon === 'giris' ? 'Sahte mikrofon' : 'Sahte kulaklık', yon, varsayilan: true, kip: 'sahte', oran: 48000, kanal: yon === 'giris' ? 1 : 2, bluetooth: false })).concat(process.env.SAHTE_IKINCI ? [{ id: 'sahte-ikinci', ad: 'Sahte ikinci mikrofon', yon: 'giris', varsayilan: false, kip: 'sahte', oran: 48000, kanal: 2, bluetooth: false }] : []) });
    case 'cikisAc':
      if (o.kip !== 'sahte') return ret('kip', 'Yalnız sahte kip.');
      sunucu?.close(); soket?.destroy(); sunucu = net.createServer(borula); oran = o.oran; sir = o.sir;
      return void sunucu.listen(`\\\\.\\pipe\\resona-${o.boru}`, () => y({ oran, aygitOrani: oran, kanal: 2, arabellek: 480, gecikmeKare: GECIKME }));
    case 'cikisKapat': sunucu?.close(); soket?.destroy(); soket = null; c = null; return y();
    case 'girisAc': if (o.kip !== 'sahte') return ret('kip', 'Yalnız sahte kip.'); giris = true; oran = o.oran; return void setTimeout(y, Number(process.env.SAHTE_ACILIS ?? 0), { oran, aygitOrani: oran, kanal: 1, arabellek: 480 });
    case 'girisKapat': giris = false; return y();
    case 'kayitHazirla': return giris ? y() : ret('girisYok', 'Mikrofon hazır değil.');
    case 'cal': c = { nesil: o.nesil, konum: o.konum, t0: null, tuketilen: o.konum, son: o.konum, aclik: 0, gec: 0 }; hKon.fill(NaN); for (const b of bekleyen.get(o.nesil) ?? []) blok(b); bekleyen.clear(); return y();
    case 'dur': c = null; return y();
    case 'kazanc': return y();
    case 'kayitBasla': {
      if (!giris) return ret('girisKapali', 'Mikrofon açık değil.');
      const fd = fs.openSync(o.yol, 'wx'), gfd = fs.openSync(o.gunlukYol, 'wx');
      fs.writeSync(fd, wavBasligi(0)); fs.writeSync(gfd, satir({ tur: 'basla', kayit: o.kayit, oran, kanal: 1, depo: 'f32', veriBas: 56, basKare: 0 }));
      const gec = Number(process.env.SAHTE_GEC && fs.existsSync(process.env.SAHTE_GEC) ? fs.readFileSync(process.env.SAHTE_GEC, 'utf8') : 0), t0 = performance.now() + gec, ilk = c?.t0 != null ? Math.round(c.konum + (t0 - c.t0) * oran / 1000 - GECIKME) : null;
      k = { ilk, id: o.kayit, yol: o.yol, fd, gfd, t0, kare: 0, bayt: 0, veriBas: 56, bekleyen: [], akum: [], sonYaz: t0 };
      y();
      return void setTimeout(yolla, gec, { t: 'kayitBasladi', kayit: o.kayit, duyulanKonum: ilk, oran, kanal: 1 });
    }
    case 'kayitDur': if (!k || k.id !== o.kayit) return ret('kayitYok', 'Kayıt yok.'); y(); return kayitBitir('istek');
    case 'kapat': if (k) kayitBitir('anaOldu'); y(); return setTimeout(() => process.exit(0), 50);
    default: return ret('bilinmeyen', String(o.k));
  }
}
let g = Buffer.alloc(0);
process.stdin.on('data', d => { g = Buffer.concat([g, d]); while (g.length >= 4) { const n = g.readUInt32LE(0); if (g.length < 4 + n) break; const o = JSON.parse(g.toString('utf8', 4, 4 + n)); g = g.subarray(4 + n); komut(o); } });
process.stdin.on('end', () => { if (k) kayitBitir('anaOldu'); process.exit(0); });
