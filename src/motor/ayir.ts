import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { AyirDosyasi, IzOlcumu, MiksGoruntusu, MiksKlibi } from '../ortak/sozlesme.ts';
import { DEPO_BAYT, ornekKodla, wavBasligiYaz, type Depo } from '../cekirdek/wav.ts';
import { Yukseklik } from '../cekirdek/yukseklik.ts';
import { dosyaAkisi } from './aktar.ts';
import type { Efektler } from './efekt.ts';
import type { KaynakOku } from './karistir.ts';
import type { Okuyucu } from './okuyucu.ts';
import { KUYRUKSUZ, kuyrukBoyu, sondur } from './kuyruk.ts';
import { ornekleyici } from './ornekleyici.ts';
import { nefes, Vazgecildi } from './yaz.ts';

const BLOK = 4096, DILIM = 32, YARIM_ESKI_MS = 10 * 60_000;
export interface AyirIsi { goruntu: MiksGoruntusu; klasor: string; dosyalar: AyirDosyasi[]; bit: 24 | 32; islenmis: boolean; son: number }
export interface AyirSonucu { kare: number; tepe: number; kirpilan: number; kirpilanlar: number[]; olcumler: IzOlcumu[]; uyarilar: string[]; kuyruk?: number }

const yarimMi = (ad: string): boolean => /^\..+\.[0-9a-f]{8}\.yarim$/.test(ad);
const bekle = (ms: number): Promise<void> => new Promise(c => setTimeout(c, ms));

export function eskiYarimlariSil(ust: string, taban: string): void {
  try {
    for (const a of fs.readdirSync(ust)) {
      if (a !== taban && !(a.startsWith(`${taban} `) && /^\d+$/.test(a.slice(taban.length + 1)))) continue;
      const k = path.join(ust, a), s = fs.lstatSync(k);
      if (!s.isDirectory()) continue;
      const l = fs.readdirSync(k).map(x => path.join(k, x));
      if (!l.every(y => yarimMi(path.basename(y)) && fs.lstatSync(y).isFile() && Date.now() - fs.lstatSync(y).mtimeMs > YARIM_ESKI_MS) || Date.now() - s.mtimeMs < YARIM_ESKI_MS) continue;
      for (const y of l) fs.unlinkSync(y);
      fs.rmdirSync(k);
    }
  } catch { }
}
export function ayirTemizle(klasor: string, adlar: readonly string[]): void {
  const bizim = new Set(adlar);
  try {
    for (const a of fs.readdirSync(klasor)) if (bizim.has(a) || (yarimMi(a) && bizim.has(a.slice(1, -15)))) try { fs.unlinkSync(path.join(klasor, a)); } catch (e) { console.error('Yarım WAV silinemedi:', (e as NodeJS.ErrnoException).code); }
    fs.rmdirSync(klasor);
  } catch { }
}

export function hamKat(g: MiksGoruntusu, klipler: readonly MiksKlibi[], konum: number, kare: number, kanal: number, oku: KaynakOku, cikis: Float32Array): void {
  cikis.fill(0, 0, kare * kanal);
  for (const k of klipler) {
    const bas = Math.max(konum, k.bas), n = Math.min(konum + kare, k.bas + k.uzunluk) - bas;
    if (n <= 0) continue;
    const i = g.kaynaklar.findIndex(x => x.id === k.kaynak), s = g.kaynaklar[i]!, kk = s.kanal, ici = bas - k.bas;
    let v: Float32Array | null;
    if (s.oran === g.oran) v = oku(i, Math.round(k.kaynakBas) + ici, n);
    else {
      const o = ornekleyici(s.oran, g.oran), p = Math.round(k.kaynakBas * o.payda) + ici * o.pay, ilk = Math.floor(p / o.payda), sonK = Math.floor((p + (n - 1) * o.pay) / o.payda);
      const ham = oku(i, ilk - o.yari + 1, sonK - ilk + 2 * o.yari);
      v = ham && new Float32Array(n * kk);
      if (ham && v) o.cevir(ham, kk, p - ilk * o.payda, n, v);
    }
    const a = (bas - konum) * kanal;
    for (let x = 0; x < n; x++) for (let c = 0; c < kanal; c++) cikis[a + x * kanal + c] = !v ? 0 : kk === 1 ? (c < 2 ? v[x]! : 0) : c < kk ? v[x * kk + c]! : 0;
  }
}

