import { BrowserWindow, session, type WebContents } from 'electron';
import path from 'node:path';
import type { CozucuIsi } from './cozucu-sayfa.ts';
import { COZUCU_KOKEN, protokoluKur } from './protokol.ts';
import { kaydet, KullaniciHatasi } from './ipc.ts';
import { SemaHatasi, bosOlur, dizge, tam, type Denet } from './sema.ts';

export interface CozucuGirdisi { is: CozucuIsi; paketler: AsyncGenerator<{ boylar: number[]; veri: Uint8Array }>; yaz(veri: Float32Array, kanal: number, oran: number): Promise<void>; iptal?: AbortSignal | undefined }

const SAYFA = '<!DOCTYPE html><meta charset="utf-8"><title>cozucu</title><script src="cozucu.js"></script>';
const f32: Denet<Float32Array> = (v, y) => { if (!(v instanceof Float32Array) || v.length > 8 * 1024 * 1024) throw new SemaHatasi(`${y}: örnek dizisi değil`); return v; };
let etkin: { g: CozucuGirdisi; wc: WebContents; bitir: (h: Error | null) => void } | null = null;
let sira: Promise<unknown> = Promise.resolve();

export function cozucuyuKur(mainKlasor: string): void {
  const o = session.fromPartition('cozucu');
  protokoluKur(o, { konak: 'cozucu', kok: mainKlasor, tablo: { 'cozucu.js': 'cozucu.js' }, medya: false, sayfa: SAYFA });
  o.setPermissionRequestHandler((_w, _i, cb) => cb(false));
  o.setPermissionCheckHandler(() => false);
  const wc = (): WebContents | null => etkin?.wc ?? null;
  kaydet('cozucu:is', COZUCU_KOKEN, wc, [], () => etkin!.g.is);
  kaydet('cozucu:sonraki', COZUCU_KOKEN, wc, [], async () => {
    const e = etkin!;
    try { const s = await e.g.paketler.next(); return s.done ? null : s.value; } catch (h) { e.bitir(h as Error); return null; }
  });
  kaydet('cozucu:yaz', COZUCU_KOKEN, wc, [f32, tam(1, 8), tam(3000, 768000)], async (v, kanal, oran) => {
    const e = etkin!;
    try { await e.g.yaz(v, kanal, oran); return { tamam: true }; } catch (h) { e.bitir(h as Error); return { tamam: false }; }
  });
  kaydet('cozucu:bitti', COZUCU_KOKEN, wc, [bosOlur(dizge(500))], h => { etkin!.bitir(h === null ? null : new Error(h)); return null; });
}

export function coz(g: CozucuGirdisi, mainKlasor: string): Promise<void> {
  const is = sira.then(() => tekIs(g, mainKlasor));
  sira = is.catch(() => {});
  return is;
}

async function tekIs(g: CozucuGirdisi, mainKlasor: string): Promise<void> {
  const p = new BrowserWindow({
    show: false, width: 200, height: 100, skipTaskbar: true,
    webPreferences: {
      preload: path.join(mainKlasor, 'cozucu-preload.cjs'), partition: 'cozucu', sandbox: true, contextIsolation: true, webSecurity: true, nodeIntegration: false,
      nodeIntegrationInWorker: false, webviewTag: false, spellcheck: false, devTools: false, backgroundThrottling: false,
    },
  });
  p.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  p.webContents.on('will-navigate', e => e.preventDefault());
  try {
    await new Promise<void>((c, r) => {
      etkin = { g, wc: p.webContents, bitir: h => h ? r(h) : c() };
      const birak = (): void => r(new KullaniciHatasi('birakildi', 'Dosya ekleme bırakıldı.'));
      if (g.iptal?.aborted) return birak();
      g.iptal?.addEventListener('abort', birak, { once: true });
      p.webContents.on('render-process-gone', () => r(new KullaniciHatasi('cozucuDurdu', 'Bu ses dosyası çözülürken bellek yetmedi. Dosyayı WAV yapıp ekle.')));
      p.loadURL(`${COZUCU_KOKEN}/`).catch(r);
    });
  } finally { etkin = null; await g.paketler.return(undefined).catch(() => {}); if (!p.isDestroyed()) p.destroy(); }
}
