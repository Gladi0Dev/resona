import { powerSaveBlocker } from 'electron';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Alim, Db, Kimlik, Klip, Medya, Proje, SesBelgesi } from '../ortak/proje.ts';
import { TAVAN_USTU } from '../ortak/proje.ts';
import type { AygitOlay, Islem, KopruOlay, MiksGoruntusu } from '../ortak/sozlesme.ts';
import { alimKur, alimYerlestir, belgeKur, islemKur, kayitIzi, kayitUyarilari, ozgunSes, replikAdi, replikKlipleri } from '../cekirdek/islemler.ts';
import { dosyaOzeti, kurtarmaMedyasi, muhurle, WavDosya } from '../cekirdek/wavDosya.ts';
import { wavBasligiYaz } from '../cekirdek/wav.ts';
import { KullaniciHatasi } from './ipc.ts';
import { bilinenKayitlar, derlemeyiSil, fazlasiVar, gunluguAc, kayitDosyalari, kayitTopla, yedekSil, type KayitDosyasi } from './kurtarma.ts';
import { bosNiyetSil, kayitDizini, niyetOku, niyetYaz, type Niyet } from './niyet.ts';
import type { Oturum } from './oturum.ts';
import type { Ses } from './ses.ts';

type Bitti = Extract<AygitOlay, { t: 'kayitBitti' }>;
const ON_TUTAMAC_SN = 0.5;
const SON_PAY_MS = 200;
const EN_AZ_ON_SN = 0.7;
const SERBEST_ON_SN = 0.3;
const OTURMA_SN = 0.06;
const EN_AZ_SN = 0.1;
const EN_COK_GEC_SN = 0.05;
const bekle = (ms: number): Promise<void> => new Promise(c => setTimeout(c, ms));
const sureYaz = (sn: number): string => `${String(Math.floor(sn / 60)).padStart(2, '0')}:${String(Math.floor(sn % 60)).padStart(2, '0')}`;

export interface KayitPlani { replik: Kimlik | null; iz: Kimlik | null; ref: number; bipler: number[]; calBas: number }
export function kayitPlani(p: Proje, replik: Kimlik | null, konum: number, geriSayimSn: number, iz: Kimlik | null, bip: boolean): KayitPlani {
  const oran = p.oran, r = replik === null ? undefined : p.replikler.find(x => x.id === replik);
  if (replik !== null && !r) throw new KullaniciHatasi('replikYok', 'Bu replik artık projede yok.');
  if (iz !== null && !p.izler.some(z => z.id === iz)) throw new KullaniciHatasi('izYok', 'Kayıt için seçilen iz artık projede yok.');
  const ref = r ? r.giris : konum, bipler = bip ? [3, 2, 1].filter(k => k <= geriSayimSn).map(k => ref - k * oran) : [], on = bipler.length ? bipler.length + 0.2 : r ? EN_AZ_ON_SN : SERBEST_ON_SN;
  return { replik, iz, ref, bipler, calBas: Math.round(Math.min(konum - geriSayimSn * oran, ref - on * oran)) };
}

interface Suren {
  id: Kimlik; replik: Kimlik | null; iz: Kimlik | null; ref: number; calBas: number; geriSayim: number; kalan: number; duyulan: number | null; yerBelli: boolean; kare: number; gecKare: number; bekleyenTepe: number[];
  gecti: boolean; dur: boolean; vazgec: boolean; iptal: string | null; niyetVar: boolean; kopya: boolean;
  sonuc: Promise<Bitti | null>; sonucKoy: (b: Bitti | null) => void; uyanik: number; bipler: number[]; basladi: Promise<boolean>; basladiKoy: (b: boolean) => void;
}

export function bipDosyasi(klasor: string, oran: number): { yol: string; kare: number } {
  const kare = Math.round(oran * 0.08), kenar = Math.round(oran * 0.005), v = new Float32Array(kare), yol = path.join(klasor, `bip-${oran}.wav`);
  for (let n = 0; n < kare; n++) {
    const z = Math.min(1, (n + 0.5) / kenar, (kare - n - 0.5) / kenar);
    v[n] = 0.1 * Math.sin(2 * Math.PI * 1000 * n / oran) * (0.5 - 0.5 * Math.cos(Math.PI * z));
  }
  fs.mkdirSync(klasor, { recursive: true });
  fs.writeFileSync(yol, Buffer.concat([wavBasligiYaz({ oran, kanal: 1, kare, depo: 'f32' }), new Uint8Array(v.buffer)]));
  return { yol, kare };
}

