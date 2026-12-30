import { describe, expect, it } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { ornekte, pikselde, type Gorunum } from '../../src/arayuz/mantik/gorunum.ts';
import {
  AkanImlec, BOY_EN_AZ, boyEnCok, boySinirla, CanliDalga, elleDegisti, eneCevir, enYakinSik, gorunenBoy, gorunurMu, hepsi, izle, IZLEME_BASI, kareAtla, kareBoyu, kareHizi, katlar, kayitIlki, oradaki,
  pencere, PENCERE_EN_AZ, pencereKaydir, pencereOrtala, secilenYer, seritDizini, sinirda, tumBoy, TUT_BOY, TUTAMAK, uctanCek, yakinlas, type Izleme, type Sinir,
} from '../../src/arayuz/mantik/serit.ts';

const O = 48000, NTSC = { pay: 24000, payda: 1001 }, enH = 1240;
const S: Sinir = { uzunluk: 3600 * O, en: 1240, oran: O, enYakin: enYakinSik(O, NTSC) };
const uretec = (t = 7) => () => ((t = (t * 16807) % 2147483647) / 2147483647);
const gecerli = (g: Gorunum, s = S): void => {
  expect(g.sik).toBeGreaterThanOrEqual(s.enYakin * (1 - 1e-9)); expect(g.bas).toBeGreaterThanOrEqual(0);
  expect(g.bas + s.en * g.sik).toBeLessThanOrEqual(tumBoy(s) * (1 + 1e-9));
};
const orta: Gorunum = { bas: 1800 * O, sik: 400 };

describe('şerit: zaman, piksel ve yakınlık', () => {
  it('pikselden zamana ve geri: bir örnek bile kaymaz', () => { for (const x of [0, 1, 333, 1240]) expect(pikselde(orta, ornekte(orta, x))).toBeCloseTo(x, 6); });
  it('farenin altındaki an yakınlaşırken yerinde kalır', () => {
    let g = orta;
    for (const [x, k] of [[700, 1.3], [80, 2], [1200, 1.1], [500, 3], [333, 0.4], [640, 0.7]] as const) { const t = g.bas + x * g.sik; g = yakinlas(g, x, k, S); expect(Math.abs(g.bas + x * g.sik - t)).toBeLessThan(1e-3); }
  });
  it('en yakında kare 48 piksel, en uzakta bütün sahne sığar', () => {
    const y = yakinlas(orta, 600, 1e9, S), u = yakinlas(orta, 600, 1e-9, S);
    expect(kareBoyu(O, NTSC) / y.sik).toBeCloseTo(48, 6);
    expect(u.bas).toBe(0); expect(S.en * u.sik).toBeCloseTo(tumBoy(S), 3);
    expect(hepsi(S).bas).toBe(0); expect(S.en * hepsi(S).sik).toBeGreaterThanOrEqual(S.uzunluk);
  });
  it('boş projede en az 10 saniye görünür', () => { const s = { ...S, uzunluk: 0 }; expect(s.en * hepsi(s).sik).toBeCloseTo(10 * O, 3); });
  it('3000 rastgele hareket sınırları aşmaz', () => {
    const r = uretec();
    let g = hepsi(S);
    for (let i = 0; i < 3000; i++) {
      const n = Math.floor(r() * 5), dx = (r() - 0.5) * 3000;
      g = n === 0 ? yakinlas(g, r() * S.en, Math.exp((r() - 0.5) * 4), S) : n === 1 ? uctanCek(g, 'sol', dx, S, enH) : n === 2 ? uctanCek(g, 'sag', dx, S, enH) : n === 3 ? pencereKaydir(g, dx, S, enH) : pencereOrtala(g, r() * enH, S, enH);
      gecerli(g);
    }
  });
  it('başka genişlikteki çizelgeyle aynı zaman aralığını gösterir', () => {
    const b = eneCevir(orta, 1240, 1010);
    expect(b.bas).toBe(orta.bas); expect(b.sik * 1010).toBeCloseTo(orta.sik * 1240, 6); expect(eneCevir(b, 1010, 1240).sik).toBeCloseTo(orta.sik, 9);
  });
});

