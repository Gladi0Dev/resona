import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const kos = (exe, a, ek = {}) => spawnSync(exe, a, { windowsHide: true, maxBuffer: 1 << 30, ...ek });
export function ffk(k, ...a) { const s = kos('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { encoding: 'utf8', cwd: k }); if (s.status !== 0) throw new Error(`ffmpeg ${a.at(-1)}: ${s.stderr}`); }
export const probe = yol => JSON.parse(kos('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-show_chapters', '-of', 'json', yol], { encoding: 'utf8' }).stdout);
export const izler = (p, tur) => p.streams.filter(s => s.codec_type === tur);
export const kareler = (yol, iz) => kos('ffprobe', ['-v', 'error', '-select_streams', iz, '-show_entries', 'packet=pts_time,dts_time,size,flags', '-of', 'csv=p=0', yol], { encoding: 'utf8' }).stdout.trim().split(/\r?\n/).filter(Boolean);
export const ozetler = (yol, harita) => { const s = kos('ffmpeg', ['-v', 'error', '-i', yol, '-map', harita, '-c', 'copy', '-f', 'streamhash', '-hash', 'sha256', '-'], { encoding: 'utf8' }); return s.status === 0 ? s.stdout.trim().replace(/^\d+,/gm, '') : ''; };
export function bayrakOku(yol) {
  const d = fs.openSync(yol, 'r'), boy = fs.fstatSync(d).size;
  return { boy, oku: async (yer, n) => { const t = new Uint8Array(Math.max(0, Math.min(n, boy - yer))); fs.readSync(d, t, 0, t.length, yer); return t; }, kapat: () => fs.closeSync(d) };
}
export function solCoz(yol) {
  const s = kos('ffmpeg', ['-v', 'error', '-i', yol, '-map', '0:a:0', '-af', 'pan=mono|c0=c0', '-ar', '48000', '-f', 'f32le', '-']), b = s.stdout;
  if (s.error || s.status !== 0) throw new Error(`ses çözülemedi: ${s.error ?? s.stderr}`);
  return new Float32Array(b.buffer, b.byteOffset, b.length >> 2);
}
export function sesCoz(yol, oran = 48000) {
  const b = kos('ffmpeg', ['-v', 'error', '-i', yol, '-map', '0:a:0', '-ar', String(oran), '-ac', '2', '-f', 'f32le', '-']).stdout;
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~7)));
}
export function sesFarki(video, wav, kare, aralik = 2000) {
  const a = sesCoz(video), w = sesCoz(wav), n = Math.min(a.length / 2, w.length / 2, kare);
  const yer = [0, Math.max(0, (Math.floor(n / 48000) - 1)) * 48000], olc = [];
  for (const p of yer) {
    let en = -Infinity, at = 0, ew = 0, ea = 0;
    for (let i = 0; i < 4800; i++) ew += w[2 * (p + i)] ** 2;
    for (let g = -aralik; g <= aralik; g++) { let t = 0; for (let i = 0; i < 4800; i++) t += w[2 * (p + i)] * (a[2 * (p + g + i)] ?? 0); if (t > en) { en = t; at = g; } }
    for (let i = 0; i < 4800; i++) ea += (a[2 * (p + at + i)] ?? 0) ** 2;
    olc.push({ kayma: at, benzer: en / Math.sqrt(ew * ea) });
  }
  return { kare: a.length / 2, kayma: olc.find(x => x.kayma)?.kayma ?? 0, benzer: Math.min(...olc.map(x => x.benzer)), olc };
}
