import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import type { GuzelAyar } from '../../src/ortak/sozlesme.ts';
import type { Medya, Proje, SesBelgesi } from '../../src/ortak/proje.ts';
import { araSupur, islenmisTemizle as temizleAsil, type TemizlikSonucu } from '../../src/ana/temizlik.ts';
import { Depo, diskBasvurulari } from '../../src/cekirdek/depo.ts';
import { hamaDon, hamSes, islenmisBelgeKur, islenmisKoy } from '../../src/cekirdek/guzellestir.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { projeOku } from '../../src/cekirdek/sema.ts';
import { gecici, rast, sec, sesMedyasi, tam, temizle, type Rast } from '../cekirdek/uretec.ts';

const kok = gecici('temizlik'), AYAR: GuzelAyar = { dertler: ['roket'], guc: 50, duzey: true }, BOY = 64, GUN = 86_400_000, hic = (): boolean => false;
const islenmisTemizle = (d: Depo, mesgul: () => boolean, simdi?: number): Promise<TemizlikSonucu | null> => temizleAsil(d, mesgul, y => diskBasvurulari(y, () => new Promise(c => setImmediate(c))), simdi);
afterAll(() => temizle(kok));
let no = 0;
const kur = (): Depo => Depo.olustur(path.join(kok, `p${++no}`), 'x', 48000);
const yolu = (d: Depo, id: string): string => path.join(d.klasor, 'medya', 'islenmis', `${id}.wav`), varMi = (d: Depo, id: string): boolean => fs.existsSync(yolu(d, id));
const islenmisler = (d: Depo): string[] => fs.readdirSync(path.join(d.klasor, 'medya', 'islenmis')).map(a => a.slice(0, 36));
function yaz(d: Depo, id: string): void { fs.writeFileSync(yolu(d, id), Buffer.alloc(BOY, 7)); fs.chmodSync(yolu(d, id), 0o444); }
function kayitEkle(d: Depo): string { const m = { ...sesMedyasi(1000), boy: BOY }; fs.writeFileSync(path.join(d.klasor, m.konum.tur === 'proje' ? m.konum.yol : ''), Buffer.alloc(BOY, 1)); d.uygula(I.sesEkle(d.proje, m, I.belgeKur(m), 'Kayıt', 'diyalog', 0)!); return m.id; }
function guzel(d: Depo, klip: string): string {
  const k = d.proje.klipler.find(x => x.id === klip)!, h = hamSes(d.proje, k)!, id = crypto.randomUUID();
  const m: Medya = { ...h.medya, id, konum: { tur: 'proje', yol: `medya/islenmis/${id}.wav` }, boy: BOY, sha256: null, tur: 'islenmis', uretim: { islem: 'guzellestir', kaynaklar: [h.medya.id], param: {} } }, belge: SesBelgesi = islenmisBelgeKur(h.belge, m);
  yaz(d, id); d.uygula(islenmisKoy(d.proje, [klip], [{ hamBelge: h.belge.id, medya: m, belge }], AYAR)!);
  return id;
}
const calan = (p: Proje): string[] => { const b = new Map(p.belgeler.map(x => [x.id, x])); return p.klipler.flatMap(k => { const g = k.ekler?.['resona.guzellestir'] as { belge?: string } | undefined, x = g?.belge ? b.get(g.belge) : undefined; const m = x?.kanallar[0]?.[0]?.medya; return m ? [m] : []; }); };
const yenidenAc = (d: Depo): Depo => { d.kapat(); return Depo.ac(d.klasor); };
function eskit(d: Depo, tur = 24, adim = 25): Depo { const z = d.proje.izler[0]!.id; for (let i = 0; i < tur; i++) { for (let j = 0; j < adim; j++) d.uygula(I.izDegistir(d.proje, z, { kazanc: -1 - (i * adim + j) % 40 }, 'Düzey')!); d = yenidenAc(d); } return d; }

