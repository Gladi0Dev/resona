import { describe, expect, it } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { alimKur, alimYerlestir, belgeKur, izEkle, klipBol, klipTasi, sesEkle, srtEkle, uygula, videoEkle } from '../../src/cekirdek/islemler.ts';
import { karedenOrnek, kareyeCevir } from '../../src/cekirdek/zamanKodu.ts';
import type { Medya, Proje } from '../../src/ortak/proje.ts';
import { anlikKonum, Esleyici, hamKonum, kareOrtasi, videoSaniyesi } from '../../src/arayuz/mantik/esleme.ts';
import { cetvelAdimi, enSeyrek, EN_SIK, goster, kaydir, ornekte, pikselde, sigdir, yakinlastir } from '../../src/arayuz/mantik/gorunum.ts';
import { aktarUzunlugu, alimlari, altyazisi, eksikler, eksikReplikler, gezilen, hedefBul, ilerleme, imlectenHedef, replikAdi, replikYaz, sesPayi, suzulen, yerineSec, videoKaymasi, klipAlimi, komsu, kullanilan, projeUzunlugu, siradakiEksik, sirali } from '../../src/arayuz/mantik/replik.ts';
import { kontrast, turet } from '../../src/arayuz/mantik/renk.ts';
import { bolmeEngeli, cizimSirasi, KENARDAN_KESILMEZ, klipBul, secimTikla, tasimaFarki, yapis } from '../../src/arayuz/mantik/secim.ts';
import { IZ_BOY, izSirasi, izYerleri, paylastir } from '../../src/arayuz/mantik/yerlesim.ts';
import { bolge, mikrofonOlu, olcekYeri, sessizligiIzle, surguden, surguye, TAKIP_YOK, type SessizlikTakibi } from '../../src/arayuz/mantik/seviye.ts';
import { dbYaz, dosyadanAd, kareOku, kisaYol, kisaZaman, saatYaz, sayacYaz, tarihYaz, zamanOku } from '../../src/arayuz/mantik/yazim.ts';

const S = 48000, NTSC = { pay: 24000, payda: 1001 };
const kayit = (kare: number): Medya => ({ id: crypto.randomUUID(), ad: 'k', konum: { tur: 'proje', yol: `medya/kayit/${crypto.randomUUID()}.wav` }, boy: kare * 4 + 80, sha256: null, tur: 'kayit', ses: { oran: S, kanal: 1, ornekSayisi: kare, depo: 'f32' } });
const isle = (p: Proje, i: ReturnType<typeof srtEkle>): Proje => { if (!i) throw new Error('işlem kurulmadı'); return uygula(p, i, 'ileri'); };
const alim = (p: Proje, replik: string, konum: number, kare = S): Proje => { const m = kayit(kare), b = belgeKur(m); return isle(p, alimYerlestir(p, { medya: m, belge: b, alim: alimKur(m, b), replik, konum })); };
const ornekProje = (): Proje => isle(bosProje('a', S), srtEkle(bosProje('a', S), [[1000, 2000, 'Ayşe'], [3000, 4000, 'Can'], [5000, 6000, 'Ayşe']].map(([basMs, sonMs, konusan], i) => ({ no: i + 1, basMs: basMs as number, sonMs: sonMs as number, metin: `m${i + 1}`, konusan: konusan as string }))));