export class Kayit {
  private ses: Ses; private yay: (o: KopruOlay) => void; private bipKlasoru: string; private yedek: string;
  private s: Suren | null = null; private o: Oturum | null = null;
  constructor(ses: Ses, yay: (o: KopruOlay) => void, bipKlasoru: string, yedek: string) { this.ses = ses; this.yay = yay; this.bipKlasoru = bipKlasoru; this.yedek = yedek; }
  get suruyor(): boolean { return this.s !== null; }
  prova: KayitPlani | null = null;

  goruntu(p: Proje, kur: (p: Proje) => MiksGoruntusu): MiksGoruntusu {
    const s = this.s ?? this.prova;
    if (!s) return kur(p);
    const cikar = new Set(s.replik ? replikKlipleri(p, s.replik).map(k => k.id) : []);
    const ozgun = new Set(ozgunSes(p)?.klipler.map(k => k.id));
    if (s.iz !== null && p.izler.find(z => z.id === s.iz)?.rol !== 'kilavuz') for (const k of p.klipler) if (k.iz === s.iz && !ozgun.has(k.id) && k.bas + k.uzunluk > s.ref) cikar.add(k.id);
    const g = kur(cikar.size ? { ...p, klipler: p.klipler.filter(k => !cikar.has(k.id)) } : p);
    if (!s.bipler.length) return g;
    const bip = bipDosyasi(this.bipKlasoru, p.oran), id = 'bip', iz = g.izler.length;
    const kazanc = g.anaKazanc > 0 ? 1 / g.anaKazanc : 0;
    return {
      ...g, anaKazanc: g.anaKazanc || 1, izler: [...g.izler.map(i => g.anaKazanc ? i : { ...i, sustur: true }), { id, kazanc: kazanc || 1, pan: 0, mono: 1, sustur: false, solo: g.izler.some(i => i.solo), zincir: [], anaDisi: true }],
      kaynaklar: [...g.kaynaklar, { id, yol: bip.yol, oran: p.oran, kanal: 1, kare: bip.kare }],
      klipler: [...g.klipler, ...s.bipler.map(bas => ({ kaynak: id, iz, bas, uzunluk: bip.kare, kaynakBas: 0, kazanc: 1, girisFade: 0, cikisFade: 0, kat: 0 }))],
    };
  }

