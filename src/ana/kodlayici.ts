import { BrowserWindow, session, type WebContents } from 'electron';
import path from 'node:path';
import { kaydet, KullaniciHatasi } from './ipc.ts';
import type { KodlayiciIsi, KodlayiciSonu } from './kodlayici-sayfa.ts';
import { KODLAYICI_KOKEN, protokoluKur } from './protokol.ts';
import { SemaHatasi, type Denet } from './sema.ts';

export interface KodlamaGirdisi { is: KodlayiciIsi; ses: AsyncGenerator<Float32Array>; yaz(boylar: number[], veri: Uint8Array): Promise<void>; iptal: AbortSignal }
export interface Kodlanan { tanim: Uint8Array; atla: number }

const SAYFA = '<!DOCTYPE html><meta charset="utf-8"><title>kodlayici</title><script src="kodlayici.js"></script>';
const YOK = 'Bu Windows’ta AAC ses kodlayıcısı yok. Windows ayarlarından “Medya Özellik Paketi”ni kur ya da sesi WAV olarak al.';
const boylar: Denet<number[]> = (v, y) => { if (!Array.isArray(v) || v.length > 1024 || v.some(x => !Number.isInteger(x) || x < 1 || x > 8192)) throw new SemaHatasi(`${y}: paket boyları geçersiz`); return v as number[]; };
const bayt: Denet<Uint8Array> = (v, y) => { if (!(v instanceof Uint8Array) || v.length > 8 * 1024 * 1024) throw new SemaHatasi(`${y}: bayt dizisi değil`); return v; };
const sonu: Denet<KodlayiciSonu> = (v, y) => {
  const s = v as Partial<KodlayiciSonu> | null;
  if (typeof s !== 'object' || s === null || !(s.hata === null || (typeof s.hata === 'string' && s.hata.length <= 500)) || !Number.isInteger(s.atla) || s.atla! < 0 || s.atla! > 65536 || !(s.tanim === null || (s.tanim instanceof Uint8Array && s.tanim.length >= 2 && s.tanim.length <= 64))) throw new SemaHatasi(`${y}: sonuç geçersiz`);
  return s as KodlayiciSonu;
};
let etkin: { g: KodlamaGirdisi; wc: WebContents; bitir: (s: Error | KodlayiciSonu) => void } | null = null;

export function kodlayiciyiKur(mainKlasor: string): void {
  const o = session.fromPartition('kodlayici');
  protokoluKur(o, { konak: 'kodlayici', kok: mainKlasor, tablo: { 'kodlayici.js': 'kodlayici.js' }, medya: false, sayfa: SAYFA });
  o.setPermissionRequestHandler((_w, _i, cb) => cb(false));
  o.setPermissionCheckHandler(() => false);
  const wc = (): WebContents | null => etkin?.wc ?? null;
  kaydet('kodlayici:is', KODLAYICI_KOKEN, wc, [], () => etkin!.g.is);
  kaydet('kodlayici:sonraki', KODLAYICI_KOKEN, wc, [], async () => {
    const e = etkin!;
    try { const s = await e.g.ses.next(); return s.done ? null : s.value; } catch (h) { e.bitir(h as Error); return null; }
  });
  kaydet('kodlayici:yaz', KODLAYICI_KOKEN, wc, [boylar, bayt], async (b, v) => {
    const e = etkin!;
    try { if (b.reduce((n, x) => n + x, 0) !== v.length) throw new Error('paket boyları tutmadı'); await e.g.yaz(b, v); return { tamam: true }; } catch (h) { e.bitir(h as Error); return { tamam: false }; }
  });
  kaydet('kodlayici:bitti', KODLAYICI_KOKEN, wc, [sonu], s => { etkin!.bitir(s); return null; });
}

export async function kodla(g: KodlamaGirdisi, mainKlasor: string): Promise<Kodlanan> {
  if (etkin) throw new KullaniciHatasi('mesgul', 'Zaten bir video hazırlanıyor.');
  const p = new BrowserWindow({
    show: false, width: 200, height: 100, skipTaskbar: true,
    webPreferences: {
      preload: path.join(mainKlasor, 'kodlayici-preload.cjs'), partition: 'kodlayici', sandbox: true, contextIsolation: true, webSecurity: true, nodeIntegration: false,
      nodeIntegrationInWorker: false, webviewTag: false, spellcheck: false, devTools: false, backgroundThrottling: false,
    },
  });
  p.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  p.webContents.on('will-navigate', e => e.preventDefault());
  try {
    const s = await new Promise<KodlayiciSonu>((c, r) => {
      etkin = { g, wc: p.webContents, bitir: x => x instanceof Error ? r(x) : c(x) };
      const birak = (): void => r(new KullaniciHatasi('vazgecildi', 'Vazgeçildi.'));
      if (g.iptal.aborted) return birak();
      g.iptal.addEventListener('abort', birak, { once: true });
      p.webContents.on('render-process-gone', () => r(new KullaniciHatasi('kodlayiciDurdu', 'Ses kodlanırken bellek yetmedi. Bir daha dene.')));
      p.loadURL(`${KODLAYICI_KOKEN}/`).catch(r);
    });
    if (s.hata === 'desteklenmiyor') throw new KullaniciHatasi('kodlayiciYok', YOK);
    if (s.hata !== null || !s.tanim) throw new Error(`AAC kodlanamadı: ${s.hata ?? 'tanım yok'}`);
    return { tanim: s.tanim, atla: s.atla };
  } finally { etkin = null; await g.ses.return(undefined).catch(() => {}); if (!p.isDestroyed()) p.destroy(); }
}