describe('kullanılmayan işlenmiş dosyalar', () => {
  test('geri alma geçmişinde ya da duran kayıtlarda geçen dosya durur; geçmişten düşünce çöpe gider, süresi dolunca silinir', async () => {
    let d = kur(); const ham = kayitEkle(d), klip = d.proje.klipler[0]!.id, l = [guzel(d, klip), guzel(d, klip), guzel(d, klip)], simdi = Date.now();
    expect(await islenmisTemizle(d, hic)).toMatchObject({ tasinan: 0 }); d = yenidenAc(d); expect(await islenmisTemizle(d, hic)).toMatchObject({ tasinan: 0 }); expect(islenmisler(d).sort()).toEqual([...l].sort());
    d = eskit(d); expect(await islenmisTemizle(d, hic, simdi)).toMatchObject({ tasinan: 2, silinen: 0 }); expect(islenmisler(d)).toEqual([l[2]]);
    const cop = fs.readdirSync(path.join(d.klasor, 'cop')); expect(cop).toHaveLength(1); expect(fs.readdirSync(path.join(d.klasor, 'cop', cop[0]!))).toHaveLength(2);
    expect(await islenmisTemizle(d, hic, simdi + 5 * GUN)).toMatchObject({ silinen: 0 }); expect(await islenmisTemizle(d, hic, simdi + 9 * GUN)).toMatchObject({ silinen: 2, bayt: 2 * BOY }); expect(fs.readdirSync(path.join(d.klasor, 'cop'))).toEqual([]);
    expect(fs.existsSync(path.join(d.klasor, 'medya', 'kayit', `${ham}.wav`))).toBe(true); expect(varMi(d, l[2]!)).toBe(true); d.kapat();
  });
  test('adlı dönüş noktasının dosyası hep durur, noktaya dönülünce çalar', async () => {
    let d = kur(); kayitEkle(d); const klip = d.proje.klipler[0]!.id, a = guzel(d, klip), b = guzel(d, klip); d.geriAl(); d.nokta('Beğendiğim'); d.uygula(hamaDon(d.proje, [klip])!); d = eskit(d);
    expect(await islenmisTemizle(d, hic)).toMatchObject({ tasinan: 1 }); expect([varMi(d, a), varMi(d, b)]).toEqual([true, false]);
    d.noktayaDon(d.noktalar()[0]!.dosya); expect(calan(d.proje)).toEqual([a]); expect(d.yolCoz(d.proje.medya.find(m => m.id === a)!)).not.toBeNull(); d.kapat();
  });
  test('çöpteki dosya yeniden gerekirse kendiliğinden geri gelir', async () => {
    let d = kur(); kayitEkle(d); const klip = d.proje.klipler[0]!.id, a = guzel(d, klip), kaynak = d.proje.klipler[0]!.ekler; d.uygula(hamaDon(d.proje, [klip])!); d = eskit(d); expect(await islenmisTemizle(d, hic)).toMatchObject({ tasinan: 1 });
    const m = d.proje.medya.find(x => x.id === a)!; expect(d.yolCoz(m)).toBeNull(); d.uygula({ ad: 'x', geri: [], ileri: [{ tablo: 'klipler', id: klip, alan: 'ekler', deger: kaynak as never }] }); expect(d.coptenAl(m)).toBe(true); expect(d.yolCoz(m)).toBe(yolu(d, a)); d.kapat();
  });
  test('yarıda kalan işin sahipsiz dosyası bir saat sonra çöpe gider; başka türden ve tanınmayan dosyaya dokunulmaz', async () => {
    const d = kur(); kayitEkle(d); const sahipsiz = crypto.randomUUID(), taze = crypto.randomUUID(), acilmis = { ...sesMedyasi(1000, 48000, 1, 'acilmis'), boy: BOY }; acilmis.konum = { tur: 'proje', yol: `medya/islenmis/${acilmis.id}.wav` };
    d.uygula(I.sesEkle(d.proje, acilmis, I.belgeKur(acilmis), 'Müzik', 'muzik', 0)!); d.uygula(I.klipSil(d.proje, [d.proje.klipler.at(-1)!.id])!); yaz(d, sahipsiz); yaz(d, taze); yaz(d, acilmis.id); fs.writeFileSync(path.join(d.klasor, 'medya', 'islenmis', 'benim.wav'), 'x');
    fs.chmodSync(yolu(d, sahipsiz), 0o666); fs.utimesSync(yolu(d, sahipsiz), new Date(Date.now() - 2 * 3600_000), new Date(Date.now() - 2 * 3600_000)); fs.chmodSync(yolu(d, sahipsiz), 0o444);
    expect(await islenmisTemizle(d, hic)).toMatchObject({ tasinan: 1 }); expect([sahipsiz, taze, acilmis.id].map(x => varMi(d, x))).toEqual([false, true, true]); expect(fs.existsSync(path.join(d.klasor, 'medya', 'islenmis', 'benim.wav'))).toBe(true); d.kapat();
  });
  test('kuşkulu her durumda hiçbir şey taşınmaz: bozuk kayıt, bozuk günlük, bozuk nokta, eksik nokta dosyası, süren iş, salt okunur, bağlı klasör', async () => {
    const taban = (): Depo => { const d = kur(); kayitEkle(d); const k = d.proje.klipler[0]!.id; guzel(d, k); d.nokta('n'); d.uygula(hamaDon(d.proje, [k])!); guzel(d, k); d.uygula(hamaDon(d.proje, [k])!); return eskit(d); };
    const nesil = (d: Depo): string[] => fs.readdirSync(path.join(d.klasor, 'nesil')).filter(a => a.endsWith('.json')).sort(), degis = (y: string): void => { const b = fs.readFileSync(y); b[b.length >> 1]! ^= 0x15; fs.writeFileSync(y, b); };
    const dene: [string, (d: Depo) => void][] = [
      ['nesil', d => degis(path.join(d.klasor, 'nesil', nesil(d)[4]!))], ['günlük', d => { const n = nesil(d)[5]!.replace('.json', '.gunluk'); degis(path.join(d.klasor, 'islem', n)); }], ['günlük yok', d => fs.rmSync(path.join(d.klasor, 'islem', nesil(d)[6]!.replace('.json', '.gunluk')))],
      ['nokta', d => fs.appendFileSync(path.join(d.klasor, 'nesil', 'noktalar.jsonl'), '{yarım\n')], ['nokta dosyası', d => fs.rmSync(path.join(d.klasor, 'nesil', `${d.noktalar()[0]!.dosya}.json`))],
    ];
    for (const [ad, boz] of dene) { const d = taban(); boz(d); const once = islenmisler(d); expect(await islenmisTemizle(d, hic), ad).toBeNull(); expect(islenmisler(d), ad).toEqual(once); d.kapat(); }
    const d = taban(), once = islenmisler(d); expect(await islenmisTemizle(d, () => true)).toBeNull(); expect(islenmisler(d)).toEqual(once); d.kapat();
    const s = Depo.ac(d.klasor, { salt: true }); expect(await islenmisTemizle(s, hic)).toBeNull(); expect(islenmisler(s)).toEqual(once); s.kapat();
    const dis = path.join(kok, 'dis'); fs.renameSync(path.join(d.klasor, 'medya', 'islenmis'), dis); fs.symlinkSync(dis, path.join(d.klasor, 'medya', 'islenmis'), 'junction');
    const j = Depo.ac(d.klasor); expect(await islenmisTemizle(j, hic)).toBeNull(); expect(fs.readdirSync(dis)).toHaveLength(once.length); j.kapat(); fs.rmdirSync(path.join(d.klasor, 'medya', 'islenmis')); fs.renameSync(dis, path.join(d.klasor, 'medya', 'islenmis'));
  });
  test('tarama sürerken yapılan değişiklik ve kapanış gözetilir', async () => {
    let d = kur(); kayitEkle(d); const klip = d.proje.klipler[0]!.id, a = guzel(d, klip), ek = d.proje.klipler[0]!.ekler; d.uygula(hamaDon(d.proje, [klip])!); d = eskit(d);
    const is = islenmisTemizle(d, hic); d.uygula({ ad: 'x', geri: [], ileri: [{ tablo: 'klipler', id: klip, alan: 'ekler', deger: ek as never }] }); expect(await is).toMatchObject({ tasinan: 0 }); expect(varMi(d, a)).toBe(true);
    d.geriAl(); d.uygula(I.izDegistir(d.proje, d.proje.izler[0]!.id, { kazanc: -3 }, 'Düzey')!); const iki = islenmisTemizle(d, hic); d.kapat(); expect(await iki).toBeNull(); expect(varMi(d, a)).toBe(true);
  });
  test('iş başlayınca tarama hemen bırakılır, hiçbir dosya taşınmaz', async () => {
    let d = kur(); kayitEkle(d); const klip = d.proje.klipler[0]!.id; for (let i = 0; i < 3; i++) guzel(d, klip); d = eskit(d); const once = islenmisler(d);
    let is = false, birakildi = false; const s = performance.now(); setTimeout(() => { is = true; }, 50);
    expect(await temizleAsil(d, () => is, (_y, iptal) => new Promise((_c, r) => iptal.addEventListener('abort', () => { birakildi = true; r(new Error('iptal')); })))).toBeNull(); expect(birakildi).toBe(true); expect(performance.now() - s).toBeLessThan(1000); expect(islenmisler(d)).toEqual(once);
    await expect(temizleAsil(d, hic, () => Promise.reject(new Error('disk')))).rejects.toThrow('disk'); expect(islenmisler(d)).toEqual(once);
    expect(await islenmisTemizle(d, hic)).toMatchObject({ tasinan: 2 }); d.kapat();
  });
  test('süreç taşımanın ortasında ölürse proje açılır, kayıp dosya olmaz', async () => {
    let d = kur(); kayitEkle(d); const klip = d.proje.klipler[0]!.id; for (let i = 0; i < 40; i++) guzel(d, klip); const son = calan(d.proje); d = eskit(d); d.kapat();
    const src = (y: string): string => new URL(`../../src/${y}`, import.meta.url).href, kod = `const { Depo, diskBasvurulari } = await import(${JSON.stringify(src('cekirdek/depo.ts'))}), { islenmisTemizle } = await import(${JSON.stringify(src('ana/temizlik.ts'))}), fs = (await import('node:fs')).default, r = fs.renameSync; let n = 0; fs.renameSync = (...a) => { r(...a); if (/islenmis/.test(a[0]) && ++n === 17) process.kill(process.pid, 'SIGKILL'); }; await islenmisTemizle(Depo.ac(${JSON.stringify(d.klasor)}), () => false, y => diskBasvurulari(y, async () => {}));`;
    const s = spawnSync(process.execPath, ['--input-type=module', '-e', kod], { encoding: 'utf8', windowsHide: true }); expect(s.status, s.stderr).not.toBe(0); const kalan = islenmisler(d); expect(kalan).toHaveLength(23); expect(kalan).toContain(son[0]);
    const e = Depo.ac(d.klasor); expect(e.rapor.bozukNesiller).toEqual([]); expect(calan(e.proje)).toEqual(son); expect(await islenmisTemizle(e, hic)).toMatchObject({ tasinan: 22 }); expect(islenmisler(e)).toEqual(son); e.kapat();
  });
  test('rastgele proje: temizlikten sonra duran hiçbir kayıtta, noktada ve geri alma adımında dosya eksik değil', async () => {
    for (const tohum of [1, 2, 3]) {
      const r: Rast = rast(tohum); let d = kur(), tasinan = 0; const hamlar = [kayitEkle(d), kayitEkle(d), kayitEkle(d)];
      const eksik = (p: Proje): string[] => calan(p).filter(id => !varMi(d, id));
      for (let tur = 0; tur < 45; tur++) {
        for (let i = tam(r, 4, 28); i > 0; i--) {
          const k = sec(r, d.proje.klipler), z = r();
          if (z < 0.2) guzel(d, k.id); else if (z < 0.28) { const x = hamaDon(d.proje, [k.id]); if (x) d.uygula(x); } else if (z < 0.45) d.geriAl(); else if (z < 0.55) d.yinele(); else if (z < 0.57) d.nokta(`n${tur}`); else if (z < 0.6 && d.noktalar().length) d.noktayaDon(sec(r, d.noktalar()).dosya);
          else if (z < 0.7 && k.uzunluk > 10) { const x = I.klipBol(d.proje, [k.id], k.bas + (k.uzunluk >> 1)); if (x) d.uygula(x); } else if (d.proje.klipler.length > 6) { const x = I.klipSil(d.proje, [k.id]); if (x) d.uygula(x); } else { const x = I.klipTasi(d.proje, [k.id], tam(r, -500, 500)); if (x) d.uygula(x); }
        }
        d = yenidenAc(d); const s = await islenmisTemizle(d, hic, Date.now() + tur * GUN); expect(s).not.toBeNull(); tasinan += s!.tasinan; expect(s!.donen).toBe(0);
      }
      for (const a of fs.readdirSync(path.join(d.klasor, 'nesil')).filter(x => x.endsWith('.json'))) expect(eksik(projeOku(fs.readFileSync(path.join(d.klasor, 'nesil', a))).dosya.proje), a).toEqual([]);
      for (const id of hamlar) expect(fs.existsSync(path.join(d.klasor, 'medya', 'kayit', `${id}.wav`))).toBe(true);
      do expect(eksik(d.proje)).toEqual([]); while (d.geriAl()); while (d.yinele()) expect(eksik(d.proje)).toEqual([]);
      expect(tasinan).toBeGreaterThan(0); d.kapat();
    }
  }, 120000);
});

