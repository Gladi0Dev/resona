import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { Efektler, type ZincirDugumu } from '../../src/motor/efekt.ts';
import { IzZinciri } from '../../src/motor/izZinciri.ts';

const ORAN = 48000;
let gecen = 0, kalan = 0;
const kalanlar: string[] = [];
const bekle = (k: boolean, ad: string): void => { if (k) gecen++; else { kalan++; kalanlar.push(ad); console.log(`    KALDI ${ad}`); } };
const olc = (ad: string, d: number, birim: string): void => console.log(`    ${ad}: ${Number(d.toPrecision(4))} ${birim}`);
const atar = (f: () => unknown): string | null => { try { f(); return null; } catch (e) { return (e as { code?: string }).code ?? 'kodsuz'; } };
const db = (x: number): number => 20 * Math.log10(Math.max(x, 1e-12));

function gurultu(kare: number, seviye: number, tohum = 1): Float32Array {
  let s = tohum >>> 0 || 1;
  return Float32Array.from({ length: kare }, () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return seviye * ((s >>> 0) / 2147483648 - 1); });
}
function konusmaGibi(kare: number): Float32Array {
  const g = gurultu(kare, 0.002, 7);
  for (let i = 0; i < kare; i++) {
    const t = i / ORAN, hece = Math.max(0, Math.sin(2 * Math.PI * 2.3 * t)) * (Math.sin(2 * Math.PI * 0.21 * t) > -0.3 ? 1 : 0);
    g[i] = g[i]! + hece * (0.22 * Math.sin(2 * Math.PI * 140 * t) + 0.1 * Math.sin(2 * Math.PI * 840 * t) + 0.05 * Math.sin(2 * Math.PI * 2660 * t));
  }
  return g;
}
const okuyan = (kanallar: Float32Array[]) => (bas: number, kare: number, h: Float32Array): void => {
  kanallar.forEach((k, i) => { for (let j = Math.max(0, -bas); j < kare && bas + j < k.length; j++) h[i * kare + j] = k[bas + j]!; });
};
function fark(a: Float32Array, b: Float32Array, bas = 0, son = Math.min(a.length, b.length)): number {
  let e = 0;
  for (let i = bas; i < son; i++) e = Math.max(e, Math.abs(a[i]! - b[i]!));
  return e;
}
function basamak(v: Float32Array, bas: number, son: number): number {
  let e = 0;
  for (let i = Math.max(bas, 3); i < son; i++) e = Math.max(e, Math.abs(v[i]! - 3 * v[i - 1]! + 3 * v[i - 2]! - v[i - 3]!) / 3);
  return e;
}
function cal(iz: IzZinciri, kanal: number, bas: number, son: number, boylar: () => number, once?: (konum: number) => void): Float32Array[] {
  const c = Array.from({ length: kanal }, () => new Float32Array(son - bas));
  for (let p = bas; p < son;) {
    const n = Math.min(boylar(), son - p), t = new Float32Array(n * kanal);
    once?.(p);
    iz.uret(p, n, t);
    c.forEach((k, i) => k.set(t.subarray(i * n, (i + 1) * n), p - bas));
    p += n;
  }
  return c;
}
const dugum = (kimlik: string, ayar: Record<string, number> = {}, etkin = true): ZincirDugumu => ({ kimlik, ayar, etkin, karisim: 1 });
const DUBLAJ = [dugum('gurultu-kapisi', { esik: -55 }), dugum('klasik-suzgec', { frekans: 80 }), dugum('grafik-eq', { uzunluk: 1001 }), dugum('kompresor'), dugum('yanki', { islak: -12 }), dugum('limiter')];