describe('şerit: alt kattaki pencere', () => {
  const genis: Gorunum = { bas: 600 * O, sik: (900 * O) / S.en };
  it('pencere görünen bölümle aynı yerde; darsa tutulacak kadar geniş ve hep ekranda', () => {
    const k = enH / tumBoy(S), w = pencere(genis, S, enH);
    expect(w.a).toBeCloseTo(genis.bas * k, 6); expect(w.w).toBeCloseTo(900 * O * k, 6);
    for (const bas of [0, 1800 * O, S.uzunluk]) { const d = pencere(sinirda({ bas, sik: 40 }, S), S, enH); expect(d.w).toBe(PENCERE_EN_AZ); expect(d.a).toBeGreaterThanOrEqual(0); expect(d.a + d.w).toBeLessThanOrEqual(enH); }
    expect(TUTAMAK).toBeGreaterThanOrEqual(12);
  });
  it('uçtan çekince o uç fareyi izler, öteki uç yerinde kalır', () => {
    const w = pencere(genis, S, enH), son = genis.bas + S.en * genis.sik;
    const a = uctanCek(genis, 'sag', -100, S, enH), b = uctanCek(genis, 'sol', 60, S, enH), c = uctanCek(genis, 'sag', 80, S, enH);
    expect(a.bas).toBe(genis.bas); expect(pencere(a, S, enH).w).toBeCloseTo(w.w - 100, 6); expect(a.sik).toBeLessThan(genis.sik);
    expect(b.bas + S.en * b.sik).toBeCloseTo(son, 3); expect(pencere(b, S, enH).a).toBeCloseTo(w.a + 60, 6);
    expect(c.sik).toBeGreaterThan(genis.sik); expect(c.bas).toBe(genis.bas);
  });
  it('sahnenin ucuna dayanınca öteki uç kaymaz', () => {
    const a = uctanCek(genis, 'sag', 5000, S, enH), b = uctanCek(genis, 'sol', -5000, S, enH);
    expect(a.bas).toBeCloseTo(genis.bas, 3); expect(a.bas + S.en * a.sik).toBeCloseTo(tumBoy(S), 2);
    expect(b.bas).toBeCloseTo(0, 3); expect(b.bas + S.en * b.sik).toBeCloseTo(genis.bas + S.en * genis.sik, 2);
  });
  it('çekmek sürekli ve tek yönlüdür; 60 dakikalık sahnede kareye kadar iner', () => {
    let once = genis.sik;
    for (let dx = 0; dx >= -900; dx -= 1) { const g = uctanCek(genis, 'sag', dx, S, enH); expect(g.sik).toBeLessThanOrEqual(once * (1 + 1e-9)); expect(g.sik).toBeGreaterThanOrEqual(Math.min(once, once * 0.96)); once = g.sik; }
    expect(once).toBeCloseTo(S.enYakin, 6);
  });
  it('çekip aynı yere dönünce görünüm eski hâline gelir', () => { for (const g0 of [genis, { bas: 600 * O, sik: 60 }]) { const g = uctanCek(g0, 'sag', 0, S, enH); expect(g.sik).toBeCloseTo(g0.sik, 6); expect(g.bas).toBeCloseTo(g0.bas, 3); } });
  it('ortadan sürüklemek yakınlığı bozmaz; tıklanan yer ortaya gelir', () => {
    const a = pencereKaydir(genis, 100, S, enH), b = pencereOrtala(genis, 620, S, enH);
    expect(a.sik).toBe(genis.sik); expect(pencere(a, S, enH).a).toBeCloseTo(pencere(genis, S, enH).a + 100, 6);
    expect(b.bas + (S.en * b.sik) / 2).toBeCloseTo(tumBoy(S) / 2, 2);
  });
});

