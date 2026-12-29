import { expect, test } from 'vitest';
import { DEPO_BAYT, ornekCoz, wavBasligiOku, wavBasligiYaz, WavHatasi, type Depo } from '../../src/cekirdek/wav.ts';
import { rast, tam, wavYap } from './uretec.ts';

const ac = (b: Uint8Array, boy = b.length) => wavBasligiOku(async (k, n) => b.slice(k, Math.min(k + n, b.length)), boy);
const DEPOLAR: Depo[] = ['s16', 's24', 's32', 'f32', 'f64'];

test('beş depo, 1/2/6 kanal: yaz, oku, çöz', async () => {
  const r = rast(1);
  for (const depo of DEPOLAR) for (const kanal of [1, 2, 6]) for (const kare of [0, 1, 777]) {
    const x = Float32Array.from({ length: kare * kanal }, () => r() * 2 - 1), b = wavYap(x, 44100, kanal, depo), g = await ac(b);
    expect(g).toMatchObject({ oran: 44100, kanal, kare, depo, blok: kanal * DEPO_BAYT[depo], kesik: false, uyarilar: [] });
    expect(new DataView(b.buffer).getUint32(4, true)).toBe(b.length - 8);
    const y = new Float32Array(kare * kanal);
    ornekCoz(b.subarray(g.veriBas), depo, kanal, y);
    const pay = { s16: 2 ** -15, s24: 2 ** -23, s32: 2 ** -23, f32: 0, f64: 0 }[depo];
    for (let i = 0; i < x.length; i++) if (Math.abs(x[i]! - y[i]!) > pay) throw new Error(`${depo} ${i}`);
  }
});
test('uç değerler ve hizasız bayt', () => {
  const s24 = new Uint8Array([9, 0, 0, 0x80, 0xff, 0xff, 0x7f, 0xff, 0xff, 0xff]).subarray(1), y = new Float32Array(3);
  ornekCoz(s24, 's24', 1, y);
  expect([...y]).toEqual([-1, 8388607 / 8388608, -1 / 8388608]);
  const f = new Uint8Array(13);
  new Uint8Array(f.buffer, 1).set(new Uint8Array(new Float32Array([NaN, Infinity, 0.5]).buffer));
  ornekCoz(f.subarray(1), 'f32', 1, y);
  expect([...y]).toEqual([0, 0, 0.5]);
});
test('RF64: 5 GiB ses, dosyaya dokunmadan', async () => {
  const kare = 700_000_000, b = wavBasligiYaz({ oran: 192000, kanal: 2, depo: 'f32', kare }), toplam = b.length + kare * 8;
  expect(String.fromCharCode(...b.subarray(0, 4))).toBe('RF64');
  expect(b.length).toBe(wavBasligiYaz({ oran: 192000, kanal: 2, depo: 'f32', kare: 0 }).length);
  expect(await ac(b, toplam)).toMatchObject({ kare, kesik: false, oran: 192000 });
  expect(await ac(b, toplam - 80)).toMatchObject({ kare: kare - 10, kesik: true });
});
test('EXTENSIBLE, sıra dışı bölümler, tek boylu dolgu', async () => {
  const w = wavYap(new Float32Array(60), 48000, 6, 's24');
  expect(new DataView(w.buffer).getUint16(56, true)).toBe(0xfffe);
  expect(await ac(w)).toMatchObject({ kanal: 6, depo: 's24', kare: 10 });
  const m = wavYap(Float32Array.of(0.25, -0.25), 48000, 1, 's16'), ek = new Uint8Array([76, 73, 83, 84, 3, 0, 0, 0, 1, 2, 3, 0]);
  const b = new Uint8Array(m.length + ek.length); b.set(m.subarray(0, 12)); b.set(ek, 12); b.set(m.subarray(12), 12 + ek.length);
  expect(await ac(b)).toMatchObject({ kare: 2, veriBas: m.length - 4 + ek.length });
});
test('kesik ve kapanmamış dosya: gerçekten olan kadar', async () => {
  const w = wavYap(new Float32Array(1000), 48000, 1, 'f32'), bas = w.length - 4000;
  for (const n of [0, 3, 4, 2001]) expect(await ac(w.slice(0, bas + n))).toMatchObject({ kare: Math.floor(n / 4), kesik: true });
  for (const boy of [0, 0xffffffff]) {
    const k = w.slice(), d = new DataView(k.buffer); d.setUint32(bas - 4, boy, true); d.setUint32(4, boy, true);
    expect(await ac(k)).toMatchObject({ kare: 1000, kesik: true });
  }
});
test('kötü niyetli başlık reddedilir ya da sınırda kalır', async () => {
  const w = wavYap(new Float32Array(100), 48000, 2, 's16'), d = (f: (v: DataView) => void): Uint8Array => { const k = w.slice(); f(new DataView(k.buffer)); return k; };
  const kotu: [string, Uint8Array][] = [
    ['kanal 0', d(v => v.setUint16(58, 0, true))], ['kanal 65535', d(v => v.setUint16(58, 65535, true))], ['oran 0', d(v => v.setUint32(60, 0, true))], ['oran dev', d(v => v.setUint32(60, 0xffffffff, true))],
    ['blok uymuyor', d(v => v.setUint16(68, 3, true))], ['bit 7', d(v => v.setUint16(70, 7, true))], ['ADPCM', d(v => v.setUint16(56, 2, true))], ['RIFF değil', d(v => v.setUint32(0, 1, true))], ['boş', new Uint8Array(0)], ['12 bayt', w.slice(0, 12)]];
  for (const [ad, b] of kotu) await expect(ac(b), ad).rejects.toThrow(WavHatasi);
  const cok = new Uint8Array(12 + 8 * 5000); cok.set(w.subarray(0, 12)); for (let i = 0; i < 5000; i++) cok.set([97, 98, 99, 100, 0, 0, 0, 0], 12 + i * 8);
  await expect(ac(cok)).rejects.toThrow('çok fazla bölüm');
  const rf = wavBasligiYaz({ oran: 48000, kanal: 1, depo: 'f32', kare: 2 ** 32 }); new DataView(rf.buffer).setBigUint64(28, 2n ** 60n, true);
  await expect(ac(rf)).rejects.toThrow('RF64');
});
test('20.000 rastgele bozulmuş başlık: ya WavHatasi ya da dosyaya sığan sonuç', async () => {
  const r = rast(7), w = wavYap(new Float32Array(64), 48000, 2, 'f32'), rf = wavBasligiYaz({ oran: 48000, kanal: 2, depo: 's24', kare: 2 ** 31 });
  let ret = 0;
  for (let i = 0; i < 20_000; i++) {
    const b = (i % 2 ? w : rf).slice(0, tam(r, 0, 1) ? undefined : tam(r, 0, 120));
    for (let k = tam(r, 1, 6); k--;) if (b.length) b[tam(r, 0, Math.min(b.length, 104) - 1)] = tam(r, 0, 255);
    try { const g = await ac(b); if (g.veriBas + g.kare * g.blok > b.length || g.kanal > 64 || !Number.isSafeInteger(g.kare)) throw new Error(`taştı ${i}`); } catch (h) { if (!(h instanceof WavHatasi)) throw h; ret++; }
  }
  expect(ret).toBeGreaterThan(1000);
});