  async basla(o: Oturum, replik: Kimlik | null, konum: number, geriSayimSn: number, iz: Kimlik | null = null, bip = true): Promise<void> {
    if (this.s) throw new KullaniciHatasi('kayitta', 'Zaten kayıt yapılıyor.');
    o.yazilabilir();
    const sd = this.ses.durum;
    if (sd.girisAciliyor) throw new KullaniciHatasi('aciliyor', 'Mikrofon açılıyor, birazdan yeniden bas.');
    if (!sd.hazir) throw new KullaniciHatasi('mikrofonYok', sd.hata ?? 'Mikrofon hazır değil.');
    if (sd.cikisAciliyor) throw new KullaniciHatasi('aciliyor', 'Kulaklık açılıyor, birazdan yeniden bas.');
    const p = o.proje, oran = p.oran, id = randomUUID(), { ref, bipler, calBas } = kayitPlani(p, replik, konum, geriSayimSn, iz, bip);
    let sonucKoy!: Suren['sonucKoy'], basladiKoy!: Suren['basladiKoy'];
    const sonuc = new Promise<Bitti | null>(c => { sonucKoy = c; }), basladi = new Promise<boolean>(c => { basladiKoy = c; });
    const s: Suren = { id, replik, iz, ref, calBas, geriSayim: geriSayimSn, kalan: -1, duyulan: null, yerBelli: false, kare: 0, gecKare: 0, bekleyenTepe: [], gecti: false, dur: false, vazgec: false, iptal: null, niyetVar: false, kopya: false,
      sonuc, sonucKoy, uyanik: powerSaveBlocker.start('prevent-display-sleep'), bipler, basladi, basladiKoy };
    this.s = s; this.o = o;
    let istendi = false;
    this.ses.aygitOlayi = x => this.olay(s, x);
    try {
      this.ses.dur();
      o.klasorDenetle('kayit');
      const yedek = await this.yerDenetle(o, (sd.girisOran ?? oran) * sd.girisKanallar.length), dizin = kayitDizini(o.klasor);
      if (s.dur) return this.birak(s);
      const niyet = { tur: 'niyet', kayit: id, proje: p.id, replik, iz, konum: ref, oran, zaman: new Date().toISOString() };
      niyetYaz(dizin, id, niyet, true); s.niyetVar = true;
      if (yedek) try { niyetYaz(this.yedek, id, niyet, true); s.kopya = true; } catch (e) { console.error('Yedek klasörüne yazılamadı:', (e as NodeJS.ErrnoException).code); this.yay(KOPYASIZ); }
      const h = await this.ses.aygitKomut({ k: 'kayitHazirla' });
      if (s.dur) return this.birak(s);
      if (!h.tamam) throw new KullaniciHatasi(h.kod ?? 'mikrofonYok', h.ileti ?? 'Mikrofon hazır değil.');
      o.miksYolla();
      this.say(s, calBas);
      const nesil = await this.ses.cal(calBas, null, null, 2000);
      const ilk = s.dur ? null : await this.ses.olayBekle(x => (x.t === 'saat' && x.nesil === nesil && x.duyulan >= calBas + OTURMA_SN * oran) || (x.t === 'koptu' && x.yon === 'cikis'), 5000);
      if (s.dur) return this.birak(s);
      if (ilk?.t !== 'saat') throw new KullaniciHatasi('calmadi', 'Kulaklıktan ses verilemedi, kayıt başlamadı.');
      const bas = this.ses.olayBekle(x => x.t === 'kayitBasladi' && x.kayit === id, 5000), dosya = path.join(dizin, id);
      istendi = true;
      const y = await this.ses.aygitKomut({ k: 'kayitBasla', kayit: id, yol: `${dosya}.wav`, gunlukYol: `${dosya}.gunluk.jsonl`, kopyaYol: s.kopya ? path.join(this.yedek, `${id}.kopya.wav`) : null, yedekKlasor: s.kopya ? this.yedek : null });
      if (!y.tamam) throw new KullaniciHatasi(y.kod ?? 'kayit', y.ileti ?? 'Kayıt başlatılamadı.');
      const b = await bas;
      if (b?.t !== 'kayitBasladi') throw new KullaniciHatasi('kayit', 'Mikrofondan ses gelmedi, kayıt başlamadı.');
      const simdi = this.ses.duyulanKonum, makul = b.duyulanKonum !== null && b.duyulanKonum >= calBas - oran / 2 && (simdi === null || b.duyulanKonum <= simdi + oran / 2);
      if (!makul) console.error(`Kaydın başı ölçülemedi: ${b.duyulanKonum}, çalma ${calBas}, şimdi ${simdi}`);
      s.duyulan = makul ? b.duyulanKonum : null; s.yerBelli = true;
      const gec = replik === null || s.duyulan === null ? 0 : (s.duyulan - ref) / oran;
      if (gec > EN_COK_GEC_SN && !s.dur) this.yay({ t: 'uyari', duzey: 'uyari', ileti: `Mikrofon geç başladı, repliğin ilk ${gec.toFixed(1).replace('.', ',')} sn’si kayda girmedi. Yeniden kaydet.`, konu: 'kayit' });
      this.niyetEkle(s, o, { tur: 'basladi', duyulan: s.duyulan ?? calBas, oran: b.oran, kanal: b.kanal });
      basladiKoy(true);
      if (!geriSayimSn && !s.dur) this.gec(s);
    } catch (e) {
      basladiKoy(false); sonucKoy(null);
      if (this.s === s) {
        const sil = (): void => bosNiyetSil([kayitDizini(o.klasor), this.yedek], id);
        if (s.niyetVar && !istendi) sil(); else if (s.niyetVar) void this.ses.aygitKomut({ k: 'kayitDur', kayit: id }).then(() => bekle(3000)).then(sil);
        this.kapat(s);
      }
      throw e;
    }
    void sonuc.then(b => this.bitir(s, o, b));
  }
  private async yerDenetle(o: Oturum, oran: number): Promise<boolean> {
    const sn = (d: fs.StatsFs): number => d.bavail * d.bsize / (oran * 4), kalan = sn(await fs.promises.statfs(o.klasor));
    if (kalan < 300) throw new KullaniciHatasi('yerYok', 'Diskte 5 dakikadan az kayıt yeri var. Önce yer aç.');
    let kopya = false, ayni = false;
    try {
      await fs.promises.mkdir(this.yedek, { recursive: true });
      ayni = (await fs.promises.stat(this.yedek)).dev === (await fs.promises.stat(o.klasor)).dev;
      kopya = sn(await fs.promises.statfs(this.yedek)) >= (ayni ? 3600 : 1800);
    } catch (e) { console.error('Yedek klasörü kullanılamıyor:', (e as NodeJS.ErrnoException).code); }
    const sure = kopya && ayni ? kalan / 2 : kalan;
    if (sure < 1800) this.yay({ t: 'uyari', duzey: 'uyari', ileti: `Diskte yaklaşık ${Math.floor(sure / 60)} dakikalık kayıt yeri kaldı.`, konu: 'kayit' });
    if (!kopya) this.yay(KOPYASIZ);
    return kopya;
  }
  private niyetEkle(s: Suren, o: Oturum, satir: Record<string, unknown>): void {
    if (!s.niyetVar) return;
    niyetYaz(kayitDizini(o.klasor), s.id, satir);
    if (s.kopya) try { niyetYaz(this.yedek, s.id, satir); } catch (e) { console.error('Yedek klasörüne yazılamadı:', (e as NodeJS.ErrnoException).code); }
  }