describe('şerit: boy ve kare', () => {
  it('boy 40 piksel ile ekranın üçte biri arasında', () => {
    expect(boySinirla(3, 1080)).toBe(BOY_EN_AZ); expect(boySinirla(900, 1080)).toBe(360); expect(boySinirla(96.4, 768)).toBe(96); expect(boyEnCok(60)).toBe(BOY_EN_AZ);
    for (let b = BOY_EN_AZ; b <= 400; b++) { const k = katlar(b); expect(k.yakin + k.harita + TUT_BOY).toBe(b); expect(k.yakin).toBeGreaterThanOrEqual(18); expect(k.harita).toBeGreaterThanOrEqual(15); }
  });
  it('yakınken tıklama karenin başına oturur, uzakken oturmaz', () => {
    const g = sinirda({ bas: 100 * O, sik: S.enYakin }, S), w = kareBoyu(O, NTSC) / g.sik, ilk = secilenYer(g, 100, S, NTSC);
    expect(kareAtla(ilk, 0, O, NTSC)).toBe(ilk);
    expect(secilenYer(g, 100 + w, S, NTSC)).toBe(kareAtla(ilk, 1, O, NTSC));
    const uzak: Gorunum = { bas: orta.bas, sik: 1000 }; expect(secilenYer(uzak, 501, S, NTSC)).toBe(ornekte(uzak, 501)); expect(kareAtla(ornekte(uzak, 501), 0, O, NTSC)).not.toBe(ornekte(uzak, 501));
    expect(secilenYer(g, 100, S, null)).toBe(ornekte(g, 100));
  });
  it('kare adımı: 500 ileri 500 geri aynı yer, başta durur, videosuz 10 ms', () => {
    let t = 0;
    for (let i = 0; i < 500; i++) t = kareAtla(t, 1, O, NTSC);
    for (let i = 0; i < 500; i++) t = kareAtla(t, -1, O, NTSC);
    expect(t).toBe(0); expect(kareAtla(0, -1, O, NTSC)).toBe(0); expect(kareAtla(1000, 1, O, null)).toBe(1480); expect(kareHizi(bosProje('a', O))).toBeNull();
  });
});

describe('şerit: imleci izleme', () => {
  const s: Sinir = { ...S, uzunluk: 600 * O }, g0: Gorunum = { bas: 0, sik: 400 }, sure = s.en * 400;
  it('çalarken imleç ekrandan çıkınca sayfa ilerler', () => {
    let d: Izleme = IZLEME_BASI, g = g0, sayfa = 0;
    for (let t = 0; t < 60 * O; t += 800) { const y = izle(d, g, t, true, false, s); d = y.d; if (y.g !== g) sayfa++; g = y.g; expect(gorunurMu(g, t, s.en)).toBe(true); }
    expect(sayfa).toBe(Math.floor((60 * O - sure) / (sure * 0.95)) + 1);
  });
  it('elle kaydırınca bırakır, imleç yeniden görününce sürer', () => {
    let d: Izleme = { izliyor: true, akiyordu: true, konum: 0 };
    const uzak: Gorunum = { bas: 20 * O, sik: 400 };
    d = elleDegisti(d, uzak, 1000, s.en); expect(d.izliyor).toBe(false);
    let y = izle(d, uzak, 2000, true, false, s); expect(y.g).toBe(uzak);
    y = izle(y.d, uzak, 20 * O + 10, true, false, s); expect(y.d.izliyor).toBe(true); expect(y.g).toBe(uzak);
    y = izle(y.d, uzak, 20 * O + sure + 10, true, false, s); expect(y.g).not.toBe(uzak);
  });
  it('bırakılmışken Çal’a basınca imlece döner; sürüklerken görünüme dokunulmaz', () => {
    const uzak: Gorunum = { bas: 100 * O, sik: 400 }, d: Izleme = { izliyor: false, akiyordu: false, konum: 5 };
    expect(gorunurMu(izle(d, uzak, 5, true, false, s).g, 5, s.en)).toBe(true);
    expect(izle(d, uzak, 5, true, true, s).g).toBe(uzak);
  });
  it('dururken yalnız imleç başka yere gidince gösterir', () => {
    const uzak: Gorunum = { bas: 100 * O, sik: 400 }, y = izle(IZLEME_BASI, uzak, 5, false, false, s);
    expect(y.g).toBe(uzak); expect(izle(y.d, uzak, 5, false, false, s).g).toBe(uzak); expect(gorunurMu(izle(y.d, uzak, 50 * O, false, false, s).g, 50 * O, s.en)).toBe(true);
  });
  it('kayıt sonu aşınca sahne 10 saniyelik adımlarla uzar', () => {
    const boylar = new Set<number>();
    for (let t = 0; t < 60 * O; t += 800) { const u = gorunenBoy(20 * O, t, O); boylar.add(u); expect(tumBoy({ uzunluk: u, oran: O })).toBeGreaterThan(t); }
    expect(boylar.size).toBeLessThanOrEqual(6);
  });
});

