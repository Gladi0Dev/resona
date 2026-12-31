import { bayrakla } from './medya.ts';

const DILIM = 1024 * 1024, ORTUSME = 4096, EN_COK_BAYT = 256 * 1024 * 1024, EN_COK_KUTU = 100_000;
const YOL = /(?<![A-Za-z])[A-Za-z]:[\\/]{1,2}(?=[^\x00-\x1f\ufffd]{8})[^\x00-\x1f\ufffd\\/:*?"<>|]+[\\/]/u;
const yolVar = (b: Buffer): boolean => YOL.test(b.toString('utf8')) || YOL.test(b.toString('utf16le')) || YOL.test(b.subarray(1).toString('utf16le'));

export const klasorYoluVar = (yol: string): Promise<boolean> => bayrakla(yol, async (oku, dosyaBoyu) => {
  let kalan = EN_COK_BAYT;
  for (let k = 0, i = 0; k + 8 <= dosyaBoyu && i < EN_COK_KUTU; i++) {
    const h = Buffer.from(await oku(k, 16));
    if (h.length < 8) return false;
    const ad = h.toString('latin1', 4, 8), ilk = h.readUInt32BE(0), boy = ilk === 1 ? h.length < 16 ? 0 : Number(h.readBigUInt64BE(8)) : ilk || dosyaBoyu - k;
    if (boy < 8) return false;
    if (ad !== 'mdat' && ad !== 'moof') for (let a = k; a < Math.min(k + boy, dosyaBoyu) && kalan > 0; a += DILIM - ORTUSME, kalan -= DILIM) if (yolVar(Buffer.from(await oku(a, Math.min(DILIM, k + boy - a))))) return true;
    k += boy;
  }
  return false;
}).catch(e => { console.error('Videonun üst bilgisi okunamadı:', (e as Error).message); return false; });
