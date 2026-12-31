import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bekle, duyulan, kadar, Kisi, KURMA, sunucuKodu } from './oda-kisi.mjs';
const { odaSahteAc } = await import('../ana/odaSahte.ts');

const HIZ = 0.004, KISI = fileURLToPath(new URL('./oda-kisi.mjs', import.meta.url)), kok = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-oda-oldur-'));
let hata = 0, olum = 0;
const denet = (ad, tamam, ek = '') => { if (!tamam) hata++; if (!tamam || ek) console.log(`${tamam ? 'GECTI' : 'KALDI'}  ${ad}${ek ? `  ${ek}` : ''}`); };
function calistir(a) {
  const p = spawn(process.execPath, [KISI, JSON.stringify({ hiz: HIZ, ...a })], { stdio: ['pipe', 'pipe', 'pipe'] }), l = [];
  let kalan = '', hatalar = '';
  p.stdout.on('data', b => { kalan += b; const s = kalan.split('\n'); kalan = s.pop(); l.push(...s.map(x => JSON.parse(x))); });
  p.stderr.on('data', b => { hatalar += b; });
  const d = { oldu: false }, cikti = new Promise(c => p.on('close', (kod, sinyal) => { d.oldu = true; c({ kod, sinyal }); }));
  return { l, cikti, get hatalar() { return hatalar; }, get oldu() { return d.oldu; }, kapat: async () => { p.stdin.write('x'); return cikti; }, oldur: () => { p.kill('SIGKILL'); return cikti; } };
}
async function olene(c, ms) { return Promise.race([c.cikti.then(() => true), bekle(ms).then(() => false)]); }

const s = await odaSahteAc(KURMA), y = new Kisi(path.join(kok, 'yonetmen'), { hiz: HIZ }), o = new Kisi(path.join(kok, 'oyuncu'), { hiz: HIZ });
await y.yeniProje('Bölüm 1');
await y.replikler(Array.from({ length: 4 }, (_, i) => [`Söz ${i}`, 'Ayşe']));
await y.oda.ac({ ad: 'Yönetmen', video: false, sunucuKodu: sunucuKodu(s.sunucu) });
await y.oda.davetKopyala();
await o.katil(y.pano, 'Ayşe', ['Ayşe']);
await kadar('bağ', () => o.durum?.baglanti === 'bagli');

const oda = () => [...s.odalar.values()][0], donusler = () => [...oda().dosyalar.values()].filter(d => d.tur === 'donus' && d.sira !== null);
let tohum = 0;
const alimlar = new Map();
const kaydetti = (id, t) => alimlar.set(id, t);
async function denetle(ad) {
  await kadar(`${ad}: kayıtlar geldi`, () => y.p.alimlar.length >= alimlar.size && donusler().every(d => d.hal === 'alindi'), 30_000);
  await bekle(60);
  denet(`${ad}: ne eksik ne çift`, y.p.alimlar.length === alimlar.size && o.p.alimlar.length === alimlar.size && new Set(y.p.alimlar.map(a => a.hamMedya)).size === alimlar.size, y.p.alimlar.length === alimlar.size ? '' : `${y.p.alimlar.length}/${alimlar.size}`);
  const gelenler = new Set(y.p.medya.filter(m => m.tur === 'kayit').map(m => m.sha256));
  denet(`${ad}: ses bit bit aynı`, o.p.alimlar.every(a => gelenler.has(o.p.medya.find(m => m.id === a.hamMedya).sha256)));
  denet(`${ad}: replikte tek klip`, y.p.replikler.every(r => duyulan(y.p, r.id).length <= 1));
}

async function tur(ad, x, is) {
  let kac = 0;
  for (const once of [true, false]) for (let n = 1; ; n++) {
    await x.kapat();
    const a = is(), c = calistir({ kok: x.kok, is: a.cocuk, oldur: { n, once } });
    await kadar('çocuk başladı', () => c.l.length || c.oldu, 30_000);
    const once_ = c.l.find(m => m.alim);
    await a.karsi?.();
    const oldu = await olene(c, n > 3 ? 1500 : 4000);
    if (oldu) {
      const { sinyal, kod } = await c.cikti;
      if (sinyal !== 'SIGKILL' && kod !== 1) denet(`${ad} ${n}: beklenen ölüm`, false, `${sinyal} ${kod} ${c.hatalar.slice(0, 300)}`);
      kac++; olum++;
      const i = calistir({ kok: x.kok, oldur: { n: n % 3 + 1, once: !once } });
      if (await olene(i, 700)) olum++; else await i.oldur();
    } else await c.kapat();
    const once2 = c.l.find(m => m.alim) ?? once_;
    await x.projeAc();
    if (a.cocuk?.kaydet !== undefined) { if (once2) kaydetti(once2.alim, a.cocuk.tohum); else for (const t of x.p.alimlar) if (!alimlar.has(t.id)) kaydetti(t.id, a.cocuk.tohum); }
    await a.sonra?.(`${ad} ${once ? 'önce' : 'sonra'} ${n}`);
    await denetle(`${ad} ${once ? 'önce' : 'sonra'} ${n}`);
    if (!oldu || n > 25) break;
  }
  denet(`${ad}: her defter yazmasında öldürüldü`, kac >= 4, `${kac} ölüm`);
}

try {
  await tur('oyuncu kaydeder', o, () => ({ cocuk: { kaydet: tohum % 4, tohum: ++tohum } }));
  await tur('yönetmen alır', y, () => ({ cocuk: null, karsi: async () => { const t = ++tohum; kaydetti(await o.kaydet(o.replik(t % 4).id, t), t); } }));
  const esit = async (ad, yazi) => { await kadar(`${ad}: metin`, () => o.replik(1).metin === yazi, 30_000); denet(`${ad}: metin gitti`, o.p.replikler.length === 4); };
  await tur('yönetmen metin değiştirir', y, () => { const yazi = `Metin ${++tohum}`; return { cocuk: { metin: 1, yazi }, sonra: async ad => { if (y.replik(1).metin !== yazi) await y.metin(1, yazi); await esit(ad, yazi); } }; });
  await tur('oyuncu metin alır', o, () => { const yazi = `Alınan ${++tohum}`; return { cocuk: null, karsi: () => y.metin(1, yazi), sonra: ad => esit(ad, yazi) }; });
  for (let i = 0; i < 12; i++) {
    await o.kapat();
    const c = calistir({ kok: o.kok, is: { kaydet: i % 4, tohum: ++tohum } });
    const { alim } = await kadar('kaydetti', () => c.l.find(m => m.alim), 30_000);
    kaydetti(alim, tohum);
    await bekle(Math.random() * 500); await c.oldur(); olum++;
    await o.projeAc(); await denetle(`rastgele an ${i}`);
  }
} catch (e) { hata++; console.log('KALDI ', e); }
await o.kapat(); await y.kapat(); await s.dur();
console.log(`${olum} ölüm, ${alimlar.size} kayıt, ${hata} hata`);
fs.rmSync(kok, { recursive: true, force: true, maxRetries: 5 });
process.exit(hata ? 1 : 0);