  async dur(): Promise<void> {
    const s = this.s, o = this.o;
    if (!s || !o) return;
    if (!s.dur) {
      s.dur = true; s.vazgec = !s.gecti;
      if (await s.basladi && this.s === s) {
        if (!s.vazgec) await bekle(SON_PAY_MS);
        const y = await this.ses.aygitKomut({ k: 'kayitDur', kayit: s.id });
        if (!y.tamam) console.error('kayitDur:', y.kod, y.ileti);
        setTimeout(() => s.sonucKoy(null), 60000).unref();
      }
    }
    await s.sonuc.catch(() => {});
    while (this.s === s) await bekle(20);
  }

  private olay(s: Suren, x: AygitOlay | null): void {
    if (this.s !== s) return;
    if (x === null) { s.basladiKoy(false); s.sonucKoy(null); return; }
    if (x.t === 'saat') { this.say(s, this.ses.duyulanKonum ?? x.duyulan); return; }
    if (x.t === 'koptu' && x.yon === 'cikis' && !s.gecti) {
      s.iptal ??= 'Kulaklık bağlantısı koptu, kayıt başlamadı.';
      void this.dur();
    } else if (x.t === 'kayitIlerledi' && x.kayit === s.id) {
      s.kare = x.kare;
      if (!s.gecti) { s.bekleyenTepe.push(...x.tepeler); return; }
      this.kayittaDe(s, Math.max(0, x.kare - s.gecKare), x.tepeler);
    } else if (x.t === 'kayitBitti' && x.kayit === s.id) s.sonucKoy(x);
  }
  private kayittaDe(s: Suren, kare: number, tepeler: number[]): void {
    this.yay({ t: 'kayit', durum: 'kayitta', replik: s.replik, iz: s.iz, kare, tepeler: [...s.bekleyenTepe, ...tepeler], ...(s.yerBelli ? { bas: Math.round(s.duyulan ?? s.calBas) } : {}) });
    s.bekleyenTepe = [];
  }
  private say(s: Suren, duyulan: number): void {
    if (s.gecti || s.dur || !s.geriSayim) return;
    const oran = this.o!.proje.oran, kalan = Math.min(s.geriSayim, Math.max(0, Math.ceil((s.ref - duyulan) / oran)));
    if (kalan === 0) { if (s.duyulan !== null || s.kare) this.gec(s); return; }
    if (kalan !== s.kalan) { s.kalan = kalan; this.yay({ t: 'kayit', durum: 'geriSayim', replik: s.replik, iz: s.iz, kare: 0, kalanSn: kalan }); }
  }
  private gec(s: Suren): void {
    if (s.gecti) return;
    s.gecti = true;
    s.gecKare = Math.max(s.kare, s.duyulan === null ? 0 : Math.round((s.ref - s.duyulan) * (this.ses.durum.girisOran ?? this.o!.proje.oran) / this.o!.proje.oran));
    this.kayittaDe(s, 0, []);
  }

  private get kopma(): string { return this.ses.durum.girisKip === 'asio' ? 'ASIO sürücüsünün sesi kesildi' : 'Mikrofon bağlantısı koptu'; }
  private kapat(s: Suren): void {
    if (this.s !== s) return;
    this.s = null; this.ses.aygitOlayi = null;
    if (powerSaveBlocker.isStarted(s.uyanik)) powerSaveBlocker.stop(s.uyanik);
    this.ses.dur();
    this.o?.miksYolla(); this.o = null;
  }
  private birak(s: Suren): void {
    if (this.s !== s) return;
    if (s.niyetVar) bosNiyetSil([kayitDizini(this.o!.klasor), this.yedek], s.id);
    s.basladiKoy(false); s.sonucKoy(null);
    this.kapat(s);
    this.yay({ t: 'kayit', durum: s.iptal ? 'hata' : 'bitti', replik: s.replik, iz: s.iz, kare: 0, ...(s.iptal ? { ileti: s.iptal } : {}) });
  }

