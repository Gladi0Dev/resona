import { beforeEach, expect, it, vi } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { alimlari, kullanilan } from '../../src/arayuz/mantik/replik.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import type { Alim, Kimlik, Klip, Proje } from '../../src/ortak/proje.ts';
import { rast, sec, sesMedyasi, tam } from '../cekirdek/uretec.ts';

const SN = 48000, T = { tamam: true, deger: null };
let p: Proje, geri: Islem[] = [], ileri: Islem[] = [], surum = 0, boy = 1, noktalar: Proje[] = [], D: typeof import('../../src/arayuz/durum.ts');
const bildir = (): void => { surum++; D.olayIsle({ t: 'durum', durum: { proje: p, surum, geriAd: geri.at(-1)?.ad ?? null, yineleAd: ileri.at(-1)?.ad ?? null, diskte: true, kurtarilan: 0, salt: false } }); };
const isle = (i: Islem): typeof T => { p = I.uygula(p, i, 'ileri'); geri.push(i); ileri = []; bildir(); return T; };
const kopru: Record<string, unknown> = {
  uygula: async (i: Islem) => isle(i),
  geriAl: async () => { const i = geri.pop()!; p = I.uygula(p, i, 'geri'); ileri.push(i); bildir(); return T; },
  yinele: async () => { const i = ileri.pop()!; p = I.uygula(p, i, 'ileri'); geri.push(i); bildir(); return T; },
  noktayaDon: async (n: string) => { const i = I.farkIslemi(p, noktalar[Number(n)]!, 'nokta'); return i ? isle(i) : { tamam: false, kod: 'ayni', ileti: 'aynı' }; },
  kayitBasla: async (replik: Kimlik | null, bas: number, _sn: number, iz: Kimlik | null) => {
    const m = sesMedyasi(Math.round(boy * SN)), belge = I.belgeKur(m); isle(I.alimYerlestir(p, { medya: m, belge, alim: I.alimKur(m, belge), replik, konum: bas, iz })!);
    D.olayIsle({ t: 'kayit', durum: 'bitti' } as Parameters<typeof D.olayIsle>[0]); return T;
  },
};
const srt = (l: [number, number, string][]): Islem => I.srtEkle(p, l.map(([a, b, metin], i) => ({ no: i + 1, basMs: a * 1000, sonMs: b * 1000, metin, konusan: 'Ayşe' })), { ...sesMedyasi(1), tur: 'altyazi' })!;
const sor = () => { const s = D.useArayuz.getState(); return s.uyarilar.filter(u => D.uyariGecerli(s, u)); }, soru = () => sor().find(u => u.konu === 'alim');
const bas = async (ad: string): Promise<void> => { const u = sor().find(x => x.eylemler.some(e => e.ad === ad))!; expect(u, ad).toBeTruthy(); D.uyariKapat(u.no); u.eylemler.find(e => e.ad === ad)!.yap(); await bekle(); };
const bekle = (): Promise<void> => new Promise(c => setImmediate(c)), belgesi = (k: Klip): string => k.kaynak.tur === 'belge' ? k.kaynak.belge : '';
const kaydet = async (r: number | null, iz: Kimlik | null = null, imlec = 0): Promise<Alim> => { D.useArayuz.setState({ kayitIz: iz, replik: r === null ? null : p.replikler[r]!.id, imlec }); await D.kayitDugmesi(); await bekle(); return p.alimlar.at(-1)!; };
const kullan = async (a: Alim): Promise<void> => { await D.islemUygula(I.alimSec(p, a.replik!, a.id)); await bekle(); };
const calan = (): string[] => p.klipler.map(k => `${p.izler.find(z => z.id === k.iz)!.ad}: ${p.alimlar.findIndex(a => a.belge === belgesi(k)) + 1}`).sort();
function denetle(ne: string): void {
  const l = new Map<string, Klip[]>();
  for (const k of p.klipler) l.set(belgesi(k), [...l.get(belgesi(k)) ?? [], k]);
  for (const x of l.values()) for (const [i, a] of x.entries()) for (const b of x.slice(i + 1)) if (a.icerikBas < b.icerikBas + b.uzunluk && b.icerikBas < a.icerikBas + a.uzunluk) throw new Error(`Aynı tekrar iki kez çalıyor: ${ne}`);
  for (const r of p.replikler) if (new Set(I.replikKlipleri(p, r.id).map(belgesi)).size > 1) throw new Error(`Replikte iki tekrar birden kullanılıyor: ${ne}`);
}
beforeEach(async () => {
  vi.stubGlobal('window', globalThis); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }); vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('resona', new Proxy(kopru, { get: (o, a: string) => a === 'then' ? undefined : o[a] ?? (async () => ({ tamam: true, deger: a === 'sonProjeler' ? [] : null })) }));
  await (await import('../../src/arayuz/kopru.ts')).kopruKur(); D = await import('../../src/arayuz/durum.ts');
  p = bosProje('x', SN); geri = []; ileri = []; noktalar = []; boy = 1; p = I.uygula(p, srt([[1, 2.5, 'bir'], [10, 11, 'iki'], [10.7, 12, 'üç']]), 'ileri'); bildir();
  D.useArayuz.setState({ ses: { hazir: true, girisler: [] } as never, uyarilar: [], geriSayim: 0 });
});

