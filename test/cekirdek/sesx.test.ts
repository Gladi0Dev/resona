import { expect, test } from 'vitest';
import type { Proje } from '../../src/ortak/proje.ts';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { panYasasi } from '../../src/cekirdek/miks.ts';
import { renkTonu, sesxMetni, sesxYaz } from '../../src/cekirdek/sesx.ts';
import { sesMedyasi } from './uretec.ts';

const O = 48000, yol = (x: { konum: { tur: string; yol?: string } }): { mutlak: string; goreli: string } => ({ mutlak: `C:\\P\\${x.konum.yol!.replaceAll('/', '\\')}`, goreli: x.konum.yol! });
const oz = (xml: string, ad: string): string[] => [...xml.matchAll(new RegExp(`\\b${ad}="([^"]*)"`, 'g'))].map(m => m[1]!);
const etiketler = (xml: string): boolean => {
  const l: string[] = [], s = xml.replace(/<\?[\s\S]*?\?>|<!DOCTYPE sesx>|<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  for (const m of s.matchAll(/<(\/?)([\w:]+)((?:\s+[\w:]+="[^"<]*")*)\s*(\/?)>/g)) { if (m[1]) { if (l.pop() !== m[2]) return false; } else if (!m[4]) l.push(m[2]!); }
  return l.length === 0 && !/<(?![/\w])/.test(s) && !/&(?!amp;|lt;|gt;|quot;)/.test(s);
};
const kur = (): Proje => {
  let p = bosProje('Deneme & "Türkçe"', O); const yap = (i: ReturnType<typeof I.klipSil>): void => { p = I.uygula(p, i!, 'ileri'); };
  const a = sesMedyasi(10 * O), b = sesMedyasi(7 * 44100, 44100, 2, 'iceAlinan');
  yap(I.sesEkle(p, a, I.belgeKur(a), 'Ayşe <1>', 'diyalog', 2 * O)); yap(I.sesEkle(p, b, I.belgeKur(b), 'Müzik', 'muzik', O));
  return p;
};

test('izler, klip yerleri ve dosyalar örneği örneğine yazılır', () => {
  const p = kur(), s = sesxYaz(p, 'Deneme.sesx', yol);
  expect(s.klip).toBe(2); expect(s.notlar).toHaveLength(1); expect(s.notlar[0]).toMatch(/Stereo kliplerin/); expect(etiketler(s.metin)).toBe(true);
  expect(s.metin).toContain('Ayşe &lt;1&gt;'); expect(s.metin).toContain('sampleRate="48000"');
  expect(oz(s.metin, 'relativePath')).toEqual(p.medya.map(m => (m.konum as { yol: string }).yol));
  const k = s.metin.match(/<audioClip [^>]*>/g)!;
  expect(k[0]).toContain(`startPoint="${2 * O}"`); expect(k[0]).toContain(`endPoint="${12 * O}"`); expect(k[0]).toContain(`sourceOutPoint="${10 * O}"`);
  expect(k[1]).toContain(`startPoint="${O}"`); expect(k[1]).toContain(`endPoint="${8 * O}"`);
  expect(s.metin.match(/<channel index/g)).toHaveLength(3);
});

test('kesilen, kısılan, susturulan ve yumuşatılan klip aynen taşınır', () => {
  let p = kur(); const k = p.klipler[0]!;
  p = { ...p, klipler: p.klipler.map(x => x.id === k.id ? { ...x, bas: 3 * O, icerikBas: O, uzunluk: 4 * O, kazanc: -6, sustur: true, girisFade: { uzunluk: 480, egri: 'kosinus', bukum: 0, capraz: false }, cikisFade: { uzunluk: 960, egri: 'kosinus', bukum: 0, capraz: false } } : x), izler: p.izler.map(z => z.id !== k.iz ? z : { ...z, kazanc: 3, pan: -0.5, solo: true }) };
  const x = sesxYaz(p, 'a.sesx', yol).metin, z = x.match(/<audioTrack[\s\S]*?<\/audioTrack>/g)![1]!, c = /<audioClip[\s\S]*?<\/audioClip>/.exec(z)![0];
  expect(c).toContain(`sourceInPoint="${O}" sourceOutPoint="${5 * O}" startPoint="${3 * O}"`); expect(c).toContain('name="static gain" parameterValue="0.501187234"'); expect(c).toContain('name="mute" parameterValue="1"');
  expect(c).toContain('endPoint="480" shape="0" startPoint="0"'); expect(c).toContain(`endPoint="${4 * O}" shape="0" startPoint="${4 * O - 960}"`);
  expect(z).toContain('solo="true"'); expect(z).toContain('name="volume" parameterValue="1.412537545"'); expect(z).toContain('name="Pan" parameterValue="-58.578643763"');
});

test('Audition’ın pan eğrisi ve stereo kısması karşılanır: iki kulağa giden düzey Resona’yla aynı', () => {
  const audition = (pan: number): [number, number] => { const q = pan / 100, l = q > 0 ? 1 - q : 1, r = q < 0 ? 1 + q : 1, n = Math.hypot(l, r); return [l / n, r / n]; };
  for (const pan of [-1, -0.7, -0.5, 0, 0.25, 0.5, 1]) for (const stereo of [false, true]) {
    let p = kur(); const k = p.klipler[stereo ? 1 : 0]!; p = { ...p, izler: p.izler.map(z => z.id !== k.iz ? z : { ...z, pan }) };
    const x = sesxYaz(p, 'a.sesx', yol).metin.match(/<audioTrack[\s\S]*?<\/audioTrack>/g)![stereo ? 2 : 1]!, [l, r] = audition(Number(/name="Pan" parameterValue="([^"]*)"/.exec(x)![1])), g = Number(/id="clipGain"[\s\S]*?name="static gain" parameterValue="([^"]*)"/.exec(x)![1]);
    const { denge, mono } = panYasasi(pan, -3), b = stereo ? 1 : mono; expect(l * g).toBeCloseTo(b * (denge > 0 ? 1 - denge : 1), 6); expect(r * g).toBeCloseTo(b * (denge < 0 ? 1 + denge : 1), 6);
  }
});

test('replikler işaret olur, video kendi izinde durur, taşınmayan söylenir', () => {
  let p = kur(); const v = { ...sesMedyasi(1), tur: 'video' as const, ses: undefined, konum: { tur: 'proje' as const, yol: 'medya/video/v.mp4' }, video: { en: 1920, boy: 1080, hiz: { pay: 24000, payda: 1001 }, kareSayisi: 240 } };
  const kar = { id: crypto.randomUUID(), ad: 'Can', renk: '#ff0000', tarif: '', oyuncu: null }, r = { id: crypto.randomUUID(), karakter: kar.id, giris: O, cikis: 2 * O, metin: 'Ne? <b>]]></b>\n& gel' };
  p = { ...p, medya: [...p.medya, v as never], videolar: [{ id: crypto.randomUUID(), medya: v.id, vekil: null, bas: 0, uzunluk: 480480, ilkKare: 0, goster: true }], karakterler: [kar], replikler: [r as never], izler: p.izler.map(z => z.id !== p.klipler[0]!.iz ? z : { ...z, efektler: [{ id: 'e', tur: 'yanki', surum: 1, acik: true, karisim: 1, konum: 'faderOnce', param: {} }] }) };
  const s = sesxYaz(p, 'a.sesx', yol); expect(etiketler(s.metin)).toBe(true);
  expect(s.metin).toContain('sampleSize="1001" timeScale="24000" width="1920"'); expect(s.metin).toContain('mediaHandler="ImporterHost"'); expect(s.metin).toContain('<xmpDM:startTime>48000</xmpDM:startTime><xmpDM:duration>48000</xmpDM:duration><xmpDM:name>Can: Ne? &lt;b&gt;]]&gt;&lt;/b&gt; &amp; gel<');
  expect(s.metin.split(']]>')).toHaveLength(2); expect(s.notlar.join()).toMatch(/İz efektleri taşınmaz: “Ayşe/);
});

test('sesi bulunamayan klip atlanır ve söylenir; renk ve metin temizliği', () => {
  const p = kur(), s = sesxYaz(p, 'a.sesx', x => x.id === p.medya[0]!.id ? null : yol(x)); expect(s.klip).toBe(1); expect(s.notlar[0]).toMatch(/^1 klip taşınamadı/); expect(etiketler(s.metin)).toBe(true);
  expect([renkTonu('#ff0000'), renkTonu('#00ff00'), renkTonu('#0000ff'), renkTonu('#808080'), renkTonu(null)]).toEqual([0, 120, 240, -1, -1]); expect(sesxMetni('a\u0000\ud800<"&')).toBe('a\ufffd&lt;&quot;&amp;');
});
