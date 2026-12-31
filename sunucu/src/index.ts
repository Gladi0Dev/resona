import { ODA_PROTOKOL, ODA_SINIR, type DosyaAlindiIstegi, type DosyaBaslatIstegi, type OdaDavetIstegi, type OdaKatilIstegi, type OdaKurIstegi } from '../../src/ortak/oda.ts';
import type { Oda } from './nesne.ts';
import { ayni, BASLIK, hataYaniti, jsonYaniti, kimlikMi, kutuMu, ozet, ozetMi, Red, redOku, turMu, type Sonuc } from './ortak.ts';

export { Oda } from './nesne.ts';
export interface Ortam { ODA: DurableObjectNamespace<Oda>; DEPO: R2Bucket; KAPI: RateLimit; GENEL: RateLimit; KURMA_OZETI?: string }
export interface Kisi { uye: string; ozet: string }
type Nesne = Record<string, unknown>;
const UCLAR = new Set(['oda', 'uye', 'bag', 'davet', 'dosya', 'parca', 'bitir', 'alindi']);

async function govde(i: Request): Promise<Nesne> {
  if (Number(i.headers.get('Content-Length') ?? 0) > ODA_SINIR.json) throw new Red('buyuk');
  const parcalar: Uint8Array[] = [];
  let boy = 0;
  for await (const p of i.body ?? []) {
    boy += p.byteLength;
    if (boy > ODA_SINIR.json) throw new Red('buyuk');
    parcalar.push(p);
  }
  let v: unknown;
  try { v = JSON.parse(await new Blob(parcalar).text()); } catch { throw new Red('gecersiz'); }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Red('gecersiz');
  return v as Nesne;
}
const iste = (tamam: boolean): void => { if (!tamam) throw new Red('gecersiz'); };
const ac = <T>(s: Sonuc<T>): T => { if ('hata' in s) throw new Red(s.hata.kod, s.hata.bekleSn); return s.deger; };
const yontem = (i: Request, ...olan: string[]): void => iste(olan.includes(i.method));

async function kisi(i: Request): Promise<Kisi> {
  const e = /^Resona ([0-9a-f]{32})\.([0-9a-f]{64})$/.exec(i.headers.get('Authorization') ?? '');
  if (!e) throw new Red('yetki');
  return { uye: e[1]!, ozet: await ozet(e[2]!) };
}
async function sinirla(s: RateLimit, i: Request, bekleSn: number): Promise<void> {
  if (!(await s.limit({ key: i.headers.get('CF-Connecting-IP') ?? '' })).success) throw new Red('yavas', bekleSn);
}

async function kur(i: Request, o: Ortam, oda: string): Promise<Response> {
  await sinirla(o.KAPI, i, 60);
  const e = /^ResonaKur ([0-9a-f]{64})$/.exec(i.headers.get('Authorization') ?? '');
  if (!e || !ozetMi(o.KURMA_OZETI) || !ayni(await ozet(e[1]!), o.KURMA_OZETI)) throw new Red('yetki');
  const { uye, anahtarOzeti, katilmaOzeti, kunye } = await govde(i);
  iste(kimlikMi(uye) && ozetMi(anahtarOzeti) && ozetMi(katilmaOzeti) && kutuMu(kunye, ODA_SINIR.kunye));
  return jsonYaniti(ac(await o.ODA.getByName(oda).kur(oda, { uye, anahtarOzeti, katilmaOzeti, kunye } as OdaKurIstegi)));
}
async function katil(i: Request, o: Ortam, oda: string): Promise<Response> {
  await sinirla(o.KAPI, i, 60);
  const { uye, anahtarOzeti, katilma, kunye } = await govde(i);
  iste(kimlikMi(uye) && ozetMi(anahtarOzeti) && kimlikMi(katilma) && kutuMu(kunye, ODA_SINIR.kunye));
  return jsonYaniti(ac(await o.ODA.getByName(oda).katil({ uye, anahtarOzeti, kunye } as Omit<OdaKatilIstegi, 'katilma'>, await ozet(katilma as string))));
}
async function parcaKoy(i: Request, o: Ortam, oda: string, dosya: string, no: number): Promise<Response> {
  const k = await kisi(i), n = o.ODA.getByName(oda), z = ac(await n.parcaIzni(k, dosya, no));
  iste(i.headers.get('Content-Length') === String(z.boy) && i.body !== null);
  if (z.yukleme === null) return jsonYaniti({});
  const p = await o.DEPO.resumeMultipartUpload(`o/${oda}/${dosya}`, z.yukleme).uploadPart(no, i.body!);
  return jsonYaniti(ac(await n.parcaYaz(k, dosya, no, z.yukleme, p.etag)));
}
async function parcaAl(i: Request, o: Ortam, oda: string, dosya: string, no: number): Promise<Response> {
  const { bas, boy } = ac(await o.ODA.getByName(oda).parcaOku(await kisi(i), dosya, no));
  const n = await o.DEPO.get(`o/${oda}/${dosya}`, { range: { offset: bas, length: boy } });
  if (!n) throw new Red('silindi');
  return new Response(n.body, { headers: { ...BASLIK, 'Content-Type': 'application/octet-stream', 'Content-Length': String(boy) } });
}