describe('zaman ve piksel', () => {
  it('yakınlaştırınca farenin altındaki nokta yerinde kalır', () => {
    let g = sigdir(600 * S, 1240, S);
    for (const [x, k] of [[700, 1.3], [80, 2], [1200, 1.1], [500, 8], [333, 40], [640, 0.7], [640, 0.2]] as const) {
      const once = g.bas + x * g.sik, y = yakinlastir(g, x, k, 600 * S, 1240, S);
      if (y.bas > 0 && y.bas + 1240 * y.sik < 600 * S * 1.1 - 1) expect(Math.abs(y.bas + x * y.sik - once)).toBeLessThan(1e-3);
      g = y;
    }
  });
  it('sınırları aşmaz: 1000 rastgele tekerlek', () => {
    let g = sigdir(90 * S, 900, S), t = 7;
    const r = (): number => (t = (t * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1000; i++) {
      g = r() < 0.6 ? yakinlastir(g, r() * 900, Math.exp((r() - 0.5) * 3), 90 * S, 900, S) : kaydir(g, (r() - 0.5) * 2000, 90 * S, 900, S);
      expect(g.sik).toBeGreaterThanOrEqual(EN_SIK); expect(g.sik).toBeLessThanOrEqual(enSeyrek(90 * S, 900, S) + 1e-9);
      expect(g.bas).toBeGreaterThanOrEqual(0); expect(g.bas + 900 * g.sik).toBeLessThanOrEqual(99 * S + 1e-3);
    }
  });
  it('piksel ve örnek gidip gelir, eksiye düşmez', () => {
    const g = { bas: 12345, sik: 37.5 };
    expect(ornekte(g, pikselde(g, 99999))).toBe(99999);
    expect(ornekte({ bas: 0, sik: 10 }, -50)).toBe(0);
  });
  it('imleç görünüyorsa görünüm değişmez, görünmüyorsa gelir; başa atmaz', () => {
    const g = { bas: 10 * S, sik: 480 };
    expect(goster(g, 12 * S, 1000)).toBe(g);
    const y = goster(g, 25 * S, 1000, true);
    expect(pikselde(y, 25 * S)).toBeCloseTo(50, 6);
    expect(pikselde(goster(g, 5 * S, 1000), 5 * S)).toBeGreaterThan(0);
  });
  it('cetvel yazıları üst üste binmez', () => {
    for (const sik of [0.25, 3, 48, 480, 5000, 48000, 400000]) { const { buyuk, kucuk } = cetvelAdimi(sik, S); expect((buyuk * S) / sik).toBeGreaterThanOrEqual(90); expect(Math.abs(buyuk / kucuk - Math.round(buyuk / kucuk))).toBeLessThan(1e-9); }
  });
});

describe('video eşleme', () => {
  const kare = 1001 / 24000;
  const oynat = (y: Esleyici, kare: number, gec: number, durma: number, sn = 8): { son: number[]; degisim: number } => {
    let video = y.baslamaPayi - gec, hiz = 1, degisim = 0, sonKare = -1; const son: number[] = [];
    y.basla(0);
    for (let t = 0; t < sn; t += 1 / 144) {
      const h = y.adim(t * 1000, kare);
      if (h === 'atla') { video = t; continue; }
      if (h !== hiz) { degisim++; if (hiz === 1) video -= durma; hiz = h; }
      video += hiz / 144;
      const k = Math.floor(video / kare);
      if (k !== sonKare) { sonKare = k; const f = t - k * kare; y.kare(t * 1000, f); if (t > sn - 2) son.push(f); }
    }
    return { son, degisim };
  };
  it('geç ya da erken başlayan görüntü sese oturur ve hız boşuna oynatılmaz', () => {
    for (const kare of [0.04, 1001 / 60000]) for (const gec of [0, 0.02, 0.06, 0.12]) for (const durma of [0.005, 0.025, 0.05]) {
      const { son, degisim } = oynat(new Esleyici(), kare, gec, durma);
      expect(Math.max(...son.map(Math.abs))).toBeLessThan(Math.max(0.02, kare * 0.5)); expect(degisim).toBeLessThanOrEqual(6);
    }
  });
  it('başlama gecikmesini öğrenir: sonraki çalmalarda hız hiç değişmez', () => {
    const y = new Esleyici(); for (let i = 0; i < 5; i++) oynat(y, 0.04, 0.1, 0.025);
    expect(oynat(y, 0.04, 0.1, 0.025).degisim).toBe(0);
  });
  it('oturmayan görüntüde sürekli oynamaz; çok uzaksa atlar', () => {
    const y = new Esleyici(); let degisim = 0, h0: number | string = 1; y.basla(0);
    for (let t = 0; t < 20000; t += 7) { const h = y.adim(t, 0.04); if (h !== h0) { degisim++; h0 = h; } y.kare(t, 0.1); }
    expect(degisim).toBeLessThan(20);
    const z = new Esleyici(); z.basla(0); for (let i = 0; i < 6; i++) z.kare(200 + i, 0.3); expect(z.adim(300, 0.04)).toBe('atla');
  });
  it('dururken gösterilen kare sayaçtaki karedir', () => {
    for (const hiz of [NTSC, { pay: 25, payda: 1 }, { pay: 30000, payda: 1001 }, { pay: 60000, payda: 1001 }]) for (let k = 0; k < 3000; k += 7) {
      const o = karedenOrnek(k, S, hiz), sn = kareOrtasi(videoSaniyesi({ bas: 0, uzunluk: 1e9, ilkKare: 0 }, o, S, hiz)!, hiz);
      expect(kareyeCevir(o, S, hiz)).toBe(k);
      expect(Math.floor((sn * hiz.pay) / hiz.payda)).toBe(k);
    }
  });
  it('video dışında null döner', () => {
    expect(videoSaniyesi({ bas: S, uzunluk: S, ilkKare: 0 }, 0, S, null)).toBeNull();
    expect(videoSaniyesi({ bas: S, uzunluk: S, ilkKare: 24 }, 1.5 * S, S, { pay: 24, payda: 1 })).toBeCloseTo(1.5);
  });
  it('saat arası dolar; olay kesilirse en çok 1 sn yürür; dururken kımıldamaz', () => {
    expect(anlikKonum({ caliyor: true, konum: 100, anMs: 1000 }, 1010, S)).toBe(580);
    expect(anlikKonum({ caliyor: true, konum: 0, anMs: 0 }, 60000, S)).toBe(S);
    expect(anlikKonum({ caliyor: false, konum: 77, anMs: 0 }, 60000, S)).toBe(77);
  });
  it('geri sayım videonun başından önceyse ham konum eksidir, ekrandaki konum 0’da bekler', () => {
    const s = { caliyor: true, konum: -2 * S, anMs: 1000 };
    expect(hamKonum(s, 1500, S)).toBe(-1.5 * S); expect(anlikKonum(s, 1500, S)).toBe(0);
    expect(hamKonum({ ...s, konum: -S / 2 }, 1600, S)).toBeCloseTo(S / 10); expect(anlikKonum({ ...s, konum: -S / 2 }, 1600, S)).toBeCloseTo(S / 10);
  });
});

describe('seçim', () => {
  const p0 = ornekProje(), r = sirali(p0), p = alim(alim(p0, r[0]!.id, S), r[2]!.id, 5 * S), g = { bas: 0, sik: 480 }, iz = p.klipler[0]!.iz, bos = new Set<string>();
  it('gövde, kenar ve boşluk', () => {
    expect(klipBul(p, iz, g, 150, bos)?.yer).toBe('govde');
    expect(klipBul(p, iz, g, 103, bos)?.yer).toBe('bas');
    expect(klipBul(p, iz, g, 197, bos)?.yer).toBe('son');
    expect(klipBul(p, iz, g, 300, bos)).toBeNull();
    expect(klipBul(p, p.izler[0]!.id, g, 150, bos)).toBeNull();
  });
  it('dar klibin gövdesi hep tutulur', () => { expect(klipBul(p, iz, { bas: 0, sik: 9600 }, 7.5, bos)?.yer).toBe('govde'); });
  it('üst üste gelenlerde en üstte çizilen seçilir', () => {
    const [a, b] = [p.klipler[0]!, p.klipler[1]!], q = isle(p, klipTasi(p, [b.id], -3.5 * S));
    expect(cizimSirasi(q.klipler).at(-1)!.id).toBe(b.id);
    expect(klipBul(q, iz, g, 175, bos)?.klip.id).toBe(b.id);
    expect(klipBul(q, iz, g, 198, new Set([a.id]))).toMatchObject({ yer: 'son', klip: { id: a.id } });
  });
  it('bölünen klibin birleşme yerinde seçili olanın kenarı tutulur', () => {
    const q = isle(p, klipBol(p, [p.klipler[0]!.id], 1.5 * S)), [sol, sag] = q.klipler.filter(k => k.bas < 3 * S).sort((x, y) => x.bas - y.bas);
    expect(klipBul(q, iz, g, 150, new Set([sol!.id]))).toMatchObject({ yer: 'son', klip: { id: sol!.id } });
    expect(klipBul(q, iz, g, 150, new Set([sag!.id]))).toMatchObject({ yer: 'bas', klip: { id: sag!.id } });
  });
  it('tıklama kümesi', () => {
    expect([...secimTikla(new Set(['a', 'b']), 'c', false)]).toEqual(['c']);
    expect(secimTikla(new Set(['a', 'b']), 'a', false).size).toBe(2);
    expect([...secimTikla(new Set(['a', 'b']), 'a', true)]).toEqual(['b']);
  });
  it('iz sırası: her izin yüksekliği ayrıdır, en altın altı yeni izdir', () => {
    const y = izYerleri(p.izler, 88, { [p.izler[0]!.id]: 200 }), n = p.izler.length;
    expect(izSirasi(y, 90, 0)).toBe(0); expect(izSirasi(y, 201, 0)).toBe(1); expect(izSirasi(y, 10, 200)).toBe(1); expect(izSirasi(y, -5, 0)).toBe(-1);
    expect(izSirasi(y, y.toplam - 1, 0)).toBe(n - 1); expect(izSirasi(y, y.toplam, 0)).toBe(n); expect(izSirasi(y, 5000, 0)).toBe(n);
    expect(izYerleri(p.izler, 5, { [p.izler[0]!.id]: 9999 }).boy.slice(0, 2)).toEqual([IZ_BOY[1], IZ_BOY[0]]);
  });
  it('çok dar klip de tıklanır: iki yanında pay vardır, kenarı kırpılmaz', () => {
    const d = { bas: 0, sik: 48000 };
    expect(klipBul(p, iz, d, 7, bos)).toMatchObject({ yer: 'govde' }); expect(klipBul(p, iz, d, 15, bos)).toBeNull();
  });
  it('bölünemeyince nedeni söylenir', () => {
    const k = p.klipler[0]!;
    expect(bolmeEngeli([k], 1.5 * S)).toBeNull(); expect(bolmeEngeli([k], k.bas)).toMatch(/içinde değil/); expect(bolmeEngeli([k], k.bas, KENARDAN_KESILMEZ)).toBe(KENARDAN_KESILMEZ);
    expect(bolmeEngeli([{ ...k, kilit: 'tam' }], 1.5 * S)).toMatch(/kilitli/);
    expect(bolmeEngeli([{ ...k, girisFade: { egri: 'kosinus', bukum: 0, capraz: false, uzunluk: S * 0.8 } }], 1.5 * S)).toMatch(/yumuşatılan/);
  });
  it('yapışma yalnız 8 piksel içinde', () => {
    expect(yapis([1000], 5000, [6100], { bas: 0, sik: 100 })).toEqual({ fark: 5100, nokta: 6100 });
    expect(yapis([1000], 5000, [7000], { bas: 0, sik: 100 })).toEqual({ fark: 5000, nokta: null });
  });
});

describe('klip taşıma (Y10)', () => {
  const g = { bas: 0, sik: 100 }, kenar = [10_000, 20_000], fark = (px: number, noktalar: number[] = [], baskaIz = false, serbest = false) => tasimaFarki(kenar, px * 100, noktalar, g, baskaIz, serbest);
  it('titreyen el klibi oynatmaz, yakındaki noktaya da çekmez', () => { for (const px of [-3, -1, 0, 2, 3]) expect(fark(px, [10_500])).toEqual({ fark: 0, nokta: null }); });
  it('başka ize inerken 12 pikselden az yana kayma zamanı değiştirmez', () => { expect(fark(11, [11_000], true).fark).toBe(0); expect(fark(-11, [], true).fark).toBe(0); expect(fark(13, [], true).fark).toBe(1300); });
  it('bilerek taşınan klip gider ve noktaya yapışır', () => { expect(fark(30).fark).toBe(3000); expect(fark(30, [13_200])).toEqual({ fark: 3200, nokta: 13_200 }); });
  it('Ctrl ile küçük adım serbesttir', () => { expect(fark(2, [10_500], false, true).fark).toBe(200); });
});

describe('yerleşim', () => {
  const l = [{ enAz: 200, varsayilan: 300, istenen: undefined }, { enAz: 250, varsayilan: 280, istenen: 900 as number | undefined }];
  it('istenen boy sığıyorsa aynen kalır, sığmıyorsa kısılır, büyüyünce geri gelir', () => {
    expect(paylastir(3000, 420, l).map(p => p.boy)).toEqual([300, 900]);
    const dar = paylastir(1100, 420, l);
    expect(dar[0]!.boy + dar[1]!.boy).toBeLessThanOrEqual(680); expect(dar[0]!.boy).toBeGreaterThanOrEqual(200); expect(dar[1]!.boy).toBeGreaterThanOrEqual(250);
    expect(paylastir(3000, 420, l)[1]!.boy).toBe(900);
  });
  it('en çok boya çekince de taşma olmaz; en azın altına inmez', () => {
    for (let en = 900; en < 3500; en += 37) for (const istenen of [0, 100, 500, 5000]) {
      const [a, b] = paylastir(en, 420, [{ ...l[0]!, istenen }, l[1]!]);
      expect(a!.boy).toBeGreaterThanOrEqual(200); expect(a!.boy + b!.boy + 420).toBeLessThanOrEqual(en); expect(a!.enCok + b!.boy + 420).toBeLessThanOrEqual(en);
    }
  });
});

describe('kayıt hedefi', () => {
  it('SRT olmadan: ilk kayıt yeni ize, sonraki aynı ize gider', () => {
    let p = bosProje('b', S);
    expect(hedefBul(p, null, null)).toMatchObject({ replik: null, iz: null, izAdi: 'Ses 1' });
    const m = kayit(S), b = belgeKur(m);
    p = isle(p, alimYerlestir(p, { medya: m, belge: b, alim: alimKur(m, b), replik: null, konum: 5 * S }));
    expect(hedefBul(p, null, null).iz?.id).toBe(p.klipler[0]!.iz);
    expect(replikAdi(p, p.replikler[0]!)).toBe('Kayıt 1');
  });
  it('R düğmesi açıkken replik değişmez, yalnız iz değişir', () => {
    const p0 = ornekProje(), r = sirali(p0)[0]!, p = isle(p0, izEkle(p0, 'İz 7')), iz = p.izler.at(-1)!;
    expect(hedefBul(p, r.id, null).izAdi).toBe('Ayşe');
    expect(hedefBul(p, r.id, iz.id)).toMatchObject({ replik: { id: r.id }, iz: { id: iz.id }, izAdi: 'İz 7' });
    expect(hedefBul(p, null, iz.id)).toMatchObject({ replik: null, izAdi: 'İz 7' });
  });
  it('imleçten kayıt da seçili repliğin izine gider; o kişinin izi yoksa ve R açıksa gerçek hedefi söyler', () => {
    const p0 = ornekProje(), [ayse, can] = sirali(p0) as [Proje['replikler'][0], Proje['replikler'][0]], p = alim(alim(p0, can.id, 3 * S), ayse.id, S), iz = (id: string): string => p.izler.find(z => z.id === id)!.ad;
    expect(hedefBul(p, null, null).izAdi).toBe('Ayşe');
    const h = imlectenHedef(p, can.id, null); expect(h.replik).toBeNull(); expect(iz(h.iz!.id)).toBe('Can'); expect(h.izAdi).toBe(hedefBul(p, can.id, null).izAdi);
    const q = alim(p0, ayse.id, S); expect(imlectenHedef(q, can.id, null).izAdi).toBe(hedefBul(q, null, null).izAdi);
    const r = isle(p, izEkle(p, 'İz 7')); expect(imlectenHedef(r, can.id, r.izler.at(-1)!.id).izAdi).toBe('İz 7');
  });
  it('metin ve kişi tek adımda yazılır, geri alınınca ikisi de döner', () => {
    const m = kayit(S), b = belgeKur(m), p0 = bosProje('b', S), p = isle(p0, alimYerlestir(p0, { medya: m, belge: b, alim: alimKur(m, b), replik: null, konum: 0 })), r = p.replikler[0]!;
    const i = replikYaz(p, r.id, ' Merhaba. ', 'Deniz')!, y = uygula(p, i, 'ileri');
    expect(replikAdi(y, y.replikler[0]!)).toBe('1 · Deniz'); expect(y.replikler[0]!.metin).toBe('Merhaba.');
    expect(uygula(y, i, 'geri')).toEqual(p);
    expect(replikYaz(y, r.id, 'Merhaba.', 'Deniz')).toBeNull(); expect(replikYaz(y, r.id, 'Merhaba.', '')).toBeNull();
  });
  it('videonun kayan sesi bulunur, yerine konunca biter', () => {
    const v: Medya = { ...kayit(1), tur: 'video', video: { en: 2, boy: 2, hiz: null, kareSayisi: null } }; delete v.ses;
    const s: Medya = { ...kayit(10 * S), tur: 'acilmis', uretim: { islem: 'sesAc', kaynaklar: [v.id], param: {} } };
    let p = bosProje('v', S); p = isle(p, videoEkle(p, v, 10 * S)); p = isle(p, sesEkle(p, s, belgeKur(s), 'Özgün ses', 'kilavuz', 0));
    expect(videoKaymasi(p)).toHaveLength(0);
    p = isle(p, klipTasi(p, [p.klipler[0]!.id], 5 * S));
    expect(videoKaymasi(p)).toMatchObject([{ fark: 5 * S }]);
    p = isle(p, klipTasi(p, [p.klipler[0]!.id], -videoKaymasi(p)[0]!.fark));
    expect(videoKaymasi(p)).toHaveLength(0);
  });
  it('WAV uzunluğu boş replikleri saymaz', () => { const p = ornekProje(); expect(aktarUzunlugu(p)).toBe(0); expect(aktarUzunlugu(alim(p, sirali(p)[0]!.id, S))).toBe(2 * S); });
});

describe('replikler', () => {
  const p0 = ornekProje(), r = sirali(p0);
  it('gezinirken okunması gerekmeyen replikler atlanır, seçili olanınki listede kalır', () => {
    const p = ornekProje(), l = sirali(p).map((r, i) => i === 1 ? { ...r, durum: 'gereksiz' as const } : r), [a, b, c] = l as [typeof l[0], typeof l[0], typeof l[0]], git = (s: string, yon: 1 | -1) => komsu(gezilen(l, null, s), s, yon)?.no ?? null;
    expect([git(a.id, 1), git(c.id, -1), git(b.id, 1), git(b.id, -1), git(c.id, 1)]).toEqual([3, 1, 3, 1, null]); expect(gezilen(l, b.karakter, a.id)).toEqual([]); expect(gezilen(l, a.karakter, null).map(r => r.no)).toEqual([1, 3]);
    expect(komsu(gezilen(l.map(r => ({ ...r, durum: 'gereksiz' as const })), null, a.id), a.id, 1)).toBeNull();
  });
  it('ilerleme ve sıradaki eksik', () => {
    const p = alim(p0, r[1]!.id, 3 * S), l = sirali(p);
    expect(ilerleme(l)).toEqual({ tamam: 1, toplam: 3 });
    expect(siradakiEksik(l, l[0]!.id)?.no).toBe(3);
    expect(siradakiEksik(l, l[2]!.id)?.no).toBe(1);
    expect(siradakiEksik(l, null)?.no).toBe(1);
    expect(komsu(l, l[0]!.id, -1)).toBeNull(); expect(komsu(l, l[0]!.id, 1)?.no).toBe(2);
  });
  it('kaydedilmeyen replikten yerinde başka ses olan ayrılır; susturulmuş ya da kısacık değen ses sayılmaz', () => {
    const eksik = (p: Proje): { sessiz: number; sesli: number } => eksikReplikler(eksikler(p));
    const ses = (p: Proje, bas: number, sn: number, rol: 'diger' | 'kilavuz' = 'diger'): Proje => { const m = { ...kayit(sn * S), tur: 'iceAlinan' as const }; return isle(p, sesEkle(p, m, belgeKur(m), 'Dışarıdan', rol, bas * S, true)); };
    expect(eksik(p0)).toEqual({ sessiz: 3, sesli: 0 });
    const p = ses(ses(p0, 1, 1), 5, 1); expect(eksik(p)).toEqual({ sessiz: 1, sesli: 2 });
    expect(eksik(ses(p0, 1.8, 0.5))).toEqual({ sessiz: 3, sesli: 0 }); expect(eksik(ses(p0, 0, 7, 'kilavuz'))).toEqual({ sessiz: 3, sesli: 0 });
    const son = p.klipler.at(-1)!;
    expect(eksik({ ...p, klipler: p.klipler.map(k => ({ ...k, sustur: k.id === son.id })) })).toEqual({ sessiz: 2, sesli: 1 });
    expect(eksik({ ...p, izler: p.izler.map(z => ({ ...z, sustur: true })) })).toEqual({ sessiz: 3, sesli: 0 });
    expect(eksik({ ...p, izler: p.izler.map((z, i) => ({ ...z, solo: i === 0 })) }).sesli).toBe(p.klipler.filter(k => k.iz === p.izler[0]!.id).length);
    expect(eksik(alim(p0, r[0]!.id, S, 6 * S))).toEqual({ sessiz: 2, sesli: 0 });
  });
  it('repliğin yerindeki ses sessizse ya da yalnız ucuna değiyorsa replik eksik sayılır; düzeyi kısılınca da', () => {
    const m = { ...kayit(7 * S), tur: 'iceAlinan' as const }, p = isle(p0, sesEkle(p0, m, belgeKur(m), 'İz', 'diger', 0, true)), e = eksikler(p), sessiz = new Float32Array(48), dolu = Float32Array.from({ length: 48 }, (_, i) => i % 2 ? 0.1 : -0.1), uc = dolu.map((x, i) => i < 4 ? x : 0);
    expect(eksikReplikler(e, y => sesPayi(dolu, y.kazanc))).toEqual({ sessiz: 0, sesli: 3 }); expect(eksikReplikler(e, y => sesPayi(sessiz, y.kazanc))).toEqual({ sessiz: 3, sesli: 0 }); expect(eksikReplikler(e, y => sesPayi(uc, y.kazanc))).toEqual({ sessiz: 3, sesli: 0 });
    expect(sesPayi(dolu, 1)).toBe(1); expect(sesPayi(dolu, 0.01)).toBe(0); expect(sesPayi(new Float32Array(0), 1)).toBe(0);
    const iki = isle(p, sesEkle(p, { ...m, id: crypto.randomUUID() }, belgeKur({ ...m, id: crypto.randomUUID() }), 'İkinci iz', 'diger', 0, true)), son = iki.belgeler.at(-1)!.id;
    expect(eksikReplikler(eksikler(iki), y => sesPayi(y.belge === son ? dolu : sessiz, y.kazanc))).toEqual({ sessiz: 0, sesli: 3 });
    expect(eksikler({ ...p, izler: p.izler.map(z => ({ ...z, kazanc: -20 })) }).adaylar[0]!.yerler[0]!.kazanc).toBeCloseTo(0.1, 6);
  });
  it('süzülen listede seçim en yakın sonrakine, yoksa öncekine geçer', () => {
    const l = sirali(p0), k = l[0]!.karakter, x = l.map((q, i) => ({ ...q, karakter: i === 1 ? 'baska' : k }));
    expect(suzulen(x, null)).toBe(x); expect(suzulen(x, k).map(q => q.no)).toEqual([1, 3]); expect(suzulen(x, 'yok')).toEqual([]);
    expect(yerineSec(x, x[1]!.id, suzulen(x, k))?.no).toBe(3); expect(yerineSec(x, x[2]!.id, suzulen(x, 'baska'))?.no).toBe(2); expect(yerineSec(x, x[0]!.id, [])).toBeNull(); expect(yerineSec([], 'yok', x)).toBeNull();
  });
  it('üst üste binen repliklerin altyazısı birlikte görünür', () => {
    const p = { ...p0, replikler: p0.replikler.map(x => x.no === 2 ? { ...x, giris: 1.5 * S } : x) }, [a, b] = sirali(p) as [Proje['replikler'][0], Proje['replikler'][0]];
    expect(altyazisi(p, 1.2 * S)).toBe(a.metin); expect(altyazisi(p, 1.6 * S)).toBe(`${a.metin}\n${b.metin}`); expect(altyazisi(p, 2 * S)).toBe(b.metin); expect(altyazisi(p, 4.5 * S)).toBe('');
  });
  it('kullanılan tekrar son kayıttır, ötekiler durur', () => {
    const p = alim(alim(p0, r[0]!.id, S), r[0]!.id, S), a = alimlari(p, r[0]!);
    expect(a).toHaveLength(2); expect(kullanilan(p, r[0]!)).toBe(a[1]!.id); expect(p.klipler).toHaveLength(1);
    expect(klipAlimi(p, p.klipler[0]!).replik?.no).toBe(1);
    expect(kullanilan(p, r[1]!)).toBeNull();
  });
  it('uzunluk klip, video ve replikleri kapsar', () => {
    const m = { ...kayit(20 * S), tur: 'iceAlinan' as const };
    expect(projeUzunlugu(p0)).toBe(6 * S);
    expect(projeUzunlugu(isle(p0, sesEkle(p0, m, belgeKur(m), 'Müzik', 'muzik', S)))).toBe(21 * S);
  });
});

describe('yazım, düzey, renk', () => {
  it('sayaç', () => { expect(sayacYaz(44.72 * S, S)).toBe('00:00:44,720'); expect(sayacYaz(3661 * S, S)).toBe('01:01:01,000'); expect(sayacYaz(S - 1, S)).toBe('00:00:00,999'); expect(sayacYaz(441, 44100)).toBe('00:00:00,010'); });
  it('aynı adlı projeler klasörünün ayıran en kısa bölümüyle yazılır', () => {
    const l = ['C:\\B\\Resona\\Bölüm 1', 'D:\\gelen\\Ayşe’den\\Bölüm 1', 'D:\\eski\\Ayşe’den\\bölüm 1', 'C:\\B\\Resona\\Bölüm 1 (2)'];
    expect(l.map(y => kisaYol(y, l))).toEqual(['Resona\\Bölüm 1', 'gelen\\Ayşe’den\\Bölüm 1', 'eski\\Ayşe’den\\bölüm 1', 'Bölüm 1 (2)']);
    expect(kisaYol('D:\\Bölüm 1', ['D:\\Bölüm 1', 'D:\\a\\Bölüm 1'])).toBe('D:\\Bölüm 1');
  });
  it('kısa zaman', () => { expect(kisaZaman(64.25, 1)).toBe('01:04,3'); expect(kisaZaman(59.99, 1)).toBe('01:00,0'); expect(kisaZaman(3600)).toBe('1:00:00'); });
  it('tarih', () => { const s = new Date(2026, 11, 29, 15); expect(tarihYaz(new Date(2026, 11, 29, 9, 5).toISOString(), s)).toBe('Bugün 09.05'); expect(tarihYaz(new Date(2026, 11, 28, 23, 59).toISOString(), s)).toBe('Dün 23.59'); expect(tarihYaz(new Date(2025, 0, 2).toISOString(), s)).toBe('2 Ocak 2025'); expect(tarihYaz('bozuk', s)).toBe(''); });
  it('dosyadan ad', () => { expect(dosyadanAd('Tuz_Rotasi 4.mp4')).toBe('Tuz Rotasi 4'); expect(dosyadanAd('.mp4')).not.toBe(''); });
  it('sürgü gidip gelir, 75 tam 0 dB, uç kapalı', () => {
    expect(surguden(75)).toBe(0); expect(surguden(100)).toBe(12); expect(surguden(0)).toBe('-inf'); expect(surguye('-inf')).toBe(0);
    let onceki = -Infinity;
    for (let s = 0.5; s <= 100; s += 0.5) { const d = surguden(s) as number; expect(d).toBeGreaterThanOrEqual(onceki); onceki = d; expect(surguye(d)).toBeCloseTo(s, 0); }
    expect(dbYaz(-3)).toBe('−3,0 dB'); expect(dbYaz('-inf')).toBe('Kapalı');
  });
  it('ölçer bölgeleri', () => { expect([0, 0.01, 0.2, 0.7, 1].map(t => bolge(t, false))).toEqual(['sessiz', 'az', 'karar', 'yuksek', 'patladi']); expect(bolge(0.1, true)).toBe('patladi'); expect([bolge(2, true, true), bolge(1, false, true), bolge(1, true, true)]).toEqual(['tasti', 'yuksek', 'patladi']); expect(olcekYeri(-Infinity)).toBe(0); });
  it('her renkte dalga ve yazı okunur', () => {
    for (const c of ['#000000', '#FFFFFF', '#4C8DFF', '#F2A541', '#101112', '#FF0000', 'bozuk']) { const t = turet(c); expect(kontrast(t.dalga, t.govde)).toBeGreaterThanOrEqual(4.4); expect(kontrast('#E8E8E4', t.baslik)).toBeGreaterThanOrEqual(4.4); }
  });
});

describe('sayaca yazılan zaman (B85)', () => {
  it('saniye, dakika, saat; nokta ya da virgül', () => {
    for (const [y, s] of [['17', 17], ['17,6', 17.6], ['17.6', 17.6], [' 17, 6 ', 17.6], ['1:23', 83], ['1:23,5', 83.5], ['01:02:03,250', 3723.25], ['00:00:17,615', 17.615], ['90', 90], ['0', 0], ['17,', 17], ['90:00', 5400]] as const) expect(zamanOku(y, 5), y).toBeCloseTo(s, 9);
  });
  it('+ ve - bulunduğu yerden sayar', () => { expect(zamanOku('+5', 10)).toBe(15); expect(zamanOku('-2,5', 10)).toBe(7.5); expect(zamanOku('−1:00', 100)).toBe(40); expect(zamanOku('- 20', 10)).toBe(-10); });
  it('okunamayan yazı', () => { for (const y of ['', ' ', 'abc', '1:60', '1:75:00', ':5', '1:2:3:4', '5,5,5', '1,5:20', '+', '1e3', '99999999999']) expect(zamanOku(y, 1), y).toBeNull(); });
  it('sayacın yazdığı geri okunur', () => { for (const t of [0, 1, 845520, 123456789]) expect(Math.abs(zamanOku(sayacYaz(t, 48000), 0)! * 48000 - t)).toBeLessThanOrEqual(48); });
  it('kare numarası', () => { expect(kareOku('422', 7)).toBe(422); expect(kareOku('+10', 7)).toBe(17); expect(kareOku('-10', 7)).toBe(-3); for (const y of ['', '4,5', 'x', '1:2']) expect(kareOku(y, 1)).toBeNull(); });
  it('tekrarın saati', () => { expect(saatYaz('2026-07-01T10:05:00')).toBe('10.05'); expect(saatYaz('bozuk')).toBe(''); });
});

describe('mikrofonun tam sessizliği', () => {
  const sur = (t: SessizlikTakibi, bas: number, ms: number, tepe: number, mikrofon = 'a'): SessizlikTakibi => { for (let i = 0; i <= ms; i += 33) t = sessizligiIzle(t, mikrofon, tepe, bas + i); return t; };
  it('hiç ses vermeyen mikrofon hemen, konuşurken susan geç söylenir', () => {
    expect(mikrofonOlu(sur(TAKIP_YOK, 5000, 1000, 0))).toBe(false);
    expect(mikrofonOlu(sur(TAKIP_YOK, 5000, 1600, 0))).toBe(true);
    const konustu = sur(TAKIP_YOK, 0, 500, 0.1);
    expect(mikrofonOlu(sur(konustu, 520, 8000, 0))).toBe(false);
    expect(mikrofonOlu(sur(konustu, 520, 10200, 0))).toBe(true);
    expect(mikrofonOlu(sur(sur(konustu, 520, 10200, 0), 10800, 40, 0.01))).toBe(false);
  });
  it('fısıltı ve oda sesi sessizlik sayılmaz; mikrofon değişince baştan sayar', () => {
    expect(mikrofonOlu(sur(TAKIP_YOK, 0, 20000, 2e-5))).toBe(false);
    const olu = sur(TAKIP_YOK, 0, 3000, 0);
    expect(mikrofonOlu(olu)).toBe(true); expect(mikrofonOlu(sur(olu, 3030, 1000, 0, 'b'))).toBe(false);
    expect(mikrofonOlu(sessizligiIzle(olu, 'a', 0, 9000))).toBe(false);
  });
});