export const sinamalar: [string, (e: Efektler, yol: string) => unknown][] = [
  ['liste ve degerler', e => {
    bekle(e.liste.length > 20 && !e.liste.some(t => t.kimlik === 'suzgec'), 'urunde ornek efekt yok');
    bekle(new Set(e.liste.map(t => t.kimlik)).size === e.liste.length, 'kimlikler tek');
    const k = e.tanim('kompresor');
    bekle(k.ad === 'Kompresör' && k.yetenek.has('canli') && !k.yetenek.has('ogrenir'), 'Turkce ad ve yetenek');
    bekle(e.degerler('kompresor', { oran: 7, __proto__: null } as never)[e.sira('kompresor', 'oran')] === 7, 'ayar adi');
    bekle(e.degerler('kompresor', { oran: NaN })[e.sira('kompresor', 'oran')] === 4, 'NaN yerine varsayilan');
    bekle(atar(() => e.tanim('yok')) === 'bulunamadi', 'olmayan efekt');
    for (const t of e.liste) for (const p of t.parametreler) bekle(p.tur !== 'secim' || p.secenekler.length === p.encok + 1 && p.secenekler.every(s => s.length > 0), `${t.kimlik}/${p.kimlik} secenekleri`);
  }],
  ['bozuk cagri hata verir, sureci dusurmez', e => {
    const h = (e as unknown as { ham: Record<string, (...a: unknown[]) => unknown> }).ham;
    const z = e.zincir([dugum('kompresor')], ORAN, 2);
    const f = new Float32Array(256);
    bekle(atar(() => z.isle(f, f, 512)) === 'arguman', 'kisa dizi');
    bekle(atar(() => z.isle(new Float64Array(256) as never, f, 128)) === 'arguman', 'yanlis tur');
    const kopuk = new Float32Array(256); structuredClone(kopuk.buffer, { transfer: [kopuk.buffer] });
    bekle(atar(() => z.isle(kopuk, f, 128)) === 'arguman', 'kopuk dizi');
    bekle(atar(() => z.isle(f, f, -1)) !== null && atar(() => z.isle(f, f, 1.5)) !== null && atar(() => z.isle(f, f, NaN)) !== null, 'bozuk kare');
    bekle(atar(() => e.zincir([dugum('normalize')], ORAN, 2)) === 'destekYok', 'canli olmayan efekt');
    bekle(atar(() => e.zincir([dugum('kompresor')], ORAN, 99)) === 'arguman', 'kanal siniri');
    z.sil(); z.sil();
    bekle(atar(() => z.isle(f, f, 128)) === 'arguman', 'silinen zincir');
    const deger = [undefined, null, 0, -1, 1, 2, 1e9, NaN, Infinity, 'kompresor', '', {}, [], [1], ['kompresor'], f, new Float64Array(3), new Uint8Array(2), [f], [new Float64Array(8)], true, Symbol('x'), 10n, () => 1];
    let s = 12345, cagri = 0;
    const r = (n: number): number => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; };
    for (let i = 0; i < 40000; i++) {
      const ad = Object.keys(h)[r(Object.keys(h).length)]!;
      try { const v = h[ad]!(...Array.from({ length: r(9) }, () => deger[r(deger.length)])); (v as { soz?: Promise<unknown> } | undefined)?.soz?.catch(() => {}); } catch { }
      cagri++;
    }
    bekle(cagri === 40000, 'rastgele cagrilar');
  }],
  ['calma ile disa aktarma ayni ses', e => {
    const g = [konusmaGibi(ORAN * 6), gurultu(ORAN * 6, 0.05, 3)];
    const a = new IzZinciri(e, DUBLAJ, ORAN, 2, okuyan(g)), b = new IzZinciri(e, DUBLAJ, ORAN, 2, okuyan(g));
    let s = 9;
    const calan = cal(a, 2, 0, ORAN * 6, () => { s = (s * 48271) % 2147483647; return 1 + s % 1500; });
    const dosya = cal(b, 2, 0, ORAN * 6, () => 4096);
    bekle(fark(calan[0]!, dosya[0]!) === 0 && fark(calan[1]!, dosya[1]!) === 0, 'bit duzeyinde ayni');
    olc('gecikme (telafi edildi)', a.gecikme, 'ornek');
    const t = performance.now();
    const sonra = cal(a, 2, ORAN * 3, ORAN * 6, () => 512);
    olc('ortadan baslama ve 3 sn uretme', performance.now() - t, 'ms');
    const f = Math.max(fark(sonra[0]!, dosya[0]!.subarray(ORAN * 3)), fark(sonra[1]!, dosya[1]!.subarray(ORAN * 3)));
    olc('ortadan baslayinca bastan calmaya gore en buyuk fark', db(f), 'dBFS');
    bekle(f < 1e-3, 'ortadan baslama');
    a.sil(); b.sil();
  }],
  ['gecikme telafisi: parca islemiyle ayni yer', async e => {
    const g = [konusmaGibi(ORAN * 3), konusmaGibi(ORAN * 3)];
    for (const l of [[dugum('kompresor')], [dugum('limiter')], [dugum('grafik-eq')], [dugum('kompresor'), dugum('bas-tiz', { bas: 5 }), dugum('limiter')], DUBLAJ]) {
      let p = g;
      for (const d of l) p = (await e.parca({ efekt: d.kimlik, ayar: d.ayar, oran: ORAN, kanallar: p })).kanallar;
      const iz = new IzZinciri(e, l, ORAN, 2, okuyan(g));
      const f = fark(cal(iz, 2, 0, ORAN * 3, () => 512)[0]!, p[0]!);
      bekle(f < 2e-5, `${l.map(d => d.kimlik).join('+')} farki ${f}`);
      iz.sil();
    }
  }],
  ['calarken ayar, ekleme, cikarma, siralama: basamak yok', e => {
    const N = ORAN * 6, g = Float32Array.from({ length: N }, (_, i) => 0.25 * Math.min(1, i / 9600) ** 2 * Math.sin(2 * Math.PI * 220 * i / ORAN));
    const A = [dugum('bas-tiz'), dugum('kompresor')];
    const durumlar: [string, ZincirDugumu[]][] = [
      ['kompresor surgusu', [dugum('bas-tiz'), dugum('kompresor', { esik: -30 })]],
      ['iki surgu birden', [dugum('bas-tiz', { bas: 12 }), dugum('kompresor', { esik: -30 })]],
      ['gecikmeyi buyuten on bakis', [dugum('bas-tiz'), dugum('kompresor', { 'on-bakis': 60 })]],
      ['karisim', [dugum('bas-tiz', { bas: 0 }), { ...dugum('kompresor'), karisim: 0.3 }]],
      ['ekleme', [...A, dugum('yanki'), dugum('limiter')]],
      ['cikarma', [dugum('kompresor')]],
      ['siralama', [dugum('kompresor'), dugum('bas-tiz')]],
      ['kapatma', [dugum('bas-tiz'), dugum('kompresor', {}, false)]],
      ['hepsini cikarma', []]];
    const yukselen = Float32Array.from(g, (x, i) => x * (1 + 2.4 * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, (i - 512 * 180) / 960))))));
    const sabit = new IzZinciri(e, [dugum('kompresor')], ORAN, 1, okuyan([yukselen]));
    const atak = basamak(cal(sabit, 1, 0, N, () => 512)[0]!, 512 * 180, N); sabit.sil();
    olc('olcek: ayari hic degismeyen kompresore 20 ms icinde 11 dB yukselen ses', db(atak), 'dB');
    for (const [ad, B] of durumlar) {
      const iz = new IzZinciri(e, A, ORAN, 1, okuyan([g]));
      const c = cal(iz, 1, 0, N, () => 512, p => { if (p === 512 * 180) iz.dugumler(B); })[0]!;
      const ref = new IzZinciri(e, B, ORAN, 1, okuyan([g]));
      const r = cal(ref, 1, 0, N, () => 512)[0]!;
      const duragan = Math.max(basamak(c, ORAN, 512 * 180), basamak(r, ORAN * 4, N));
      const b = Math.max(0, basamak(c, 512 * 180, N) - 2 * duragan);
      olc(`${ad}, duragan sesin ustundeki basamak`, db(b), 'dB');
      bekle(b <= (ad === 'iki surgu birden' ? atak : 1e-4), `${ad}: basamak`);
      const f = fark(c, r, ORAN * 5, N);
      bekle(f < 1e-4, `${ad}: son ayarin sesinden fark ${f}`);
      bekle(iz.gecikme >= ref.gecikme, `${ad}: gecikme`);
      iz.sil(); ref.sil();
    }
  }],
  ['konusunca muzigi kisma', e => {
    const N = ORAN * 8, muzik = gurultu(N, 0.2, 4), soz = new Float32Array(N);
    for (let i = ORAN * 3; i < ORAN * 5; i++) soz[i] = 0.3 * Math.sin(2 * Math.PI * 200 * i / ORAN);
    const iz = new IzZinciri(e, [dugum('otomatik-kisma')], ORAN, 1, okuyan([muzik]), okuyan([soz]));
    const c = cal(iz, 1, 0, N, () => 512)[0]!;
    bekle(fark(c, muzik, 0, ORAN * 2) === 0, 'once degismez');
    const oran = c[ORAN * 4]! / muzik[ORAN * 4]!;
    olc('konusurken muzik', db(Math.abs(oran)), 'dB');
    bekle(Math.abs(db(Math.abs(oran)) + 12) < 0.1, '12 dB kisma, zamaninda');
    iz.sil();
  }],
  ['bekletmeyen parca isi: ogrenme, ilerleme, iptal', async e => {
    const N = ORAN * 60, g = [konusmaGibi(N)], sessiz = [gurultu(ORAN, 0.002, 21)];
    const profil = await e.ogren({ efekt: 'gurultu-azalt', oran: ORAN, kanallar: sessiz });
    bekle(profil.length > 100, 'profil');
    let bildirim = 0, enUzunBosluk = 0, son = performance.now();
    const nabiz = setInterval(() => { const t = performance.now(); enUzunBosluk = Math.max(enUzunBosluk, t - son); son = t; }, 5);
    const t = performance.now();
    const r = await e.parca({ efekt: 'gurultu-azalt', ayar: { azaltma: 12 }, oran: ORAN, kanallar: g, profil }, { ilerleme: () => { bildirim++; } });
    olc('60 sn mono gurultu azaltma', performance.now() - t, 'ms');
    clearInterval(nabiz);
    olc('bu sirada JS en cok bekledi', enUzunBosluk, 'ms');
    bekle(r.kanallar[0]!.length === N && fark(r.kanallar[0]!, g[0]!) > 0, 'islendi');
    olc('ilerleme bildirimi', bildirim, 'kez');
    const kod = await e.parca({ efekt: 'gurultu-azalt', oran: ORAN, kanallar: sessiz }).then(() => '', (h: { code: string }) => h.code);
    bekle(kod === 'profilYok', `profilsiz: ${kod}`);
    const d = new AbortController(); setTimeout(() => d.abort(), 60);
    const i = await e.parca({ efekt: 'gurultu-azalt', oran: ORAN, kanallar: [new Float32Array(N * 2)], profil }, { iptal: d.signal }).then(() => '', (h: { code: string }) => h.code);
    bekle(i === 'iptal', `iptal: ${i}`);
    const o = await e.parca({ efekt: 'ses-yuksekligi-olc', oran: ORAN, kanallar: g });
    bekle(Number.isFinite(o.olcumler['lufs']), 'olcum adlari'); olc('olculen', o.olcumler['lufs']!, 'LUFS');
    const s = await e.parca({ efekt: 'sessizlik', oran: ORAN, kanallar: g });
    bekle(s.araliklar.length > 0 && fark(s.kanallar[0]!, g[0]!) === 0, 'araliklar'); olc('bulunan sessizlik', s.araliklar.length, '');
  }],
  ['ayni anda iki parca isi tek tek calismayla ayni', async e => {
    const g = [konusmaGibi(ORAN * 4), konusmaGibi(ORAN * 4)];
    const profil = await e.ogren({ efekt: 'gurultu-azalt', oran: ORAN, kanallar: [gurultu(ORAN, 0.002, 21), gurultu(ORAN, 0.002, 22)] });
    const isler = e.liste.filter(t => t.kimlik !== 'onar').map(t => ({ efekt: t.kimlik, oran: ORAN, kanallar: g, ...(t.kimlik === 'gurultu-azalt' ? { profil } : {}) }));
    isler.push({ efekt: 'onar', oran: ORAN, kanallar: g, bas: 5000, son: 5100 } as never);
    const sonuc = async (i: (typeof isler)[number]): Promise<Float32Array | string> => e.parca(i).then(r => r.kanallar[0]!, (h: { code: string }) => h.code);
    const tek: (Float32Array | string)[] = [];
    for (const i of isler) tek.push(await sonuc(i));
    for (let k = 0; k < isler.length; k++) {
      const j = (k * 7 + 3) % isler.length, [a, b] = await Promise.all([sonuc(isler[k]!), sonuc(isler[j]!)]);
      for (const [x, y, ad] of [[a, tek[k]!, isler[k]!.efekt], [b, tek[j]!, isler[j]!.efekt]] as const) bekle(typeof x === 'string' || typeof y === 'string' ? x === y : x.length === y.length && fark(x, y) === 0, `${ad} yan yana`);
    }
  }],
  ['gecersiz efekt izi susturmaz', e => {
    const ses = okuyan([konusmaGibi(ORAN * 2), konusmaGibi(ORAN * 2)]), a = new IzZinciri(e, [dugum('kompresor')], ORAN, 2, ses), b = new IzZinciri(e, [dugum('kompresor')], ORAN, 2, ses);
    const x = new Float32Array(1024), y = new Float32Array(1024);
    let ayni = true;
    for (let i = 0; i < 100; i++) {
      if (i === 10 || i === 50) for (const k of ['yok-boyle', 'normalize']) { let kod = ''; try { a.dugumler([dugum('kompresor'), { kimlik: k, etkin: true, karisim: 1, ayar: {} }]); } catch (h) { kod = (h as { code: string }).code; } bekle(kod === (k === 'normalize' ? 'destek-yok' : 'bulunamadi'), `${k} geri cevrilir: ${kod}`); }
      a.uret(i * 512, 512, x); b.uret(i * 512, 512, y); ayni = ayni && fark(x, y) === 0;
    }
    bekle(ayni, 'ses degismez'); a.sil(); b.sil();
    let kod = ''; try { new IzZinciri(e, [{ kimlik: 'normalize', etkin: true, karisim: 1, ayar: {} }], ORAN, 2, ses); } catch (h) { kod = (h as { code: string }).code; } bekle(kod === 'destek-yok', 'kurarken geri cevrilir');
  }],
  ['ortusen diziler ve kanal siniri', async e => {
    const z = e.zincir([dugum('kompresor')], ORAN, 2, 512), t = new Float32Array(3000), at = (f: () => void): boolean => { try { f(); return false; } catch { return true; } };
    bekle(at(() => z.isle(t.subarray(0, 1024), t.subarray(100, 1124), 512)), 'kismen ortusen geri cevrilir');
    bekle(!at(() => z.isle(t.subarray(0, 1024), t.subarray(0, 1024), 512)), 'yerinde islem olur');
    bekle(!at(() => z.isle(t.subarray(0, 1024), t.subarray(1024, 2048), 512)), 'yan yana olur'); z.sil();
    const buyuk = new Float32Array(1 << 20), once = process.memoryUsage().rss;
    let kod = ''; try { await e.parca({ efekt: 'kazanc', oran: ORAN, kanallar: Array.from({ length: 512 }, () => buyuk) }); } catch (h) { kod = String((h as { code: string }).code); }
    bekle(kod === 'arguman' && process.memoryUsage().rss - once < 100 * 1048576, `kanal siniri kopyadan once: ${kod}`);
  }],
  ['is surerken is parcacigi kapanir', async (_, yol) => {
    for (let i = 0; i < 3; i++) {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { yol } });
      await new Promise<void>((c, r) => { w.once('message', () => c()); w.once('error', r); });
      await w.terminate();
    }
    bekle(true, 'kapandi');
  }],
  ['bellek: ac kapa', e => {
    const f = new Float32Array(1024);
    const tur = (n: number): void => { for (let i = 0; i < n; i++) { const z = e.zincir(DUBLAJ, ORAN, 2, 512); z.isle(f, f, 512); z.sil(); } };
    tur(30);
    const once = process.memoryUsage().rss; tur(150);
    const artis = (process.memoryUsage().rss - once) / 1048576;
    olc('150 zincir acip kapatinca artis', artis, 'MB');
    bekle(artis < 20, 'bellek');
  }],
  ['yuk', e => {
    const izler = 25, tur = ORAN * 4 / 512 | 0, f = new Float32Array(1024), c = new Float32Array(1024);
    for (let i = 0; i < f.length; i++) f[i] = 0.2 * Math.sin(i / 20);
    const dene = (ad: string, l: ZincirDugumu[]): void => {
      const z = Array.from({ length: izler }, () => e.zincir(l, ORAN, 2, 512));
      const sure: number[] = [];
      for (let t = 0; t < tur; t++) { const b = performance.now(); for (const x of z) x.isle(f, c, 512); sure.push(performance.now() - b); }
      z.forEach(x => x.sil()); sure.sort((a, b) => a - b);
      const ort = sure.reduce((a, b) => a + b) / tur;
      console.log(`    25 stereo iz, ${ad}: 10,67 ms'lik blok ortalama ${ort.toFixed(2)} ms, %99 ${sure[Math.floor(tur * 0.99)]!.toFixed(2)} ms, en uzun ${sure.at(-1)!.toFixed(2)} ms`);
      bekle(ort < 10.67, ad);
    };
    dene('kapi+suzgec+kompresor+sinirlayici', [dugum('gurultu-kapisi'), dugum('klasik-suzgec'), dugum('kompresor'), dugum('limiter')]);
    dene('grafik ekolayzer', [dugum('grafik-eq')]);
    dene('dublaj zinciri (6 efekt)', DUBLAJ);
    const ses = okuyan([konusmaGibi(ORAN * 4), konusmaGibi(ORAN * 4)]), t512 = new Float32Array(1024);
    for (const [ad, l, kuyruk] of [['kapi+suzgec+kompresor+sinirlayici', [dugum('gurultu-kapisi'), dugum('klasik-suzgec'), dugum('kompresor'), dugum('limiter')], 2], ['dublaj zinciri', DUBLAJ, 2], ['dublaj zinciri, yanki kuyrugu 0,3 sn', DUBLAJ, 0.3]] as const) {
      const iz = new IzZinciri(e, [...l], ORAN, 2, ses, null, kuyruk), b = performance.now();
      for (let i = 0; i < 10; i++) iz.uret(ORAN * 3 + i, 512, t512);
      olc(`baska yere atlayinca bir izin isinmasi, ${ad}`, (performance.now() - b) / 10, 'ms');
      iz.sil();
    }
    const z = e.zincir([dugum('faz-cevir')], ORAN, 2, 512), b = performance.now();
    for (let i = 0; i < 100000; i++) z.isle(f, c, 512);
    olc('en hafif efektle bir cagri', (performance.now() - b) / 100, 'mikrosaniye');
    z.sil();
  }],
];