async function yol(i: Request, o: Ortam, u: URL): Promise<Response> {
  if (i.headers.get('Resona-Protokol') !== String(ODA_PROTOKOL)) throw new Red('surum');
  await sinirla(o.GENEL, i, 10);
  const [bos, v1, ad, oda, alt, kim, is, no, ...fazla] = u.pathname.split('/');
  iste(bos === '' && v1 === 'v1' && ad === 'oda' && kimlikMi(oda) && fazla.length === 0);
  const nesne = o.ODA.getByName(oda!);
  if (alt === undefined) {
    if (i.method === 'POST') return kur(i, o, oda!);
    yontem(i, 'GET', 'DELETE');
    if (i.method === 'DELETE') return jsonYaniti(ac(await nesne.kapat(await kisi(i))));
    const sonra = u.searchParams.get('sonra') ?? '0';
    iste(/^\d{1,15}$/.test(sonra));
    return jsonYaniti(ac(await nesne.gorunum(await kisi(i), Number(sonra))));
  }
  if (alt === 'bag' && kim === undefined) {
    yontem(i, 'GET');
    iste(i.headers.get('Upgrade')?.toLowerCase() === 'websocket');
    const k = await kisi(i);
    return nesne.fetch('https://oda/', { headers: { Upgrade: 'websocket', uye: k.uye, ozet: k.ozet } });
  }
  if (alt === 'davet' && kim === undefined) {
    yontem(i, 'POST');
    const k = await kisi(i), { katilmaOzeti } = await govde(i);
    iste(ozetMi(katilmaOzeti));
    return jsonYaniti(ac(await nesne.davet(k, { katilmaOzeti } as OdaDavetIstegi)));
  }
  if (alt === 'uye' && kim === undefined) { yontem(i, 'POST'); return katil(i, o, oda!); }
  iste(kimlikMi(kim));
  if (alt === 'uye' && is === undefined) { yontem(i, 'DELETE'); return jsonYaniti(ac(await nesne.uyeSil(await kisi(i), kim!))); }
  iste(alt === 'dosya');
  if (is === undefined) {
    yontem(i, 'PUT');
    const k = await kisi(i), { tur, boy, ustveri } = await govde(i);
    iste(turMu(tur) && Number.isSafeInteger(boy) && (boy as number) >= 1 && kutuMu(ustveri, ODA_SINIR.ustveri));
    return jsonYaniti(ac(await nesne.baslat(k, kim!, { tur, boy, ustveri } as DosyaBaslatIstegi)));
  }
  if (is === 'parca') {
    yontem(i, 'PUT', 'GET');
    iste(/^[1-9]\d{0,4}$/.test(no ?? ''));
    return (i.method === 'PUT' ? parcaKoy : parcaAl)(i, o, oda!, kim!, Number(no));
  }
  iste(no === undefined);
  yontem(i, 'POST');
  const k = await kisi(i);
  if (is === 'bitir') return jsonYaniti(ac(await nesne.bitir(k, kim!)));
  iste(is === 'alindi');
  const { sonuc } = await govde(i);
  iste(sonuc === 'tamam' || sonuc === 'bozuk');
  return jsonYaniti(ac(await nesne.alindi(k, kim!, { sonuc } as DosyaAlindiIstegi)));
}

export default {
  async fetch(i, o) {
    const u = new URL(i.url), uc = `${i.method} ${u.pathname.split('/').findLast(p => UCLAR.has(p)) ?? '-'}`;
    try { return await yol(i, o, u); } catch (e) { return hataYaniti(redOku(e, uc)); }
  },
} satisfies ExportedHandler<Ortam>;