async function adKoy(eski: string, yeni: string): Promise<void> {
  for (let n = 0; ; n++) try { return await fs.promises.rename(eski, yeni); } catch (e) {
    if (n >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    await bekle(250);
  }
}

export async function ayir(k: AyirIsi, okuyucu: Okuyucu, e: Efektler | null, dursun: () => boolean, caliyor: () => boolean, ilerle: (oran: number) => void): Promise<AyirSonucu> {
  const g = k.goruntu, adlar = k.dosyalar.map(d => d.ad), depo: Depo = k.bit === 24 ? 's24' : 'f32', kirpilanlar: number[] = [], gecici: string[] = [];
  if (!(k.son > 0) || !k.dosyalar.length) throw new Error('aralık boş');
  if (new Set(adlar.map(a => a.toLowerCase())).size !== adlar.length) throw new Error('dosya adları çakışıyor');
  const bak = (): void => { if (dursun()) throw new Vazgecildi(); };
  const olcumler: IzOlcumu[] = [], uyarilar = new Set<string>(), dinlen = nefes(caliyor);
  let kare = k.son, tepe = 0, kirpilan = 0, sonIleti = 0, bitti = 0, olcum = 0, tamam = false;
  await fs.promises.mkdir(k.klasor);
  try {
    for (const d of k.dosyalar) for (const id of new Set(g.klipler.filter(x => x.iz === d.iz).map(x => x.kaynak))) {
      const s = g.kaynaklar.find(x => x.id === id)!, h = await okuyucu.ac(s), iz = `“${path.basename(d.ad, '.wav')}” izindeki bir ses dosyası`;
      if (h) throw new Error(`${iz} açılamadı (${h})`);
      if (okuyucu.kareSayisi(s.yol) < s.kare) throw new Error(`${iz} eksik, sonu yok`);
    }
    const oku: KaynakOku = (kaynak, bas, n) => { const v = okuyucu.al(g.kaynaklar[kaynak]!.yol, bas, n, true); if (!v) throw new Error('ses dosyası okunamadı'); return v; };
    const secili = new Set(k.dosyalar.map(d => d.iz)), kalan = k.islenmis ? await kuyrukBoyu(e, { ...g, izler: g.izler.map((z, i) => secili.has(i) ? z : { ...z, sustur: true }) }, oku, k.son, { caliyor, dinlen, vazgecti: dursun, ilerle: (v, t) => { olcum = v / (t + k.son); ilerle(olcum / k.dosyalar.length); } }) : KUYRUKSUZ;
    kare += kalan.kare;
    for (const d of k.dosyalar) {
      const klipler = g.klipler.map((x, sira) => ({ x, sira })).filter(({ x }) => x.iz === d.iz && x.uzunluk > 0).sort((a, b) => a.x.kat - b.x.kat || a.sira - b.sira).map(({ x }) => x);
      const tek: MiksGoruntusu = { ...g, izler: [g.izler[d.iz]!], klipler: g.klipler.filter(x => x.iz === d.iz).map(x => ({ ...x, iz: 0 })) };
      const { kanal } = d, blok = kanal * DEPO_BAYT[depo], baslik = wavBasligiYaz({ oran: g.oran, kanal, kare, depo }), y = path.join(k.klasor, `.${d.ad}.${randomBytes(4).toString('hex')}.yarim`), f = new Float32Array(BLOK * Math.max(2, kanal));
      const yukseklik = new Yukseklik(g.oran), akis = k.islenmis ? dosyaAkisi(e, tek, oku, 0) : null;
      let buKirpilan = 0, buTepe = 0;
      const h = await fs.promises.open(y, 'wx');
      gecici.push(y);
      try {
        await h.write(baslik, 0, baslik.length, 0);
        for (let n = 0; n < kare;) {
          bak();
          const bu = Math.min(BLOK * DILIM, kare - n), cikis = new Uint8Array(bu * blok);
          if (akis?.zincirli || klipler.some(x => x.bas < n + bu && x.bas + x.uzunluk > n)) for (let i = 0; i < bu;) {
            const m = Math.min(caliyor() ? BLOK / 8 : BLOK, bu - i), t = f.subarray(0, m * kanal);
            if (!akis) hamKat(g, klipler, n + i, m, kanal, oku, t);
            else { const c = f.subarray(0, m * 2); akis.uret(n + i, m, c); if (kalan.sonme) sondur(c, 2, kare - n - i, kalan.sonme); if (kanal === 1) for (let x = 0; x < m; x++) f[x] = f[2 * x]!; }
            for (let x = 0; x < t.length; x++) { const a = Math.abs(t[x]!); if (a > buTepe) buTepe = a; if (a > 1 && k.bit !== 32) buKirpilan++; }
            yukseklik.ekle(t, kanal);
            ornekKodla(t, depo, cikis.subarray(i * blok, (i + m) * blok));
            i += m;
            await dinlen(); bak();
          } else yukseklik.ekle(new Float32Array(bu * kanal), kanal);
          for (let o = 0; o < cikis.length;) o += (await h.write(cikis, o, cikis.length - o, baslik.length + n * blok + o)).bytesWritten;
          n += bu;
          const s = performance.now();
          if (s - sonIleti > 100) { sonIleti = s; ilerle((bitti + (bitti ? n / kare : olcum + (1 - olcum) * n / kare)) / k.dosyalar.length); }
        }
        if (kare * blok % 2) await h.write(new Uint8Array(1), 0, 1, baslik.length + kare * blok);
        await h.sync();
      } finally { akis?.sil(); await h.close(); }
      bitti++; kirpilan += buKirpilan; tepe = Math.max(tepe, buTepe);
      olcumler.push({ iz: d.iz, tepe: buTepe, lufs: yukseklik.lufs });
      for (const u of akis?.sorunlar ?? []) uyarilar.add(u);
      if (buKirpilan) kirpilanlar.push(d.iz);
    }
    for (const [i, y] of gecici.entries()) { bak(); await adKoy(y, path.join(k.klasor, adlar[i]!)); }
    tamam = true;
  } finally { if (!tamam) ayirTemizle(k.klasor, adlar); }
  return { kare, tepe, kirpilan, kirpilanlar, olcumler, uyarilar: [...uyarilar], ...(kare > k.son ? { kuyruk: kare - k.son } : {}) };
}
