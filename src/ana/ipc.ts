import { ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron';
import { DepoHatasi } from '../cekirdek/depo.ts';
import { SemaHatasi, type Denet } from './sema.ts';

type Tur<D> = D extends Denet<infer T> ? T : never;
type Turler<D extends readonly Denet<any>[]> = { -readonly [K in keyof D]: Tur<D[K]> };

export class Reddedildi extends Error {}

export function gonderenDenetle(e: IpcMainInvokeEvent, koken: string, beklenen: WebContents | null): void {
  const c = e.senderFrame;
  if (!beklenen || beklenen.isDestroyed() || e.sender.id !== beklenen.id) throw new Reddedildi('pencere');
  if (!c || c !== e.sender.mainFrame) throw new Reddedildi('çerçeve');
  if (c.origin !== koken) throw new Reddedildi('köken');
}

export function kaydet<const D extends readonly Denet<any>[]>(
  kanal: string, koken: string, pencere: () => WebContents | null, sema: D, islev: (...a: Turler<D>) => unknown,
): void {
  ipcMain.handle(kanal, async (e, ...ham: unknown[]) => {
    try {
      gonderenDenetle(e, koken, pencere());
      if (ham.length > sema.length) throw new SemaHatasi(`${kanal}: fazla değişken`);
      const a = sema.map((d, i) => d(ham[i], `${kanal}[${i}]`)) as Turler<D>;
      return await islev(...a);
    } catch (h) {
      if (h instanceof Reddedildi) { console.error(`IPC reddedildi (${kanal}): ${h.message}`); return { tamam: false, kod: 'yetki', ileti: 'İstek reddedildi.' }; }
      if (h instanceof SemaHatasi) { console.error(`IPC geçersiz: ${h.message}`); return { tamam: false, kod: 'gecersiz', ileti: 'Geçersiz istek.' }; }
      if (!(h instanceof KullaniciHatasi || h instanceof DepoHatasi)) console.error(`IPC hatası (${kanal}):`, h);
      return { tamam: false, kod: h instanceof KullaniciHatasi || h instanceof DepoHatasi ? h.kod : 'ic', ileti: kisaIleti(h) };
    }
  });
}

export function kisaIleti(h: unknown): string {
  if (h instanceof KullaniciHatasi) return h.message;
  if (h instanceof DepoHatasi) return h.message.replace(/'?[A-Za-z]:\\[^']*'?/g, '…').slice(0, 300);
  switch ((h as NodeJS.ErrnoException)?.code) {
    case 'ENOSPC': return 'Diskte yer kalmadı.';
    case 'EACCES': case 'EPERM': return 'Klasöre yazma izni yok ya da dosya başka bir programda açık.';
    case 'EBUSY': return 'Dosya başka bir programda açık.';
    case 'ENOENT': return 'Dosya bulunamadı.';
    case 'EROFS': return 'Disk salt okunur.';
    default: return 'Beklenmeyen bir hata oldu.';
  }
}
export class KullaniciHatasi extends Error {
  kod: string;
  constructor(kod: string, ileti: string) { super(ileti); this.kod = kod; }
}
