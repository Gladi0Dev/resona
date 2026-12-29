import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import type { MiksGoruntusu } from '../../src/ortak/sozlesme.ts';
import { aktar, bekle, Duzenek, k, kadar, ornekProje, wavOku, wavYap } from './duzenek.ts';

describe('motor', () => {
  test('canlı akış ile dışa aktarma örneği örneğine aynı', async () => {
    const d = new Duzenek(), g = ornekProje(), y = path.join(k, 'cikti.wav');
    await d.kur(g);
    d.ver({ t: 'cal', nesil: 1, konum: 0, ufukMs: 40, dongu: null });
    await d.cek(1, 0, 220000);
    d.ver({ t: 'dur' });
    const s = await aktar(d, y, 32, 220000);
    expect(s).toMatchObject({ tamam: true, kare: 220000, kirpilan: 0 });
    const { f, b } = await wavOku(y);
    expect(b).toMatchObject({ kare: 220000, kanal: 2, oran: 48000, depo: 'f32', kesik: false });
    let fark = 0, dolu = 0;
    for (let n = 0; n < 220000; n++) { const c = d.a.kareler.get(n)!; if (c[0] !== f[2 * n] || c[1] !== f[2 * n + 1]) fark++; if (f[2 * n]) dolu++; }
    expect(fark).toBe(0); expect(dolu).toBeGreaterThan(190000);
    expect(d.olaylar.filter(o => o.t === 'eksik' || o.t === 'hata')).toEqual([]);
    expect(fs.readdirSync(k).filter(a => a.endsWith('.yarim'))).toEqual([]);
    d.kapat();
  });
  test('yeni eklenen ses, motor onu daha açmadan alınan WAV’a girer; açılışta da WAV alınır', async () => {
    const d = new Duzenek(), g = ornekProje(), bos = { ...g, klipler: [], kaynaklar: [] }, y = ['acele.wav', 'sonra.wav', 'ilk.wav'].map(a => path.join(k, a));
    await d.kur(bos);
    d.ver({ t: 'goruntu', goruntu: g });
    expect(await aktar(d, y[0]!, 32, 220000)).toMatchObject({ tamam: true });
    await bekle(100); await aktar(d, y[1]!, 32, 220000);
    expect(fs.readFileSync(y[0]!).equals(fs.readFileSync(y[1]!))).toBe(true);
    d.kapat();
    const e = new Duzenek(); e.g = g;
    expect(await aktar(e, y[2]!, 32, 220000)).toMatchObject({ tamam: true });
    expect(fs.readFileSync(y[2]!).equals(fs.readFileSync(y[1]!))).toBe(true);
    expect((await wavOku(y[2]!)).f.some(x => Math.abs(x) > 0.1)).toBe(true);
    e.m.kapat();
  });
  test('ortadan ve eksi konumdan başlayan çalma da aynı örnekleri verir', async () => {
    const d = new Duzenek(), g = ornekProje(), y = path.join(k, 'cikti2.wav');
    await d.kur(g);
    await aktar(d, y, 32, 220000);
    const { f } = await wavOku(y);
    for (const [nesil, bas] of [[1, 90001], [2, -30000]] as const) {
      d.a.kareler.clear(); d.a.sonuncu = -Infinity;
      d.ver({ t: 'cal', nesil, konum: bas, ufukMs: 40, dongu: null });
      await d.cek(nesil, bas, bas + 40000);
      for (let n = bas; n < bas + 40000; n++) { const c = d.a.kareler.get(n)!, x = n < 0 ? 0 : f[2 * n]!; if (c[0] !== x) throw new Error(`konum ${n}: ${c[0]} / ${x}`); }
    }
    d.kapat();
  });
  test('kayıt ufkunda (2 sn) ve görüntü çalmayla aynı anda gelince de okunmamış ses sessizlik olarak yollanmaz', async () => {
    const n = 48000 * 8, uzun = [0, 1, 2, 3].map(i => wavYap(`uzun${i}.wav`, 48000, 2, n, 'f32', x => 0.25 + (x % 7) / 100)), d = new Duzenek();
    const g: MiksGoruntusu = { surum: 1, oran: 48000, anaZincir: [], anaKazanc: 1, uzunluk: n, kaynaklar: uzun.slice(0, 2).map((yol, i) => ({ id: `u${i}`, yol, oran: 48000, kanal: 2, kare: n })), izler: [{ id: 'z3', kazanc: 1, pan: 0, mono: 1, sustur: false, solo: false, zincir: [] }],
      klipler: [{ kaynak: 'u0', iz: 0, bas: 0, uzunluk: n, kaynakBas: 0, kazanc: 1, girisFade: 0, cikisFade: 0, kat: 0 }] };
    await d.kur(g);
    d.ver({ t: 'goruntu', goruntu: { ...g, surum: 2, kaynaklar: uzun.slice(2).map((yol, i) => ({ ...g.kaynaklar[i]!, yol })) } });
    d.ver({ t: 'cal', nesil: 1, konum: 20000, ufukMs: 2000, dongu: null });
    await d.cek(1, 20000, 340000);
    let bos = 0; for (let x = 20000; x < 340000; x++) if (!(d.a.kareler.get(x)![0] > 0.2)) bos++;
    expect(bos).toBe(0); expect(d.olaylar.filter(o => o.t === 'eksik' || o.t === 'hata')).toEqual([]);
    d.kapat();
  });
  test('düzenleme çalarken: ileriden yeniden üretilir, sonrası yeni mikse aynen uyar', async () => {
    const d = new Duzenek(), g = ornekProje(), yeni = { ...g, surum: 2, anaKazanc: 0.2 }, y = path.join(k, 'yeni.wav');
    await d.kur(g);
    d.ver({ t: 'cal', nesil: 1, konum: 0, ufukMs: 2000, dongu: null });
    await kadar(() => d.a.sonuncu >= 90000);
    d.a.tuket(1, 10000);
    await bekle(20);
    d.ver({ t: 'goruntu', goruntu: yeni });
    await kadar(() => d.a.yeniden > 0);
    await kadar(() => d.a.sonuncu >= 100000);
    d.ver({ t: 'dur' });
    await aktar(d, y, 32, 100000);
    const { f } = await wavOku(y), ek = 10000 + 4800;
    for (let n = 0; n < 100000; n++) {
      const c = d.a.kareler.get(n)![0], b = f[2 * n]!;
      if (n < ek) { if (Math.abs(c - b * 4) > 1e-6) throw new Error(`eski bölüm ${n}`); } else if (n >= ek + 256 && c !== b) throw new Error(`yeni bölüm ${n}: ${c} / ${b}`);
    }
    d.kapat();
  });
  test('döngü: konum kesintisiz ilerler, ses döngünün içinden gelir', async () => {
    const d = new Duzenek(), g = ornekProje(), y = path.join(k, 'dongu.wav');
    await d.kur(g);
    await aktar(d, y, 32, 220000);
    const { f } = await wavOku(y);
    d.ver({ t: 'cal', nesil: 1, konum: 5000, ufukMs: 40, dongu: [4000, 14000] });
    await d.cek(1, 5000, 50000);
    for (let n = 5000; n < 50000; n++) { const r = n < 14000 ? n : 4000 + (n - 4000) % 10000; expect(d.a.kareler.get(n)![0]).toBe(f[2 * r]); }
    d.kapat();
  });
  test('açlık bildirilince ufuk büyür, 170 ms ile sınırlıdır', async () => {
    const d = new Duzenek();
    await d.kur(ornekProje());
    d.ver({ t: 'cal', nesil: 1, konum: 0, ufukMs: 40, dongu: null });
    await kadar(() => d.a.sonuncu > 12000);
    d.a.tuket(1, 12000); await bekle(60);
    expect(d.a.sonuncu - 12000).toBeLessThan(1920 + 512 + 1);
    for (let i = 0; i < 9; i++) { d.a.tuket(1, 12000 + i, 100); await bekle(10); }
    await bekle(60);
    expect(d.a.sonuncu - 12000).toBeGreaterThan(8100); expect(d.a.sonuncu - 12000).toBeLessThan(8160 + 540);
    expect(d.olaylar.filter(o => o.t === 'eksik').length).toBe(9);
    d.kapat();
  });
  test('16/24 bit: 24 bit en çok yarım LSB, 16 bit titremeli; kırpma sayılır; açık dosyanın üstüne yazılamazsa eski dosya durur', async () => {
    const d = new Duzenek(), g = ornekProje();
    await d.kur(g);
    const [y32, y24, y16] = [32, 24, 16].map(b => path.join(k, `bit${b}.wav`)) as [string, string, string];
    await aktar(d, y32, 32, 220000); await aktar(d, y24, 24, 220000); await aktar(d, y16, 16, 220000);
    const a = (await wavOku(y32)).f, b = (await wavOku(y24)).f, c = (await wavOku(y16)).f;
    let e24 = 0, e16 = 0;
    for (let i = 0; i < a.length; i++) { e24 = Math.max(e24, Math.abs(a[i]! - b[i]!)); e16 = Math.max(e16, Math.abs(a[i]! - c[i]!)); }
    expect(e24).toBeLessThanOrEqual(0.51 / 2 ** 23); expect(e16).toBeLessThan(1.6 / 2 ** 15); expect(e16).toBeGreaterThan(0.6 / 2 ** 15);
    d.ver({ t: 'goruntu', goruntu: { ...g, surum: 3, anaKazanc: 8 } }); await bekle(50);
    const yk = path.join(k, 'kirp.wav'), s = await aktar(d, yk, 24, 220000);
    let say = 0; { const y = path.join(k, 'kirp32.wav'); await aktar(d, y, 32, 220000); for (const x of (await wavOku(y)).f) if (Math.abs(x) > 1) say++; }
    expect(s.kirpilan).toBe(say); expect(say).toBeGreaterThan(1000);
    d.kapat();
  });
  test('eksik kaynak dosyada dışa aktarma sessiz WAV üretmez, hata verir ve iz bırakmaz', async () => {
    const d = new Duzenek(), g = ornekProje();
    g.kaynaklar[1] = { ...g.kaynaklar[1]!, yol: path.join(k, 'yok.wav') };
    await d.kur(g);
    const y = path.join(k, 'olmaz.wav'), s = await aktar(d, y, 24, 1000);
    expect(s.tamam).toBe(false); expect(fs.existsSync(y)).toBe(false); expect(fs.readdirSync(k).filter(a => a.endsWith('.yarim'))).toEqual([]);
    d.kapat();
  });
  test('B46: zorla kapanmadan kalan kendi yarım dosyası silinir; yenisi ve başkasınınki durur', async () => {
    const d = new Duzenek(), g = ornekProje();
    await d.kur(g);
    const y = path.join(k, 'iptal.wav'), eski = path.join(k, '.iptal.wav.0123abcd.yarim'), taze = path.join(k, '.iptal.wav.0123abce.yarim'), baska = path.join(k, '.baska.wav.0123abcd.yarim'), once = new Date(Date.now() - 3_600_000);
    for (const x of [eski, taze, baska]) fs.writeFileSync(x, 'x');
    fs.utimesSync(eski, once, once); fs.utimesSync(baska, once, once);
    expect(await aktar(d, y, 24, 48000)).toMatchObject({ tamam: true });
    expect(fs.readdirSync(k).filter(a => a.endsWith('.yarim')).sort()).toEqual([path.basename(baska), path.basename(taze)].sort());
    fs.rmSync(taze); fs.rmSync(baska); d.kapat();
  });
  test('B37: kırpılma, titreme eklenmeden önceki sese göre sayılır', async () => {
    const d = new Duzenek(), kare = 48000, yol = wavYap('tavan.wav', 48000, 1, kare, 'f32', () => 1);
    const g: MiksGoruntusu = { surum: 1, oran: 48000, anaZincir: [], anaKazanc: 1, uzunluk: kare, kaynaklar: [{ id: 'a', yol, oran: 48000, kanal: 1, kare }], izler: [{ id: 'z4', kazanc: 1, pan: 0, mono: 1, sustur: false, solo: false, zincir: [] }], klipler: [{ kaynak: 'a', iz: 0, bas: 0, uzunluk: kare, kaynakBas: 0, kazanc: 1, girisFade: 0, cikisFade: 0, kat: 0 }] };
    await d.kur(g);
    for (const bit of [16, 24] as const) expect(await aktar(d, path.join(k, `tavan${bit}.wav`), bit, kare)).toMatchObject({ tamam: true, tepe: 1, kirpilan: 0 });
    d.kapat();
  });
});
