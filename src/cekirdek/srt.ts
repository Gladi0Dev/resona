export interface SrtSatiri { no: number; basMs: number; sonMs: number; metin: string; konusan: string | null }

const EN_COK_BAYT = 10 * 1024 * 1024, EN_COK_SATIR = 50_000, EN_COK_BOY = 4096, EN_COK_MS = 24 * 3600 * 1000, EN_COK_UYARI = 200;

const T1254 = '€\ufffd‚ƒ„…†‡ˆ‰Š‹Œ\ufffd\ufffd\ufffd\ufffd‘’“”•–—˜™š›œ\ufffd\ufffdŸ' +
  Array.from({ length: 96 }, (_, i) => String.fromCharCode(0xa0 + i)).join('').replace('Ð', 'Ğ').replace('Ý', 'İ').replace('Þ', 'Ş').replace('ð', 'ğ').replace('ý', 'ı').replace('þ', 'ş');
const TURKCE = new Set('çğıöşüÇĞİÖŞÜâîûÂÎÛ’‘“”…–—♪€éÉ' + '\u00a0');
function coz1254(b: Uint8Array): string {
  const p: string[] = [];
  for (let i = 0; i < b.length; i += 8192) p.push(String.fromCharCode(...b.subarray(i, i + 8192)).replace(/[\x80-\xff]/g, c => T1254[c.charCodeAt(0) - 128]!));
  return p.join('');
}
const say = (s: string, k: RegExp): number => s.match(k)?.length ?? 0;
const okunamayan = (n: number): string => `Dosyada ${n} harf bozuk, okunamadı; yerinde “\ufffd” var.`;
function metneCevir(b: Uint8Array, uyar: (s: string) => void): string {
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) { const t = new TextDecoder('utf-8').decode(b), n = say(t, /\ufffd/g); if (n) uyar(okunamayan(n)); return t; }
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  const n = Math.min(b.length, 4096) & ~1;
  let cift = 0, tek = 0;
  for (let i = 0; i < n; i += 2) { if (!b[i]) cift++; if (!b[i + 1]) tek++; }
  if (n >= 4 && Math.max(cift, tek) > n / 2 * 0.3) return new TextDecoder(tek > cift ? 'utf-16le' : 'utf-16be').decode(b);
  let u: string;
  try { u = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch {
    const e = coz1254(b), h = new TextDecoder('utf-8').decode(b), bozuk = say(h, /\ufffd/g);
    if ([...e].some(c => c > '\x7f' && !TURKCE.has(c)) && say(h, /[^\x00-\x7f\ufffd]/gu) > bozuk * 2) { uyar(okunamayan(bozuk)); return h; }
    uyar('Dosya eski Türkçe kodlamada (windows-1254); harfleri kontrol edin.');
    return e;
  }
  if (/[^\x00-\u024f\u2000-\u2bff\ufeff\u1e00-\u1eff]/.test(u)) {
    const e = coz1254(b);
    if (![...e].some(c => c > '\x7f' && !TURKCE.has(c))) { uyar('Dosya eski Türkçe kodlamada (windows-1254) sayıldı; harfleri kontrol edin.'); return e; }
  }
  return u;
}

const ZAMAN = /^\s*(?:(\d{1,3})\s*:\s*)?(\d{1,2})\s*:\s*(\d{1,2})(?:\s*[,.:]\s*(\d{1,3}))?\s*(?:-{1,3}>|(?:[-–—−=]\s?){0,3}[>→⇒⟶➔➜])\s*(?:(\d{1,3})\s*:\s*)?(\d{1,2})\s*:\s*(\d{1,2})(?:\s*[,.:]\s*(\d{1,3}))?(?=\s|$)/;
const TAM_SAAT = String.raw`\d{1,3}\s?:\s?\d{1,2}\s?:\s?\d{1,2}\s?[,.:]\s?\d{1,3}`;
const AYIRICI = new RegExp(String.raw`^(\s*${TAM_SAAT})[^\p{L}\p{N}]{1,12}(?=${TAM_SAAT}(?:\s|$))`, 'u');
const IKI_SAAT = new RegExp(String.raw`${TAM_SAAT}.{1,40}?${TAM_SAAT}`);
function ms(s: string | undefined, d: string, sn: string, m: string | undefined): number | null {
  const t = (Number(s ?? 0) * 3600 + Number(d) * 60 + Number(sn)) * 1000 + Number((m ?? '').padEnd(3, '0'));
  return Number(d) > 59 || Number(sn) > 59 || t > EN_COK_MS ? null : t;
}

const AD = /^\p{Lu}[\p{L}\p{N}.'’-]*(?: [\p{Lu}\p{N}][\p{L}\p{N}.'’-]*){0,3}$/u;
const YON = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
function adAdayi(metin: string): { ad: string; kalan: string } | null {
  let ad: string, kalan: string;
  metin = metin.replace(/^[-–—]\s*/, '');
  if (metin[0] === '[') {
    const s = metin.indexOf(']');
    if (s < 0 || s > 41) return null;
    ad = metin.slice(1, s); kalan = metin.slice(s + 1).replace(/^:/, '');
  } else {
    const s = metin.indexOf(':');
    if (s < 1 || s > 40 || !/\s/.test(metin[s + 1] ?? '')) return null;
    ad = metin.slice(0, s); kalan = metin.slice(s + 1);
  }
  ad = ad.replace(YON, '').trim(); kalan = kalan.trim();
  return kalan && AD.test(ad) ? { ad, kalan } : null;
}
const katla = (s: string): string => s.toLocaleLowerCase('tr');