it('“İkisini de tut”tan sonra eski tekrarı kullanınca ses iki izde birden çalmaz; düzenlenmiş hâli gelir', async () => {
  const a = await kaydet(0); await kaydet(0); await bas('İkisini de tut'); expect(calan()).toEqual(['Ayşe 2: 1', 'Ayşe: 2']);
  await D.islemUygula(I.klipKazanc(p, [p.klipler.find(I.ayriKlip)!.id], -6)); await kullan(a);
  expect(calan()).toEqual(['Ayşe: 1']); expect(p.klipler[0]!.kazanc).toBe(-6); expect(I.ayriKlip(p.klipler[0]!)).toBe(false); expect(kullanilan(p, p.replikler[0]!)).toBe(a.id);
  await D.geriAl(); expect(calan()).toEqual(['Ayşe 2: 1', 'Ayşe: 2']); await D.yinele(); expect(calan()).toEqual(['Ayşe: 1']); await kullan(p.alimlar[1]!); expect(calan()).toEqual(['Ayşe: 2']);
});
it('kayıt geri alınınca sorusu kalkar, yineleyince döner; aynı tekrar ikinci kez ayrılamaz', async () => {
  const a = await kaydet(0); await kaydet(0); const eskisi = soru()!; expect(eskisi.ileti).toMatch(/^2\. tekrar/);
  await D.geriAl(); expect(calan()).toEqual(['Ayşe: 1']); expect(soru()).toBeUndefined(); expect(I.alimiAyir(p, a.id)).toBeNull();
  eskisi.eylemler.find(e => e.ad === 'İkisini de tut')!.yap(); await bekle(); expect(calan()).toEqual(['Ayşe: 1']);
  await D.yinele(); expect(soru()).toBeTruthy(); await bas('İkisini de tut'); expect(calan()).toEqual(['Ayşe 2: 1', 'Ayşe: 2']); expect(soru()).toBeUndefined();
  noktalar.push(p); await kaydet(0); expect(soru()).toBeTruthy(); await D.noktayaDon('0', 'n'); expect(soru()).toBeUndefined();
});
it('binen iki repliğin ilk kaydında “eski kayıt” denmez, tek kaydı kaldıran düğme çıkmaz', async () => {
  await kaydet(1); const b = await kaydet(2); expect(soru()).toMatchObject({ ileti: 'Kaydedildi. 2. replikle üst üste biniyor.', eylemler: [{ ad: 'Ayrı ize koy' }] });
  await bas('Ayrı ize koy'); expect(p.klipler).toHaveLength(2); expect(new Set(p.klipler.map(k => k.iz)).size).toBe(2); expect(p.replikler.map(r => r.durum)).toEqual(['bos', 'kaydedildi', 'kaydedildi']); expect(p.klipler.find(k => belgesi(k) === b.belge)!.bas).toBeCloseTo(10.7 * SN);
  boy = 3; await kaydet(null, null, 9 * SN); expect(soru()!.ileti).toBe('Kaydedildi. Altındaki eski kayıt duruyor.');
});
it('SRT yinelenince ve taşıma geri alınınca “Kayıtları da taşı” önerisi de döner', async () => {
  await kaydet(0); const oneri = () => D.useArayuz.getState().uyarilar.filter(u => u.konu === 'tasima').length;
  await D.islemUygula(srt([[3, 4.5, 'bir'], [10, 11, 'iki'], [10.7, 12, 'üç']])); expect(oneri()).toBe(0); D.olayIsle({ t: 'uyari', duzey: 'uyari', ileti: 'x', oneri: 'kayitlariTasi' }); expect(oneri()).toBe(1);
  await D.geriAl(); expect(oneri()).toBe(0); await D.yinele(); expect(oneri()).toBe(1); await bas('Kayıtları da taşı'); expect(oneri()).toBe(0); expect(p.klipler[0]!.bas).toBe(3 * SN);
  await D.geriAl(); expect(oneri()).toBe(1); await D.geriAl(); expect(oneri()).toBe(0);
  await D.islemUygula(I.klipSil(p, [p.klipler[0]!.id])); await D.islemUygula(srt([[4, 5.5, 'bir'], [10, 11, 'iki'], [10.7, 12, 'üç']])); await D.geriAl(); await D.yinele(); expect(oneri()).toBe(0);
});
it('altyazı geri alınınca onun uyarıları kalkar, kayık kalan kayıt yeniden söylenir', async () => {
  const kay = (sn: number) => srt([[1 + sn, 2.5 + sn, 'bir'], [10, 11, 'iki'], [10.7, 12, 'üç']]), var_ = (konu: string) => sor().filter(u => u.konu === konu).map(u => u.ileti);
  await D.islemUygula(kay(1)); D.olayIsle({ t: 'uyari', duzey: 'uyari', ileti: 'ezildi', konu: 'altyazi' }); expect(var_('altyazi')).toEqual(['ezildi']);
  await D.islemUygula(I.izDegistir(p, p.izler[0]!.id, { sustur: true }, 'sustur')); await D.geriAl(); expect(var_('altyazi')).toEqual(['ezildi']); await D.geriAl(); expect(var_('altyazi')).toEqual([]);
  await kaydet(0); await D.islemUygula(kay(2)); D.olayIsle({ t: 'uyari', duzey: 'uyari', ileti: 'ilk', oneri: 'kayitlariTasi' }); await D.islemUygula(kay(3)); D.olayIsle({ t: 'uyari', duzey: 'uyari', ileti: 'ezildi, kaldı', oneri: 'kayitlariTasi' });
  expect(var_('tasima')).toEqual(['ezildi, kaldı']); await D.geriAl(); expect(var_('tasima')).toEqual(['Bazı kayıtların sesi repliklerin eski yerinde kaldı.']); await D.geriAl(); expect(var_('tasima')).toEqual([]);
});
it('replik yeni yerinde yeniden kaydedilince taşıma önerisi gizlenir, eski tekrar seçilince döner', async () => {
  const a = await kaydet(0); await D.islemUygula(srt([[3, 4.5, 'bir'], [10, 11, 'iki'], [10.7, 12, 'üç']])); D.olayIsle({ t: 'uyari', duzey: 'uyari', ileti: 'x', oneri: 'kayitlariTasi' });
  const var_ = () => sor().some(u => u.konu === 'tasima'); expect(var_()).toBe(true); await kaydet(0); expect(var_()).toBe(false); await kullan(a); expect(var_()).toBe(true); await bas('Kayıtları da taşı'); expect(p.klipler[0]!.bas).toBe(3 * SN);
});
it('güzelleştirme sürerken ayarı geri almak işi durdurur, başka işlemi geri almak durdurmaz', async () => {
  await kaydet(0); const iz = p.klipler[0]!.iz, durdu: string[] = []; let baslayan = 0;
  kopru['guzellestir'] = async () => ({ tamam: true, deger: `is${++baslayan}` }); kopru['guzelVazgec'] = async (n: string) => { durdu.push(n); return T; };
  try {
    D.useArayuz.setState({ guzelIz: iz }); D.guzelAyarla({ dertler: ['roket'] }); await bekle(); await D.guzelUygula(); expect(baslayan).toBe(1);
    await D.islemUygula(I.klipKazanc(p, [p.klipler[0]!.id], -3)); await D.geriAl(); expect(durdu).toEqual([]);
    await D.geriAl(); expect(durdu).toEqual(['is1']); expect(D.useArayuz.getState().guzelIsi?.vazgeciliyor).toBe(true); expect(sor().some(u => u.ileti.includes('durduruldu'))).toBe(true);
    D.olayIsle({ t: 'guzel', is: 'is1', klipler: [], oran: 0, bitti: true, vazgecildi: true }); await D.yinele(); expect(D.useArayuz.getState().guzelIsi).toBeNull(); expect(durdu).toHaveLength(1);
  } finally { delete kopru['guzellestir']; delete kopru['guzelVazgec']; }
});
it('“Hepsine uygula” sürerken yeni kaydı ya da taşımayı geri almak öteki sesin işini durdurmaz', async () => {
  await D.islemUygula(srt([[1, 2.5, 'bir'], [10, 11, 'iki']])); const m = sesMedyasi(SN); await kaydet(0); await D.islemUygula(I.sesEkle(p, m, I.belgeKur(m), 'Mert', 'diger', 20 * SN, true)); const durdu: string[] = [], mert = p.klipler.at(-1)!.id;
  kopru['guzellestir'] = async () => ({ tamam: true, deger: 'i' }); kopru['guzelVazgec'] = async (n: string) => { durdu.push(n); return T; };
  try {
    D.useArayuz.setState({ guzelIz: p.klipler[0]!.iz }); D.guzelAyarla({ dertler: ['roket'] }); await bekle(); const ayar = p.izler.find(z => z.id === p.klipler[0]!.iz)!.ekler; p = { ...p, izler: p.izler.map(z => z.ad === 'Mert' ? { ...z, ekler: ayar! } : z) }; bildir();
    await kaydet(1); const say = p.klipler.length; await D.hepsineUygula(); expect(D.useArayuz.getState().guzelIsi).not.toBeNull(); await D.geriAl(); expect(p.klipler).toHaveLength(say - 1); await D.islemUygula(I.klipTasiYeniIze(p, [mert], 0)); await D.geriAl(); expect(durdu).toEqual([]);
  } finally { delete kopru['guzellestir']; delete kopru['guzelVazgec']; D.useArayuz.setState({ guzelIsi: null }); }
});
it('iki altyazı art arda gelince ilkinin uyarısı kalır; yalnız geri alınan altyazınınki gider, yineleyince döner', async () => {
  const uy = (ileti: string, duzey: 'bilgi' | 'uyari' = 'uyari') => D.olayIsle({ t: 'uyari', duzey, ileti, konu: 'altyazi' }), l = () => sor().filter(u => u.konu === 'altyazi').map(u => u.ileti);
  await D.islemUygula(srt([[2, 3.5, 'bir'], [10, 11, 'iki'], [10.7, 12, 'üç']])); uy('birinci'); await D.islemUygula(srt([[3, 4.5, 'bir'], [10, 11, 'iki'], [10.7, 12, 'üç']])); uy('ikinci', 'bilgi'); expect(l()).toEqual(['birinci', 'ikinci']);
  await D.geriAl(); expect(l()).toEqual(['birinci']); await D.geriAl(); expect(l()).toEqual([]); await D.yinele(); expect(l()).toEqual(['birinci']);
});
it('başa sığmadığı için taşınamayan kayıtta da uyarı görünür, düğme nedenini söyler', async () => {
  boy = 3; p = bosProje('x', SN); p = I.uygula(p, srt([[10, 12, 'bir']]), 'ileri'); bildir(); await kaydet(0); const k = p.klipler[0]!; await D.islemUygula(I.klipBol(p, [k.id], k.bas + 0.2 * SN)); await D.islemUygula(I.klipTasi(p, [p.klipler[0]!.id], 0));
  p = { ...p, alimlar: p.alimlar.map(a => ({ ...a, ankraj: a.ankraj - SN })), klipler: p.klipler.map(x => ({ ...x, bas: x.bas - SN })) }; bildir(); await D.islemUygula(srt([[0, 2, 'bir']])); expect(I.kayitlariTasi(p)).toBeNull(); expect(I.yerindeKalanlar(p).size).toBe(1);
  D.olayIsle({ t: 'uyari', duzey: 'uyari', ileti: 'kaldı', oneri: 'kayitlariTasi' }); expect(sor().some(u => u.ileti === 'kaldı')).toBe(true); await bas('Kayıtları da taşı'); expect(sor().some(u => /elle taşı/.test(u.ileti))).toBe(true);
});
it('ses eklenirken proje değişirse yeni projenin izleri eklendi sanılmaz', async () => {
  const m = sesMedyasi(SN); kopru['dosyaEkle'] = async () => { p = I.uygula(bosProje('başka', SN), I.sesEkle(bosProje('başka', SN), m, I.belgeKur(m), 'yabancı', 'diger', 0)!, 'ileri'); bildir(); return { tamam: false, kod: 'vazgecildi', ileti: '' }; };
  try { await D.dosyaEkle('ses'); expect(sor().filter(u => /eklendi/.test(u.ileti))).toEqual([]); } finally { delete kopru['dosyaEkle']; }
});
it('“Hepsine uygula” tek sesi işleyecekse işin adı o sesindir', async () => {
  await kaydet(0); await kaydet(1, null); const m = sesMedyasi(SN); await D.islemUygula(I.sesEkle(p, m, I.belgeKur(m), 'Mert', 'diger', 0)); const adlar: string[] = [];
  kopru['guzellestir'] = async () => { adlar.push(D.useArayuz.getState().guzelIsi!.ad); return { tamam: true, deger: 'i' }; };
  try {
    const [ayse, mert] = [p.klipler[0]!.iz, p.klipler.at(-1)!.iz]; D.useArayuz.setState({ guzelIz: ayse }); D.guzelAyarla({ dertler: ['roket'] }); await bekle();
    await D.hepsineUygula(); D.useArayuz.setState({ guzelIsi: null }); p = { ...p, klipler: p.klipler.filter(k => k.iz === mert) }; bildir(); await D.hepsineUygula(); expect(adlar).toEqual(['Bütün sesler', 'Mert']);
  } finally { delete kopru['guzellestir']; D.useArayuz.setState({ guzelIsi: null }); }
});
it('bırakılan ses eklenince adı söylenir ve Düzelt’te çizelge ona iner', async () => {
  let ad = 'Müzik'; kopru['birakilan'] = async () => { const m = sesMedyasi(SN); return isle(I.sesEkle(p, m, I.belgeKur(m), ad, 'diger', 0, true)!); };
  const dosya = (n: string) => ({ name: `${n}.wav` }) as File;
  try {
    D.useArayuz.setState({ ekran: 'duzelt', dikey: 0 }); await D.dosyalariBirak([dosya(ad)]); expect(sor().map(u => u.ileti)).toContain('“Müzik” eklendi.'); expect(D.useArayuz.getState().dikey).toBeGreaterThan(1e6);
    ad = 'Koro'; D.useArayuz.setState({ ekran: 'kayit', dikey: 0 }); await D.dosyalariBirak([dosya('a'), dosya('b')]); expect(sor().map(u => u.ileti)).toContain('2 ses eklendi.'); expect(D.useArayuz.getState().dikey).toBe(0);
  } finally { delete kopru['birakilan']; }
});
it('kayıt, Kullan, soru düğmeleri, geri al, yinele, dönüş noktası, imleçten kayıt ve R hedefi hangi sırayla olursa olsun aynı tekrar iki kez çalmaz', async () => {
  const say = { soru: 0, kullan: 0, nokta: 0 };
  for (let tur = 0; tur < Number(process.env['TUR'] ?? 60); tur++) {
    const r = rast(tur + 1), iz: string[] = []; p = bosProje('x', SN); geri = []; ileri = []; noktalar = []; p = I.uygula(p, srt([[1, 2.5, 'bir'], [2.2, 4, 'iki'], [6, 7, 'üç']]), 'ileri'); bildir(); D.useArayuz.setState({ uyarilar: [] });
    for (let n = 0; n < 45; n++) {
      boy = 0.4 + r() * 2; const no = tam(r, 0, 15), k = p.klipler.length ? sec(r, p.klipler) : undefined, hedef = r() < 0.6 ? null : sec(r, p.izler).id; let ne = '';
      const yap = async (ad: string, i: Islem | null): Promise<void> => { ne = ad; if (i) await D.islemUygula(i); await bekle(); };
      if (no < 4) { const x = p.replikler.length ? tam(r, 0, Math.min(2, p.replikler.length - 1)) : null; ne = `kaydet ${x}`; await kaydet(x, hedef); }
      else if (no === 4) { ne = 'imleçten'; await kaydet(null, hedef, tam(r, 0, 8 * SN)); }
      else if (no < 8) { const u = soru(); if (u) { const e = sec(r, u.eylemler); ne = e.ad; say.soru++; const once = p; await bas(e.ad); expect(p, `${tur}/${n} ${iz.join(' > ')} > ${ne}`).not.toBe(once); } }
      else if (no < 10) { const x = sec(r, p.replikler), l = x ? alimlari(p, x).filter(a => a.id !== kullanilan(p, x)) : []; if (x && l.length) { const a = sec(r, l); ne = `Kullan ${p.alimlar.indexOf(a) + 1}`; say.kullan++; await kullan(a); expect(kullanilan(p, p.replikler.find(y => y.id === x.id)!)).toBe(a.id); } }
      else if (no === 10) { ne = 'geri al'; await D.geriAl(); }
      else if (no === 11) { ne = 'yinele'; await D.yinele(); }
      else if (no === 12) { if (noktalar.length && r() < 0.6) { ne = 'noktaya dön'; say.nokta++; await D.noktayaDon(String(tam(r, 0, noktalar.length - 1)), 'n'); } else noktalar.push(p); }
      else if (no === 13) await yap('ayır', p.alimlar.length ? I.alimiAyir(p, sec(r, p.alimlar).id) : null);
      else if (no === 14) await yap('böl ya da taşı', !k ? null : r() < 0.5 ? I.klipBol(p, [k.id], k.bas + (k.uzunluk >> 1)) : I.klipTasiYeniIze(p, [k.id], 0));
      else { const l = I.sahipsizAlimlar(p); await yap('sil ya da bağla', l.length && r() < 0.6 ? I.alimBagla(p, sec(r, l).id, sec(r, p.replikler).id) : r() < 0.4 && p.replikler.length > 2 ? I.replikSil(p, [sec(r, p.replikler).id]) : k && r() < 0.5 ? I.klipSil(p, [k.id]) : null); }
      iz.push(ne); denetle(`${tur}/${n} ${iz.join(' > ')}`);
    }
  }
  expect(say.soru).toBeGreaterThan(100); expect(say.kullan).toBeGreaterThan(100); expect(say.nokta).toBeGreaterThan(20);
}, 600000);