  private async bitir(s: Suren, o: Oturum, b: Bitti | null): Promise<void> {
    if (this.s !== s) return;
    const bitti = (durum: 'bitti' | 'hata', kare: number, ileti?: string): void => { this.kapat(s); this.yay({ t: 'kayit', durum, replik: s.replik, iz: s.iz, kare, ...(ileti ? { ileti } : {}) }); };
    this.ses.dur();
    try {
      const p = o.proje, toplam = b ? Math.max((b.basKare ?? 0) + b.kare, ...(b.ekParcalar ?? []).map(x => x.basKare + x.kare)) : 0, uc = b && (s.duyulan ?? s.calBas) + toplam * p.oran / b.oran;
      if (s.vazgec || (uc !== null && toplam > 0 && uc < s.ref + EN_AZ_SN * p.oran)) {
        this.niyetEkle(s, o, { tur: 'vazgecildi' });
        if (b && s.kopya && !b.yedegeGecti && await dosyaOzeti(b.yol).then(x => x.sha256 === b.sha256, () => false)) { muhurle(b.yol); yedekSil(this.yedek, s.id); }
        const yer = s.replik === null ? 'başlamadan' : 'repliğe gelmeden';
        if (s.iptal) return bitti('hata', 0, s.iptal);
        if (b && b.neden !== 'istek') return bitti('hata', 0, `${b.neden === 'koptu' ? this.kopma : 'Diske yazılamadı'}, kayıt ${yer} kesildi. Projeye eklenmedi.`);
        return s.vazgec ? bitti('bitti', 0) : bitti('bitti', 0, `Kayıt ${yer} durduruldu, projeye eklenmedi.`);
      }
      if (!b) {
        const n = await kurtar(o, this.yedek, new Set([s.id]));
        return bitti('hata', 0, n ? 'Ses aygıtı kayıt sırasında durdu. O ana kadarki ses kurtarıldı, tekrarların arasında.' : 'Ses aygıtı kayıt sırasında durdu. Kayıt dosyası projenin klasöründe duruyor.');
      }
      if (toplam < 1) return bitti('hata', 0, 'Mikrofondan ses gelmedi. Bağlantıyı denetle.');
      const iletiler: string[] = [], zaman = new Date().toISOString();
      let saglam = false, medya: Medya;
      let yol = b.yol, oz: { sha256: string; boy: number } | null = null, bilgi: { kare: number; oran: number; kanal: number } | null = null;
      try { yol = await icerideki(o, b.yol, s.id); oz = await dosyaOzeti(yol); const w = await WavDosya.ac(yol); bilgi = w.bilgi; w.kapat(); } catch (e) { console.error('Kayıt dosyası açılamadı:', e); }
      const dosyalar = (): KayitDosyasi[] => kayitDosyalari(o.klasor, this.yedek).get(s.id) ?? [], parcali = !!b.basKare || !!b.ekParcalar?.length || fazlasiVar(dosyalar(), b.kare);
      if (!parcali && oz && bilgi && bilgi.oran === b.oran && bilgi.kanal === b.kanal && bilgi.kare === b.kare && oz.sha256 === b.sha256) {
        muhurle(yol); saglam = true;
        medya = { id: s.id, ad: adi(p, s.replik), konum: { tur: 'proje', yol: `medya/kayit/${path.basename(yol)}` }, boy: oz.boy, sha256: oz.sha256, tur: 'kayit',
          ses: { oran: b.oran, kanal: b.kanal, ornekSayisi: b.kare, depo: 'f32' }, kayit: { zaman, olculenOran: null, bosluklar: b.bosluklar, yarim: b.neden !== 'istek' } };
      } else {
        console.error(parcali ? 'Kayıt parçalı, ana süreç birleştiriyor.' : `Kayıt dosyası bildirilenle uyuşmuyor: ${bilgi?.kare ?? '?'} / ${b.kare} kare`);
        const yeni = randomUUID(), t = await kayitTopla(dosyalar(), path.join(kayitDizini(o.klasor), `${yeni}.wav`));
        if (!t) throw new Error('kaydın parçaları okunamadı');
        medya = kurtarmaMedyasi(yeni, s.id, t.s, adi(p, s.replik), zaman);
        const eksik = toplam - t.s.kare, muhursuz = !b.sha256;
        if (eksik > b.oran / 100) iletiler.push(`${muhursuz ? 'Kayıt yazıcısı kapandı' : 'Kayıt dosyası bozuk yazılmış'}. Parçaları birleştirildi ama son ${(eksik / b.oran).toFixed(1).replace('.', ',')} sn okunamadı. Dinleyip denetle.`);
        else if (!muhursuz) iletiler.push(parcali ? 'Kayıt dosyası parçalı yazılmış; parçaları birleştirildi, ses eksilmedi.' : 'Kayıt dosyası bozuk yazılmış; sağlam kopyasından alındı.');
      }
      const kare = medya.ses!.ornekSayisi, sure = sureYaz(Math.max(0, kare - s.gecKare) / b.oran), tepe = await tepeUret(o, medya);
      const bosluklar = medya.kayit!.bosluklar, kayip = bosluklar.reduce((n, x) => n + x.boy, 0);
      if (kayip) iletiler.push(`Bu kayıtta ${bosluklar.length} yerde toplam ${Math.round(kayip * 1000 / b.oran)} ms ses eksik. Yeniden kaydetmek iyi olur.`);
      if (b.neden === 'koptu') iletiler.unshift(`${this.ses.durum.girisKip === 'asio' ? this.kopma : 'Kayıt yarıda kesildi'}. O ana kadarki ses kaydedildi (${sure}).`);
      if (b.neden === 'disk') iletiler.unshift(`${b.sha256 ? 'Diske yazılamadı' : 'Kayıt yazıcısı çalıştırılamadı'}, kayıt durdu. O ana kadarki ses güvende (${sure}).`);
      if (tepe === 0) iletiler.push(`${this.ses.girisAdi === null ? 'Mikrofondan' : `“${this.ses.girisAdi}” mikrofonundan`} hiç ses gelmedi, bu kayıt boş. Mikrofonu sessizden çıkar ya da başkasını seç.`);
      else if (tepe >= 0.999 && tepe <= TAVAN_USTU) iletiler.push('Ses tepede kırpılmış olabilir. Mikrofon kazancını düşürüp yeniden kaydet.');
      if (s.duyulan === null) iletiler.push('Kaydın çizelgedeki yeri kesin ölçülemedi. Dinleyip denetle.');
      const belge = belgeKur(medya), i = yerlestir(p, medya, belge, s.replik, s.iz, s.ref, s.duyulan ?? s.calBas, tepe, {});
      if (!i) throw new Error('kayıt projeye eklenemedi');
      const yan = kayitUyarilari(p, i);
      await o.islemUygula(i);
      if (saglam && s.kopya && !b.yedegeGecti && o.depo.diskte) yedekSil(this.yedek, s.id);
      for (const ileti of yan) this.yay({ t: 'uyari', duzey: 'uyari', ileti, konu: 'kayit' });
      bitti(iletiler.length && b.neden !== 'istek' ? 'hata' : 'bitti', kare, iletiler.join(' ') || undefined);
      if (b.neden === 'koptu' && this.ses.durum.girisKip !== 'asio' && this.ses.durum.girisKoptu) this.yay({ t: 'uyari', duzey: 'hata', ileti: this.ses.girisHizmetHatasi ?? `${this.kopma}. Takınca kendiliğinden bağlanır.`, konu: 'giris' });
    } catch (e) {
      console.error('Kayıt bitirilemedi:', e);
      bitti('hata', 0, `Kayıt projeye eklenemedi. Ses dosyası ${s.kopya ? 've yedek kopyası' : 'projenin klasöründe'} duruyor; projeyi kapatıp açınca yeniden denenir.`);
    }
  }
}