describe('yarım kalan paket klasörü', () => {
  const kayitYolu = (d: Depo, id: string): string => path.join(d.klasor, 'medya', 'kayit', `${id}.wav`), wav = (d: Depo): string => { const id = crypto.randomUUID(); fs.writeFileSync(kayitYolu(d, id), 'x'); fs.chmodSync(kayitYolu(d, id), 0o444); return id; }, duruyor = (d: Depo, id: string): boolean => fs.existsSync(kayitYolu(d, id));
  const ara = (d: Depo, liste?: unknown): string => { const y = path.join(d.klasor, 'medya', `.paket-${crypto.randomUUID()}`); fs.mkdirSync(y); fs.writeFileSync(path.join(y, `${crypto.randomUUID()}.mp4`), 'x'); if (liste !== undefined) fs.writeFileSync(path.join(y, 'liste.json'), typeof liste === 'string' ? liste : JSON.stringify(liste)); return y; };
  test('listedeki sahipsiz ses silinir; projedeki, geri alınmış, günlüğü olan ve listede olmayan kalır', async () => {
    let d = kur(); const projede = kayitEkle(d), geriAlinan = kayitEkle(d); d.geriAl(); const sahipsiz = wav(d), gunluklu = wav(d), listesiz = wav(d); fs.writeFileSync(path.join(d.klasor, 'medya', 'kayit', `${gunluklu}.gunluk.jsonl`), 'x');
    const y = ara(d, [projede, geriAlinan, sahipsiz, gunluklu]); d = yenidenAc(d); await araSupur(d);
    expect([projede, geriAlinan, sahipsiz, gunluklu, listesiz].map(x => duruyor(d, x))).toEqual([true, true, false, true, true]); expect(fs.existsSync(y)).toBe(false); d.kapat();
  });
  test('listesi olmayan ya da bozuk klasör silinir ama hiçbir kayda dokunulmaz', async () => {
    const d = kur(), id = wav(d);
    for (const l of [undefined, '["', [id, '../kayit/x'], { 0: id }, `["${id}"`]) { const y = ara(d, l); await araSupur(d); expect(fs.existsSync(y)).toBe(false); expect(duruyor(d, id)).toBe(true); }
    d.kapat();
  });
  test('adı uymayan klasör, bağ, içindeki yabancı dosya ve kuşkulu projedeki her şey kalır', async () => {
    let d = kur(); const medya = path.join(d.klasor, 'medya'), id = wav(d), dis = path.join(kok, 'dis'); fs.mkdirSync(dis); fs.writeFileSync(path.join(dis, `${id}.wav`), 'x');
    for (const a of ['.paket-', '.paket-benim', 'paket-' + id, `.paket-${id}-x`]) { fs.mkdirSync(path.join(medya, a)); fs.writeFileSync(path.join(medya, a, `${id}.wav`), 'x'); }
    fs.symlinkSync(dis, path.join(medya, `.paket-${crypto.randomUUID()}`), 'junction'); fs.writeFileSync(path.join(medya, `.paket-${crypto.randomUUID()}`), 'x');
    const y = ara(d); fs.writeFileSync(path.join(y, 'benim.wav'), 'x'); fs.mkdirSync(path.join(y, 'alt')); const once = fs.readdirSync(medya); await araSupur(d);
    expect(fs.readdirSync(medya)).toEqual(once); expect(fs.readdirSync(y).sort()).toEqual(['alt', 'benim.wav']); expect(fs.readdirSync(dis)).toHaveLength(1); for (const a of once.filter(x => x.startsWith('.paket-benim'))) expect(fs.readdirSync(path.join(medya, a))).toHaveLength(1);
    d.uygula(I.izEkle(d.proje, 'z')!); const z = ara(d, [id]), g = path.join(d.klasor, 'islem', fs.readdirSync(path.join(d.klasor, 'islem')).at(-1)!); d.kapat(); fs.appendFileSync(g, 'bozuk\n'); d = Depo.ac(d.klasor);
    await araSupur(d); expect(duruyor(d, id)).toBe(true); expect(fs.existsSync(z)).toBe(true); d.kapat();
  });
});
