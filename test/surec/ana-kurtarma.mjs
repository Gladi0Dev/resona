import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { crcSatiri, dosyaOzeti } from '../../src/cekirdek/wavDosya.ts';
import { wavBasligiYaz } from '../../src/cekirdek/wav.ts';
import { crc32 } from 'node:zlib';
import { kayitDosyalari, kayitTopla, yedekSil } from '../../src/ana/kurtarma.ts';
import { bitir, denet, klasorAc, wavOku } from './ana-ortak.mjs';

const k = klasorAc('kurtarma');
let sira = 0;
function sahne() { const p = path.join(k, `p${++sira}`), d = path.join(p, 'medya', 'kayit'), y = path.join(p, 'yedek'); fs.mkdirSync(d, { recursive: true }); fs.mkdirSync(y); return { p, d, y, id: crypto.randomUUID() }; }
function parca(yol, { bas, son, bitti = null, boz = null, bosluk = [], blok = 4800, birlesik, kes = 0 }) {
  const n = son - bas, v = new Float32Array(n).map((_, i) => (bas + i + 1) / 8388608), veri = Buffer.from(v.buffer), b = wavBasligiYaz({ oran: 48000, kanal: 1, depo: 'f32', kare: bitti === null ? 0 : n });
  const s = [crcSatiri({ tur: 'basla', kayit: 'x', oran: 48000, kanal: 1, depo: 'f32', veriBas: b.length, basKare: bas })];
  for (let i = 0; i < veri.length; i += blok * 4) { const x = veri.subarray(i, i + blok * 4); s.push(crcSatiri({ tur: 'blok', bas: i, bayt: x.length, crc: crc32(x).toString(16).padStart(8, '0'), tepe: 0.5 })); }
  for (const x of bosluk) s.push(crcSatiri({ tur: 'bosluk', ...x }));
  const d = Buffer.concat([b, veri]);
  if (bitti !== null) s.push(crcSatiri({ tur: 'bitti', kare: n, sha256: crypto.createHash('sha256').update(d).digest('hex'), ...(birlesik ? { birlesik } : {}) }));
  if (boz !== null) d.writeFloatLE(0.9, b.length + boz * 4);
  fs.writeFileSync(yol, kes ? d.subarray(0, d.length - kes) : d); fs.writeFileSync(yol.replace(/\.wav$/, '.gunluk.jsonl'), s.join(''));
}
const topla = async s => { const h = path.join(s.d, `${crypto.randomUUID()}.wav`), t = await kayitTopla(kayitDosyalari(s.p, s.y).get(s.id) ?? [], h); return { t, h, v: t && wavOku(t.s.yol).v }; };
const dizi = (v, bas, son) => { for (let i = bas; i < son; i++) if (v[i] !== Math.fround((i + 1) / 8388608)) return i; return -1; };
const ozetler = s => Object.fromEntries([s.d, s.y].flatMap(d => fs.readdirSync(d).map(a => [path.join(d, a), crypto.createHash('sha256').update(fs.readFileSync(path.join(d, a))).digest('hex')])));

{ const s = sahne(); parca(path.join(s.d, `${s.id}.wav`), { bas: 0, son: 96000 }); parca(path.join(s.d, `${s.id}.p2.wav`), { bas: 96000, son: 200000, bitti: true });
  const once = ozetler(s), { t, v } = await topla(s);
  denet('B05: birleşmemiş iki parça tek dosyada, yerinde', t.s.kare === 200000 && dizi(v, 0, 200000) === -1 && !t.s.bosluklar.length && t.yeni && (await dosyaOzeti(t.s.yol)).sha256 === t.s.sha256, `${t.s.kare} kare`);
  denet('kurtarma asıl parçalara dokunmaz', Object.entries(once).every(([a, h]) => ozetler(s)[a] === h));
  denet('kurtarılan dosya salt okunur', (fs.statSync(t.s.yol).mode & 0o222) === 0); }
{ const s = sahne(); parca(path.join(s.d, `${s.id}.wav`), { bas: 0, son: 26000 }); parca(path.join(s.d, `${s.id}.p2.wav`), { bas: 0, son: 240000 });
  const { t, v } = await topla(s); denet('B60: örtüşen parçalardan tam olan, tek tekrar', t.s.kare === 240000 && dizi(v, 0, 240000) === -1); }
{ const s = sahne(); parca(path.join(s.d, `${s.id}.wav`), { bas: 0, son: 48000 }); parca(path.join(s.y, `${s.id}.p2.wav`), { bas: 57600, son: 96000, bosluk: [{ bas: 100, boy: 50 }] });
  const { t, v } = await topla(s); denet('kayıp aralık sessizlikle dolar ve bildirilir, sonrası kaymaz', t.s.kare === 96000 && dizi(v, 0, 48000) === -1 && dizi(v, 57600, 96000) === -1 && v[50000] === 0 && JSON.stringify(t.s.bosluklar) === '[{"bas":48000,"boy":9600},{"bas":57700,"boy":50}]', JSON.stringify(t.s.bosluklar)); }
{ const s = sahne(); parca(path.join(s.d, `${s.id}.wav`), { bas: 0, son: 96000, bitti: true, boz: 50000 }); parca(path.join(s.y, `${s.id}.kopya.wav`), { bas: 0, son: 96000, bitti: true });
  const { t, v } = await topla(s); denet('B18: asıl dosya bozuksa ikinci kopya kullanılır', t.s.kare === 96000 && dizi(v, 0, 96000) === -1 && !t.tam && fs.existsSync(path.join(s.y, `${s.id}.kopya.wav`))); }
{ const s = sahne(); parca(path.join(s.d, `${s.id}.wav`), { bas: 0, son: 96000, boz: 50000 }); parca(path.join(s.y, `${s.id}.kopya.wav`), { bas: 0, son: 72000 });
  const { t, v } = await topla(s); denet('ikisi de yarımsa sağlam bloklar birleşir', t.s.kare === 72000 && dizi(v, 0, 72000) === -1, String(t.s.kare)); }
{ const s = sahne(); parca(path.join(s.d, `${s.id}.wav`), { bas: 0, son: 96000, bitti: true }); parca(path.join(s.y, `${s.id}.kopya.wav`), { bas: 0, son: 96000, bitti: true });
  const baska = path.join(s.y, `${crypto.randomUUID()}.kopya.wav`); parca(baska, { bas: 0, son: 4800, bitti: true });
  const { t } = await topla(s); denet('sağlam ve tam dosyanın kendisi kullanılır, kopyalanmaz', t.tam && !t.yeni && path.basename(t.s.yol) === `${s.id}.wav`);
  yedekSil(s.y, s.id); denet('B18: yalnız o kaydın kendi kopyası silinir', !fs.readdirSync(s.y).some(a => a.startsWith(s.id)) && fs.existsSync(baska)); yedekSil(s.y, '../..'); }
{ const s = sahne(); parca(path.join(s.d, `${s.id}.wav`), { bas: 0, son: 4800 }); parca(path.join(s.d, `${s.id}.p2.wav`), { bas: 9e12, son: 9e12 + 4800 });
  const { t } = await topla(s); denet('uydurma uzak parça diski doldurmaz', t.s.kare === 4800, `${t.s.kare} kare`); }
{ const s = sahne(); parca(path.join(s.d, `${s.id}.wav`), { bas: 0, son: 4800, boz: 5 }); const { t, h } = await topla(s); denet('sağlam ses yoksa null, geride dosya kalmaz', t === null && !fs.existsSync(h)); }
bitir();
