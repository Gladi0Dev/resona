import { protocol, type Session } from 'electron';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { goruntuZamani, sesYerleri, type GoruntuZamani, type Oku } from './mp4.ts';

export const KOKEN = 'resona://uygulama';
export const COZUCU_KOKEN = 'resona://cozucu';
export const KODLAYICI_KOKEN = 'resona://kodlayici';

const BASLIKLAR = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'",
  'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
};
const TUR: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/mp4',
};

export function semayiTanit(): void {
  protocol.registerSchemesAsPrivileged([{ scheme: 'resona', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
}

const jetonlar = new Map<string, string>();
export function jetonVer(yol: string): string {
  for (const [j, y] of jetonlar) if (y === yol) return j;
  const j = randomBytes(16).toString('hex');
  jetonlar.set(j, yol);
  return j;
}
export function jetonlariSil(): void { jetonlar.clear(); sessizler.clear(); }

const BOS = new Uint8Array([0x66, 0x72, 0x65, 0x65]), sessizler = new Map<string, { imza: string; yerler: Promise<readonly number[]> }>();
export function sesiOrt(t: Uint8Array, konum: number, yerler: readonly number[]): void {
  for (const y of yerler) for (let i = Math.max(0, konum - y); i < 4 && y + i < konum + t.length; i++) t[y + i - konum] = BOS[i]!;
}
async function mp4te<T>(yol: string, f: (oku: Oku, boy: number) => Promise<T>, yoksa: T): Promise<T> {
  let d: fs.promises.FileHandle | null = null;
  try {
    d = await fs.promises.open(yol, 'r');
    const dosya = d;
    return await f(async (konum, boy) => { const t = new Uint8Array(boy), { bytesRead } = await dosya.read(t, 0, boy, konum); return t.subarray(0, bytesRead); }, (await dosya.stat()).size);
  } catch { return yoksa; } finally { await d?.close().catch(() => {}); }
}
export const zamanBul = (yol: string): Promise<GoruntuZamani> => mp4te(yol, goruntuZamani, { basSn: 0, durgunSn: null });
async function sessiz(yol: string): Promise<readonly number[]> {
  const { size, mtimeMs } = await fs.promises.stat(yol), imza = `${size}:${mtimeMs}`;
  let y = sessizler.get(yol);
  if (y?.imza !== imza) sessizler.set(yol, y = { imza, yerler: mp4te<readonly number[]>(yol, sesYerleri, []) });
  return y.yerler;
}

const yanit = (durum: number, govde: BodyInit | null = null, ek: Record<string, string> = {}): Response => new Response(govde, { status: durum, headers: { ...BASLIKLAR, ...ek } });

async function dosya(yol: string, tur: string, aralik: string | null, kafa: boolean, ort: readonly number[] = []): Promise<Response> {
  const d = await fs.promises.open(yol, 'r');
  let kapandi = false;
  const kapat = async (): Promise<void> => { if (!kapandi) { kapandi = true; await d.close().catch(() => {}); } };
  try {
    const boy = (await d.stat()).size;
    let bas = 0, son = boy - 1, durum = 200;
    if (aralik !== null) {
      const m = /^bytes=(\d{0,15})-(\d{0,15})$/.exec(aralik.trim());
      if (!m || (!m[1] && !m[2])) { await kapat(); return yanit(416, null, { 'Content-Range': `bytes */${boy}` }); }
      if (!m[1]) bas = Math.max(0, boy - Number(m[2])); else { bas = Number(m[1]); if (m[2]) son = Math.min(son, Number(m[2])); }
      if (bas > son || bas >= boy) { await kapat(); return yanit(416, null, { 'Content-Range': `bytes */${boy}` }); }
      durum = 206;
    }
    const ek: Record<string, string> = { 'Content-Type': tur, 'Content-Length': String(boy ? son - bas + 1 : 0), 'Accept-Ranges': 'bytes' };
    if (durum === 206) ek['Content-Range'] = `bytes ${bas}-${son}/${boy}`;
    if (kafa || !boy) { await kapat(); return yanit(durum, null, ek); }
    let p = bas;
    const akis = new ReadableStream<Uint8Array>({
      async pull(k) {
        try {
          const n = Math.min(256 * 1024, son - p + 1), t = new Uint8Array(n), { bytesRead } = await d.read(t, 0, n, p);
          if (!bytesRead) { await kapat(); k.close(); return; }
          sesiOrt(t.subarray(0, bytesRead), p, ort); p += bytesRead; k.enqueue(t.subarray(0, bytesRead));
          if (p > son) { await kapat(); k.close(); }
        } catch (e) { await kapat(); k.error(e); }
      },
      cancel: kapat,
    }, { highWaterMark: 1 });
    return yanit(durum, akis, ek);
  } catch (e) { await kapat(); throw e; }
}

export interface ProtokolAyari { konak: 'uygulama' | 'cozucu' | 'kodlayici'; kok: string; tablo: Record<string, string>; medya: boolean; sayfa?: string }

export function protokoluKur(o: Session, a: ProtokolAyari): void {
  const tablo = new Map(Object.entries(a.tablo)), koken = `resona://${a.konak}`;
  o.protocol.handle('resona', async istek => {
    try {
      if (istek.method !== 'GET' && istek.method !== 'HEAD') return yanit(405);
      const kimden = (istek as Request & { initiatorOrigin?: string }).initiatorOrigin;
      if (kimden !== undefined && kimden !== koken) return yanit(403);
      const u = new URL(istek.url);
      if (u.host !== a.konak || u.username || u.port) return yanit(404);
      const kafa = istek.method === 'HEAD', aralik = istek.headers.get('range');
      const m = /^\/medya\/([0-9a-f]{32})$/.exec(u.pathname);
      if (m) {
        const yol = a.medya ? jetonlar.get(m[1]!) : undefined;
        return yol ? await dosya(yol, TUR[path.extname(yol).toLowerCase()] ?? 'application/octet-stream', aralik, kafa, await sessiz(yol)) : yanit(404);
      }
      if (a.sayfa !== undefined && u.pathname === '/') return yanit(200, a.sayfa, { 'Content-Type': TUR['.html']! });
      const d = tablo.get(decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname.slice(1)));
      if (!d) return yanit(404);
      return await dosya(path.join(a.kok, d), TUR[path.extname(d).toLowerCase()] ?? 'application/octet-stream', aralik, kafa);
    } catch { return yanit(500); }
  });
  o.webRequest.onBeforeRequest((i, cb) => cb({ cancel: !i.url.startsWith('resona:') && !i.url.startsWith('data:image/') && !i.url.startsWith('devtools:') }));
}
