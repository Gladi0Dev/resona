import fs from 'node:fs';
import path from 'node:path';
import { Basvurular, islenmisYolu, silinebilir } from '../cekirdek/basvuru.ts';
import { COP, diskBasvurulari, type Depo } from '../cekirdek/depo.ts';
import type { BasvuruVerisi } from '../ortak/sozlesme.ts';

const KLASOR = 'medya/islenmis', COP_GUN = 7, YENI_MS = 3600_000, YOKLA_MS = 100;
const AD = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.wav$/;
const duzDosya = (y: string): fs.Stats | null => { try { const s = fs.lstatSync(y); return s.isFile() && !s.isSymbolicLink() ? s : null; } catch { return null; } };
const duzKlasor = (y: string): boolean => { try { const s = fs.lstatSync(y); return s.isDirectory() && !s.isSymbolicLink(); } catch { return false; } };
const kimligi = (ad: string): string | null => AD.exec(ad)?.[1] ?? null;
const oku = (y: string): string[] => { try { return fs.readdirSync(y); } catch { return []; } };

const ARA = /^\.paket-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ARADAKI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(wav|mp4|mov)$/, EN_COK_LISTE = 4 * 1024 * 1024;
export const ARA_LISTE = 'liste.json';
const kaldir = (y: string): Promise<void> => fs.promises.rm(y, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }).catch(e => console.error('Ara dosya silinemedi:', (e as NodeJS.ErrnoException).code));
export async function araSil(klasor: string): Promise<void> {
  for (const a of oku(klasor)) { const y = path.join(klasor, a); if ((a === ARA_LISTE || ARADAKI.test(a)) && duzDosya(y)) await kaldir(y); }
  if (duzKlasor(klasor) && !oku(klasor).length) await kaldir(klasor);
}
function tasinanlar(klasor: string): string[] {
  const y = path.join(klasor, ARA_LISTE), s = duzDosya(y);
  if (!s || s.size > EN_COK_LISTE) return [];
  try { const l: unknown = JSON.parse(fs.readFileSync(y, 'utf8')); return Array.isArray(l) && l.every(x => typeof x === 'string' && kimligi(`${x}.wav`) !== null) ? l as string[] : []; } catch { return []; }
}
async function yarimTasinaniSil(depo: Depo, l: string[]): Promise<boolean> {
  const kayit = path.join(depo.klasor, 'medya', 'kayit'), veri = depo.taranabilir ? await diskBasvurulari(depo.klasor, () => new Promise(c => setImmediate(c))).catch(() => null) : null;
  if (!veri || !depo.taranabilir) return false;
  const b = new Basvurular(veri);
  depo.canliBasvurular(b);
  const gerekli = b.ulasilan();
  let tamam = true;
  for (const id of l) {
    const y = path.join(kayit, `${id}.wav`);
    if (b.medya.has(id) || gerekli.has(id) || !duzDosya(y) || fs.existsSync(path.join(kayit, `${id}.gunluk.jsonl`))) continue;
    try { fs.chmodSync(y, 0o666); fs.unlinkSync(y); } catch { tamam = false; }
  }
  return tamam;
}
export async function araSupur(depo: Depo): Promise<void> {
  const medya = path.join(depo.klasor, 'medya');
  if (depo.salt !== null || !duzKlasor(medya)) return;
  for (const a of oku(medya)) {
    const y = path.join(medya, a);
    if (!ARA.test(a) || !duzKlasor(y)) continue;
    const l = tasinanlar(y);
    if (!l.length || await yarimTasinaniSil(depo, l)) await araSil(y);
  }
}

export interface TemizlikSonucu { tasinan: number; silinen: number; donen: number; bayt: number }

function eskiCop(kok: string, simdi: number): string[] {
  return oku(path.join(kok, 'cop')).filter(k => { const t = COP.exec(k); return t !== null && duzKlasor(path.join(kok, 'cop', k)) && simdi - new Date(Number(t[1]), Number(t[2]) - 1, Number(t[3])).getTime() > (COP_GUN + 1) * 86_400_000; });
}
function gun(simdi: number): string { const t = new Date(simdi); return `islenmis-${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, '0')}${String(t.getDate()).padStart(2, '0')}`; }

export async function islenmisTemizle(depo: Depo, mesgul: () => boolean, tara: (proje: string, iptal: AbortSignal) => Promise<BasvuruVerisi | null>, simdi = Date.now()): Promise<TemizlikSonucu | null> {
  const kok = depo.klasor, son: TemizlikSonucu = { tasinan: 0, silinen: 0, donen: 0, bayt: 0 };
  if (!depo.taranabilir) return null;
  const canli = new Basvurular();
  depo.canliBasvurular(canli);
  const bagli = canli.ulasilan(), eskiler = eskiCop(kok, simdi), olasi = oku(path.join(kok, KLASOR)).flatMap(a => { const id = kimligi(a); return id && !bagli.has(id) && (!canli.medya.has(id) || silinebilir(canli.medya.get(id)!)) ? [id] : []; });
  if (!olasi.length && !eskiler.length) return son;
  if (mesgul()) return null;
  const iptal = new AbortController(), yokla = setInterval(() => { if (mesgul()) iptal.abort(); }, YOKLA_MS);
  let veri: BasvuruVerisi | null;
  try { veri = await tara(kok, iptal.signal); } catch (h) { if (iptal.signal.aborted || mesgul()) return null; throw h; } finally { clearInterval(yokla); }
  if (!veri || !depo.taranabilir || mesgul()) return null;
  const b = new Basvurular(veri);
  depo.canliBasvurular(b);
  const gerekli = b.ulasilan(), yollar = new Set([...b.medya.values()].flatMap(m => m.konum.tur === 'proje' && !silinebilir(m) ? [m.konum.yol.toLowerCase()] : []));
  const bos = (id: string): boolean => !gerekli.has(id) && !yollar.has(islenmisYolu(id));
  if (!duzKlasor(path.join(kok, 'medya')) || !duzKlasor(path.join(kok, KLASOR)) || !duzKlasor(path.join(kok, 'cop'))) return null;
  for (const k of eskiler) {
    const kl = path.join(kok, 'cop', k);
    for (const a of oku(kl)) {
      const id = kimligi(a), y = path.join(kl, a), s = duzDosya(y);
      if (!id || !s) continue;
      if (!bos(id)) { const h = path.join(kok, islenmisYolu(id)); if (!fs.existsSync(h)) try { fs.renameSync(y, h); son.donen++; } catch { } continue; }
      try { fs.chmodSync(y, 0o666); fs.unlinkSync(y); son.silinen++; son.bayt += s.size; } catch { }
    }
    try { fs.rmdirSync(kl); } catch { }
  }
  const hedef = path.join(kok, 'cop', gun(simdi));
  for (const id of olasi) {
    const y = path.join(kok, islenmisYolu(id)), s = duzDosya(y);
    if (!s || !bos(id) || (!b.medya.has(id) && simdi - s.mtimeMs < YENI_MS)) continue;
    try {
      fs.mkdirSync(hedef, { recursive: true });
      if (!duzKlasor(hedef)) return son;
      fs.renameSync(y, path.join(hedef, `${id}.wav`)); son.tasinan++;
      for (const uz of ['tepe', 'cozum']) try { fs.unlinkSync(path.join(kok, 'onbellek', `${id}.${uz}`)); } catch { }
    } catch { }
  }
  return son;
}