const KOPYASIZ: KopruOlay = { t: 'uyari', duzey: 'uyari', ileti: 'İkinci kopya için yer yok. Kayıt yalnız projenin klasörüne yazılıyor.', konu: 'kayit' };
async function tepeUret(o: Oturum, m: Medya): Promise<number> {
  const w = await WavDosya.ac(path.join(o.klasor, ...(m.konum as { yol: string }).yol.split('/')));
  try { const t = await w.tepeUret(); let tepe = 0; for (const x of t.ince) tepe = Math.max(tepe, Math.abs(x)); o.tepeKoy(m.id, t); return tepe; } finally { w.kapat(); }
}
const adi = (p: Proje, replik: Kimlik | null): string => { const r = p.replikler.find(x => x.id === replik); return r ? replikAdi(p, r) : 'Kayıt'; };
const dbYaz = (x: number): Db => x > 0 ? Math.max(-144, Math.round(200 * Math.log10(x)) / 10) : '-inf';

async function icerideki(o: Oturum, yol: string, id: Kimlik): Promise<string> {
  const k = path.join(o.klasor, 'medya', 'kayit');
  if (path.relative(k, yol) === path.basename(yol)) return yol;
  const h = path.join(k, `${id}.tasinan.wav`);
  await fs.promises.copyFile(yol, h, fs.constants.COPYFILE_EXCL);
  await fs.promises.chmod(h, 0o666);
  const f = await fs.promises.open(h, 'r+');
  try { await f.sync(); } finally { await f.close(); }
  return h;
}