describe('şerit: canlı dalga ve akan imleç (B83)', () => {
  it('kırmızı alan geri sayımı değil kaydın kendi yerini gösterir', () => {
    expect(kayitIlki(5 * O, { bas: 8 * O, replik: null }, O)).toBe(8 * O); expect(kayitIlki(5 * O, { bas: 8 * O, replik: 'r' }, O)).toBe(7.5 * O); expect(kayitIlki(7.8 * O, { bas: 8 * O, replik: 'r' }, O)).toBe(7.8 * O);
  });
  const akis = (kareSn: number, tohum: number): { ms: number; adet: number }[] => {
    const r = uretec(tohum), l: { ms: number; adet: number }[] = [], tepeMs = 256000 / O;
    let gelen = 0;
    for (let ms = 0; ms < kareSn * 1000;) { ms += r() < 0.1 ? 180 + r() * 220 : 5 + r() * 60; const n = Math.floor(ms / tepeMs) - gelen; if (n > 0) { l.push({ ms, adet: n }); gelen += n; } }
    return l;
  };
  it.each([[60, 1], [400, 2], [3000, 3], [40000, 4]])('toplu ve düzensiz gelen tepelerde çizilmiş sütun yerinden oynamaz (sık %i)', (sik, tohum) => {
    const g: Gorunum = { bas: 90 * O, sik }, bas = 91 * O + 37, dalga = new CanliDalga(), tepeler: number[] = [], olaylar = akis(12, tohum), r = uretec(tohum + 50);
    const son = new Map<number, [number, number]>(), biten = new Map<number, [number, number]>();
    let i = 0, enToplu = 0, kaybolan = 0, kuculen = 0, degisen = 0;
    for (let ms = 0; ms < 12500; ms += 1000 / 60) {
      for (; olaylar[i] && olaylar[i]!.ms <= ms; i++) { enToplu = Math.max(enToplu, olaylar[i]!.adet); for (let n = 0; n < olaylar[i]!.adet; n++) { const y = r(); tepeler.push(-y, y * 0.9); } }
      dalga.guncelle({ tepeler, bas: tepeler.length ? bas : null, adim: 256, kesin: true });
      for (let x = 0; x < 1240; x++) {
        const t0 = g.bas + x * sik, y = dalga.sutun(t0, t0 + sik), e = son.get(x), b = biten.get(x);
        if (e && !y) kaybolan++;
        if (e && y && (y[0] > e[0] || y[1] < e[1])) kuculen++;
        if (b && y && (y[0] !== b[0] || y[1] !== b[1])) degisen++;
        if (y) { son.set(x, y); if (!b && t0 + sik <= dalga.son) biten.set(x, y); }
      }
    }
    expect([kaybolan, kuculen, degisen]).toEqual([0, 0, 0]);
    expect(enToplu).toBeGreaterThan(30); expect(biten.size).toBeGreaterThan(10); expect(dalga.sayi).toBe(tepeler.length / 2);
  });
  it('tepe kendi mutlak yerinde: i. tepe = bas + i × 256', () => {
    const d = new CanliDalga(), t: number[] = [];
    for (let i = 0; i < 300; i++) t.push(-i, i);
    d.guncelle({ tepeler: t, bas: 1000, adim: 256 });
    for (const i of [0, 1, 63, 64, 65, 200, 299]) expect(d.sutun(1000 + i * 256, 1000 + (i + 1) * 256)).toEqual([-i, i]);
    expect(d.sutun(0, 900)).toBeNull(); expect(d.sutun(1000 + 300 * 256, 1e6)).toBeNull();
    expect(d.sutun(0, 1e9)).toEqual([-299, 299]); expect(d.sutun(1000 + 10 * 256, 1000 + 250 * 256)).toEqual([-249, 249]);
  });
  it('tahmini baş dalgalansa da dalga oynamaz; kesin yer gelince bir kez düzelir', () => {
    const d = new CanliDalga(), t = [-1, 1];
    const ver = (bas: number, kesin: boolean): number | null => { t.push(-1, 1); d.guncelle({ tepeler: t, bas, adim: 256, kesin }); return d.bas; };
    expect([ver(5000, false), ver(4800, false), ver(5100, false), ver(4900, true), ver(4700, true), ver(4600, false)]).toEqual([5000, 5000, 5000, 4900, 4900, 4900]);
  });
  it('yeni kayıt sıfırdan başlar, bitince silinir', () => {
    const d = new CanliDalga();
    expect(d.guncelle({ tepeler: [-1, 1], bas: 0, adim: 256 })).toBe(true); expect(d.guncelle({ tepeler: [-1, 1], bas: 9, adim: 256 })).toBe(true); expect(d.bas).toBe(9); expect(d.sayi).toBe(1);
    expect(d.guncelle(null)).toBe(true); expect(d.guncelle(null)).toBe(false); expect(d.sutun(0, 1e6)).toBeNull();
  });
  it('saat olayları ±30 ms oynasa da imleç geri gitmez ve gerçek yerden uzaklaşmaz', () => {
    const r = uretec(11), a = new AkanImlec();
    let once = -Infinity, taban = { konum: 0, ms: 0 }, sonraki = 0, geri = 0, hamGeri = 0, hamOnce = -1, enUzak = 0;
    for (let ms = 0; ms < 20000; ms += 1000 / 60) {
      if (ms >= sonraki) { taban = { konum: ((ms + (r() - 0.5) * 60) * O) / 1000, ms }; sonraki = ms + 40 + r() * 200; }
      const ham = taban.konum + ((ms - taban.ms) * O) / 1000, k = a.adim(ham, ms, true, O);
      if (ham < hamOnce) hamGeri++;
      if (k < once) geri++;
      hamOnce = ham; once = k; enUzak = Math.max(enUzak, Math.abs(k - (ms * O) / 1000));
    }
    expect(hamGeri).toBeGreaterThan(10); expect(geri).toBe(0); expect(enUzak).toBeLessThan(0.05 * O);
  });
  it('atlayınca ve durunca hemen yerine gider; saat dururken ilerlemez', () => {
    const a = new AkanImlec();
    a.adim(0, 0, true, O);
    expect(a.adim(0, 100, true, O)).toBe(0); expect(a.adim(50 * O, 116, true, O)).toBe(50 * O); expect(a.adim(10 * O, 132, true, O)).toBe(10 * O); expect(a.adim(777, 148, false, O)).toBe(777);
  });
});