export async function tekSina(ad: string, e: Efektler, yol: string): Promise<string[]> {
  kalanlar.length = 0;
  await sinamalar.find(s => s[0] === ad)![1](e, yol);
  return [...kalanlar];
}

export async function sina(yol: string): Promise<number> {
  const e = new Efektler(yol);
  for (const [ad, f] of sinamalar) {
    const once = kalan, t = performance.now();
    console.log(`- kopru: ${ad}`);
    try { await f(e, yol); } catch (h) { bekle(false, `${ad}: ${(h as Error).stack}`); }
    console.log(`  ${kalan === once ? 'gecti' : 'KALDI'} (${Math.round(performance.now() - t)} ms)`);
  }
  console.log(`kopru (${process.versions.electron ? `Electron ${process.versions.electron}, ${process.type ?? 'node kipi'}` : `Node ${process.versions.node}`}): ${sinamalar.length} sinama, ${gecen} denetim gecti, ${kalan} kaldi`);
  return kalan;
}

if (!isMainThread && workerData?.yol) {
  const e = new Efektler(workerData.yol);
  void e.parca({ efekt: 'ses-yuksekligi', oran: ORAN, kanallar: [gurultu(ORAN * 30, 0.2)] });
  const { parentPort } = await import('node:worker_threads');
  parentPort!.postMessage(1);
} else if (process.argv[2]?.endsWith('.node')) {
  const k = await sina(process.argv[2]);
  setTimeout(() => process.exit(k ? 1 : 0), 100);
}