function yerlestir(p: Proje, medya: Medya, belge: SesBelgesi, replik: Kimlik | null, hedefIz: Kimlik | null, ref: number, duyulan: number, tepe: number, ek: Partial<Alim>): Islem | null {
  const s = medya.ses!, r = p.replikler.find(x => x.id === replik), oran = s.oran / p.oran, iz = kayitIzi(p, r?.id ?? null, hedefIz);
  let bas = Math.max(duyulan, r ? r.giris - Math.round(ON_TUTAMAC_SN * p.oran) : ref);
  if (r && !iz.yeni) {
    const kendi = new Set(replikKlipleri(p, r.id).map(k => k.id));
    for (const k of p.klipler) if (k.iz === iz.iz.id && !kendi.has(k.id) && k.bas < r.giris) bas = Math.max(bas, Math.min(k.bas + k.uzunluk, r.giris));
  }
  const dosyaBas = Math.min(s.ornekSayisi - 1, Math.max(0, Math.round((bas - duyulan) * oran)));
  const alim = alimKur(medya, belge, { dosyaBas, dosyaBoy: s.ornekSayisi - dosyaBas, tepe: dbYaz(tepe), kirpma: tepe >= 0.999 && tepe <= TAVAN_USTU, ...ek });
  return alimYerlestir(p, { medya, belge, alim, replik: r?.id ?? null, iz: hedefIz !== null && !iz.yeni ? iz.iz.id : null, konum: duyulan + Math.round(dosyaBas / oran) });
}