describe('şerit: proje dizini', () => {
  const p = bosProje('a', O), k = { id: 'k', ad: 'Ayşe', renk: '#4C8DFF', tarif: '', oyuncu: null };
  const replik = (id: string, no: number, giris: number, cikis: number, metin: string): (typeof p.replikler)[number] => ({ id, no, karakter: 'k', giris, cikis, surum: 1, metin, ozgunMetin: '', not: '', kilitli: false, tur: 'normal', gorunurluk: 'ekranda', durum: 'bos', comp: [], dudak: [] });
  p.karakterler.push(k); p.replikler.push(replik('b', 2, 5 * O, 9 * O, 'Otur,\n çay koyayım'), replik('a', 1, O, 6 * O, ''));
  const d = seritDizini(p);
  it('sıralı, bir kez kurulur, uzunluğu son repliğe kadar', () => { expect(d.replikler.map(r => r.id)).toEqual(['a', 'b']); expect(d.uzunluk).toBe(9 * O); expect(seritDizini(p)).toBe(d); });
  it('o andaki replik; üst üste binende sonra başlayan', () => { expect(oradaki(d, 2 * O)?.id).toBe('a'); expect(oradaki(d, 5.5 * O)?.yazi).toBe('Ayşe: Otur, çay koyayım'); expect(oradaki(d, 9 * O)).toBeNull(); });
});