export function srtOku(bayt: Uint8Array): { satirlar: SrtSatiri[]; uyarilar: string[] } {
  const uyarilar: string[] = [];
  let fazla = 0;
  const uyar = (s: string): void => { if (uyarilar.length < EN_COK_UYARI) uyarilar.push(s); else fazla++; };
  if (bayt.length > EN_COK_BAYT) return { satirlar: [], uyarilar: ['Altyazı dosyası çok büyük (en çok 10 MB).'] };
  const l = metneCevir(bayt, uyar).replace(/^\ufeff/, '').split(/\r\n|\n|\r/);
  if (l.length > EN_COK_SATIR) return { satirlar: [], uyarilar: [`Altyazı dosyası çok uzun (en çok ${EN_COK_SATIR} satır).`] };

  interface Ham { no: number | null; bas: number; son: number; satir: number; metin: string[] }
  const hamlar: Ham[] = [];
  let simdi: Ham | null = null, atilan: string[] | null = null, atilanYer = 0;
  const atilaniYaz = (): void => {
    if (atilan) uyar(`${atilanYer}. satırdaki zaman okunamadı, bu altyazı alınmadı: “${atilan.join(' ').trim().slice(0, 80)}”`);
    atilan = null;
  };
  for (let i = 0; i < l.length; i++) {
    let s = l[i]!.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
    if (s.length > EN_COK_BOY) { uyar(`${i + 1}. satır çok uzun; ${EN_COK_BOY} karaktere kısaltıldı.`); s = s.slice(0, EN_COK_BOY); }
    const z = s.replace(/-&gt;/, '->').replace(AYIRICI, '$1 --> '), zamanli = z.includes('-->') || IKI_SAAT.test(z), e = /[>→⇒⟶➔➜]/.test(z) ? ZAMAN.exec(z) : null;
    if (!e && !zamanli) { (atilan ?? simdi?.metin)?.push(s); if (!simdi && !atilan && s.trim() && !/^\s*\d+\s*$/.test(s)) uyar(`${i + 1}. satır hiçbir altyazıya ait değil: “${s.trim().slice(0, 80)}”`); continue; }
    const onceki = atilan ?? simdi?.metin ?? [], aday = i > 0 && /^\s*\d{1,9}\s*$/.test(l[i - 1]!) ? Number(l[i - 1]) : null;
    if (aday !== null && onceki.length) {
      onceki.pop();
      const oncekiNo = hamlar[hamlar.length - 1]?.no;
      if (onceki.length && onceki[onceki.length - 1]!.trim() && oncekiNo != null && aday !== oncekiNo + 1) uyar(`${i}. satırdaki “${aday}” altyazı numarası sayıldı.`);
    }
    atilaniYaz(); simdi = null;
    const b = e && ms(e[1], e[2]!, e[3]!, e[4]), so = e && ms(e[5], e[6]!, e[7]!, e[8]);
    if (b === null || so === null) { atilan = []; atilanYer = i + 1; continue; }
    simdi = { no: aday, bas: b, son: so, satir: i + 1, metin: [] };
    if (so <= b) { simdi.son = Math.min(b + 1000, EN_COK_MS); if (simdi.son <= b) simdi.bas = simdi.son - 1000; uyar(`${i + 1}. satırda bitiş başlangıçtan önce; süre 1 saniye sayıldı.`); }
    hamlar.push(simdi);
  }
  atilaniYaz();

  const temiz: (Ham & { m: string })[] = [];
  for (const h of hamlar) {
    let m = h.metin.join('\n').replace(/<\/?(?:i|b|u|s|font)(?:\s[^<>]*)?>/gi, '').replace(/\{\\[^{}]*\}/g, '');
    m = m.split('\n').map(x => x.trim()).join('\n').trim();
    if (m.length > EN_COK_BOY) { uyar(`${h.satir}. satırdaki altyazı çok uzun; kısaltıldı.`); m = m.slice(0, EN_COK_BOY); }
    if (m) temiz.push({ ...h, m }); else uyar(`${h.satir}. satırdaki altyazı boş; alınmadı.`);
  }
  if (temiz.some((h, i) => i > 0 && h.bas < temiz[i - 1]!.bas)) { uyar('Altyazılar zaman sırasında değildi; sıralandı.'); temiz.sort((a, b) => a.bas - b.bas); }

  const adaylar = temiz.map(h => adAdayi(h.m)), sayim = new Map<string, { ad: string; adet: number }>();
  for (const a of adaylar) if (a) { const k = katla(a.ad), v = sayim.get(k); if (v) v.adet++; else sayim.set(k, { ad: a.ad, adet: 1 }); }
  const bicimli = adaylar.filter(Boolean).length * 2 >= temiz.length;
  const buyukMu = (ad: string): boolean => ad.length > 1 && ad === ad.toLocaleUpperCase('tr');
  const satirlar = temiz.map((h, i): SrtSatiri => {
    const a = adaylar[i], v = a ? sayim.get(katla(a.ad))! : null;
    const ad = a && v && (bicimli || v.adet > 1 || buyukMu(a.ad)) ? v.ad : null;
    const metin = ad ? a!.kalan : h.m;
    if (ad && metin.split('\n').some(x => { const y = adAdayi(x); return y !== null && (sayim.has(katla(y.ad)) || buyukMu(y.ad)) && katla(y.ad) !== katla(ad); })) uyar(`${h.satir}. satırdaki altyazıda birden çok konuşan var; hepsi “${ad}” sayıldı.`);
    return { no: h.no ?? i + 1, basMs: h.bas, sonMs: h.son, metin, konusan: ad };
  });
  if (!satirlar.length) uyar('Dosyada altyazı bulunamadı.');
  if (fazla) uyarilar.push(`${fazla} uyarı daha var.`);
  return { satirlar, uyarilar };
}