function sahipsizler(klasor: string, yedek: string | null, p: Proje): { id: Kimlik; l: KayitDosyasi[]; niyet: Niyet | null }[] {
  const bilinen = bilinenKayitlar(p), dizin = kayitDizini(klasor);
  return [...kayitDosyalari(klasor, yedek)].flatMap(([id, l]) => {
    if (bilinen.has(id)) return [];
    let niyet = niyetOku(dizin, id);
    if (yedek !== null && !niyet) { const n = niyetOku(yedek, id); if (n?.proje === p.id) niyet = n; }
    if (!niyet) l = l.filter(d => !d.yedekte);
    return !l.length || niyet?.vazgecildi ? [] : [{ id, l, niyet }];
  });
}
interface Yer { ref: number; ilk: number; vardi: boolean }
function niyetYeri(p: Proje, niyet: Niyet | null, kare: number, kayitOrani: number): Yer {
  const oranla = p.oran / (niyet?.oran ?? p.oran), ref = Math.round((niyet?.konum ?? 0) * oranla), ilk = Math.round((niyet?.duyulan ?? niyet?.konum ?? 0) * oranla);
  return { ref, ilk, vardi: ilk >= ref || ilk + kare * p.oran / kayitOrani >= ref + EN_AZ_SN * p.oran };
}
export async function kurtar(o: Oturum, yedek: string | null, yalniz?: Set<Kimlik>): Promise<number> {
  let n = 0, sessiz = 0, ulasmayan = 0;
  const bul = (): ReturnType<typeof sahipsizler> => sahipsizler(o.klasor, yedek, o.proje).filter(k => !yalniz || yalniz.has(k.id));
  for (let deneme = 0; deneme <= 40; deneme++) {
    const canli = bul().some(k => k.l.some(d => { try { return Date.now() - Math.max(fs.statSync(d.gunluk).mtimeMs, fs.statSync(d.wav).mtimeMs) < 3000 && !gunluguAc(d)?.g.bitti; } catch { return false; } }));
    if (!canli) break;
    await bekle(250);
  }
  for (const { id, l, niyet } of bul()) {
    let derleme: string | null = null;
    try {
      const yeni = randomUUID(), zaman = niyet?.zaman || new Date(fs.statSync(l[0]!.wav).mtimeMs).toISOString();
      const t = await kayitTopla(l, path.join(kayitDizini(o.klasor), `${yeni}.wav`));
      if (!t) { sessiz++; continue; }
      if (t.yeni) derleme = t.s.yol;
      const p = o.proje, { ref, ilk, vardi } = niyetYeri(p, niyet, t.s.kare, t.s.oran);
      if (!vardi) {
        ulasmayan++;
        if (t.yeni) derlemeyiSil(t.s.yol);
        niyetYaz(kayitDizini(o.klasor), id, { tur: 'vazgecildi' });
        if (t.tam) yedekSil(yedek, id);
        continue;
      }
      const medya = kurtarmaMedyasi(yeni, id, t.s, `${adi(p, niyet?.replik ?? null)} (kurtarılan)`, zaman), belge = belgeKur(medya), tepe = await tepeUret(o, medya);
      const r = p.replikler.find(x => x.id === niyet?.replik), iz = p.izler.find(z => z.id === niyet?.iz)?.id ?? null, etiket = 'Kurtarılan kayıt';
      let i: Islem | null;
      if (r && replikKlipleri(p, r.id).length) {
        const tam = yerlestir({ ...p, klipler: [] }, medya, belge, r.id, iz, ref, ilk, tepe, { etiket });
        i = tam ? islemKur(p, 'Kurtarılan kayıt', [], tam.kalici) : null;
      } else i = yerlestir(p, medya, belge, r?.id ?? null, iz, ref, ilk, tepe, { etiket });
      if (!i) throw new Error('kayıt kurulamadı');
      await o.islemUygula(i); n++; derleme = null;
      if (t.tam && o.depo.diskte) yedekSil(yedek, id);
    } catch (e) { console.error('Kurtarılamadı:', id, e); if (derleme !== null) derlemeyiSil(derleme); sessiz++; }
  }
  if (!yalniz && yedek !== null) await yedekSupur(o, yedek);
  if (ulasmayan && !yalniz) o.uyar('bilgi', ulasmayan === 1 ? 'Yarım kalan bir kayıt, yerine gelmeden kesilmiş. Projeye eklenmedi.' : `Yarım kalan ${ulasmayan} kayıt, yerine gelmeden kesilmiş. Projeye eklenmedi.`);
  if (sessiz) o.uyar('uyari', sessiz === 1 ? 'Yarım kalmış bir kayıtta sağlam ses bulunamadı. Dosyası projenin klasöründe duruyor.' : `Yarım kalmış ${sessiz} kayıtta sağlam ses bulunamadı. Dosyaları projenin klasöründe duruyor.`);
  return n;
}
async function yedekSupur(o: Oturum, yedek: string): Promise<void> {
  const bilinen = bilinenKayitlar(o.proje), dizin = kayitDizini(o.klasor);
  let bozuk = 0;
  for (const [id, l] of kayitDosyalari(o.klasor, yedek)) {
    const m = bilinen.get(id), yol = m && o.depo.yolCoz(m);
    if (!l.some(d => d.yedekte) || !m || !yol || m.uretim || m.kayit?.yarim || m.sha256 === null || !niyetOku(dizin, id)) continue;
    try {
      if ((await dosyaOzeti(yol)).sha256 === m.sha256) yedekSil(yedek, id);
      else for (const d of l) if (d.yedekte && (await dosyaOzeti(d.wav)).sha256 === m.sha256) { bozuk++; break; }
    } catch (e) { console.error('Yedek denetlenemedi:', id, e); }
  }
  if (bozuk) o.uyar('uyari', `${bozuk === 1 ? 'Bir kaydın dosyası' : `${bozuk} kaydın dosyası`} bozulmuş, sesi hatalı çıkabilir. Sağlam ikinci kopyası bilgisayarında saklanıyor, silinmedi.`);
}
export const bekleyenKayit = (klasor: string, yedek: string | null, p: Proje): number => sahipsizler(klasor, yedek, p).filter(({ l, niyet }) => {
  const enUzun = l.map(gunluguAc).filter(d => d !== null).sort((a, b) => b.son - a.son)[0];
  return !!enUzun?.son && niyetYeri(p, niyet, enUzun.son, enUzun.g.basla!.oran).vardi;
}).length;
