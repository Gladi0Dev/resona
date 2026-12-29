import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { kareHizi, mp4Oku, sunumSn, zamanBosluklari } from '../../src/ana/mp4.ts';
import { bitir, denet, klasorAc } from './ana-ortak.mjs';

const k = klasorAc('mp4'), y = a => path.join(k, a);
const ff = (...a) => { const s = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { encoding: 'utf8', windowsHide: true, cwd: k }); if (s.status !== 0) throw new Error(`ffmpeg: ${s.stderr}`); };
const oku = b => mp4Oku(async (n, boy) => new Uint8Array(b.subarray(n, Math.min(b.length, n + boy))), b.length);
const dosya = ad => oku(fs.readFileSync(y(ad)));
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
const kutu = (ad, ...p) => { const g = Buffer.concat(p); return Buffer.concat([u32(g.length + 8), Buffer.from(ad, 'latin1'), g]); };
function trak(no, stts = [], stszB = u32(0, 0, 0), stsc = u32(0, 0), stco = u32(0, 0)) {
  const giris = Buffer.alloc(28); giris.writeUInt16BE(2, 16); giris.writeUInt16BE(16, 18); giris.writeUInt32BE(48000 * 65536 >>> 0, 24);
  const stbl = kutu('stbl', kutu('stsd', u32(0, 1), kutu('mp4a', giris)), kutu('stts', u32(0, stts.length / 2, ...stts)), kutu('stsc', stsc), kutu('stsz', stszB), kutu('stco', stco));
  return kutu('trak', kutu('tkhd', u32(0, 0, 0, no, 0, 0), Buffer.alloc(60)), kutu('mdia', kutu('mdhd', u32(0, 0, 0, 48000, 0, 0)), kutu('hdlr', u32(0, 0), Buffer.from('soun'), Buffer.alloc(13)), kutu('minf', stbl)));
}
const bas = (...ic) => [kutu('ftyp', Buffer.from('isom'), u32(0)), kutu('moov', kutu('mvhd', u32(0, 0, 0, 1000, 0), Buffer.alloc(80)), ...ic)];
async function saldiri(ad, b, ms = 1500) {
  const m0 = process.memoryUsage().heapUsed, t0 = performance.now();
  let s; try { const m = await oku(b); s = `okundu, ${m.izler.reduce((n, i) => n + i.paketler.length, 0)} paket`; } catch (e) { s = e.message; }
  const sure = performance.now() - t0, mb = (process.memoryUsage().heapUsed - m0) / 1e6;
  denet(`${ad} (${b.length} bayt)`, sure < ms && mb < 700, `${s}; ${Math.round(sure)} ms, ${Math.round(mb)} MB`);
}

const moof = (no, ...t) => kutu('moof', kutu('traf', kutu('tfhd', u32(0, no)), ...t));
await saldiri('boysuz 20 milyon paket, 12 iz', Buffer.concat([...bas(...Array.from({ length: 12 }, (_, i) => trak(i + 1))), ...Array.from({ length: 12 }, (_, i) => moof(i + 1, kutu('trun', u32(0, 20_000_000))))]));
await saldiri('1 baytlık 20 milyon paket', Buffer.concat([...bas(trak(1)), kutu('moof', kutu('traf', kutu('tfhd', u32(0x10, 1, 1)), kutu('trun', u32(0, 20_000_000))))]));
await saldiri('256 iz ve 99.000 yabancı bölüm', Buffer.concat([...bas(...Array.from({ length: 256 }, (_, i) => trak(i + 1))), kutu('moof', Buffer.concat(Array(99000).fill(kutu('traf', kutu('tfhd', u32(0, 9999))))))]), 3000);
await saldiri('stts 4 milyar kare', Buffer.concat(bas(trak(1, [0xffffffff, 1024], u32(0, 1, 0xffffffff), u32(0, 1, 1, 0xffffffff, 1), u32(0, 1, 40)))));

const V = (hiz, sn = 12) => ['-f', 'lavfi', '-i', `testsrc2=size=256x144:rate=${hiz}:duration=${sn}`], S = ['-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000:duration=12'], X = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-bf', '2', '-g', '250', '-keyint_min', '250', '-sc_threshold', '0'], A = ['-c:a', 'aac'];
const iz = (m, tur) => m.izler.find(i => i.tur === tur), yakin = (a, b, pay = 0.05) => Math.abs(a - b) <= pay;
ff(...V('25'), ...S, ...X, ...A, '-movflags', '+faststart', 'tam.mp4');
ff('-ss', '9', '-i', 'tam.mp4', '-c', 'copy', 'kesik.mp4');
{ const m = await dosya('kesik.mp4'), v = sunumSn(iz(m, 'video')), s = sunumSn(iz(m, 'ses')); denet('B11: başı kesilmiş video gerçek boyunda', yakin(v, 3) && yakin(s, 3), `video ${v.toFixed(3)}, ses ${s.toFixed(3)} sn`); }
{
  const b = fs.readFileSync(y('tam.mp4')), birim = b.readUInt32BE(b.indexOf('mvhd', 0, 'latin1') + 16); let n = -1, i = 0;
  while ((n = b.indexOf('elst', n + 1, 'latin1')) >= 0) { b.writeUInt32BE(5 * birim, n + 12); b.writeInt32BE(b.readInt32BE(n + 16) + 3 * (i++ === 0 ? 12800 : 48000), n + 16); }
  fs.writeFileSync(y('kirpik.mp4'), b);
  const m = await dosya('kirpik.mp4'); denet('B11: sonu kırpılmış videoda atılan bölüm sayılmaz', yakin(sunumSn(iz(m, 'video')), 5) && yakin(sunumSn(iz(m, 'ses')), 5), `${m.sureSn.toFixed(3)} sn`);
}
{ const m = await dosya('tam.mp4'); denet('kesilmemiş dosyada boy tam, ses eksilmez', yakin(sunumSn(iz(m, 'video')), 12, 0.001) && iz(m, 'ses').sunumSure === null && !m.yarim); }
for (const [ad, hiz, b] of [['f23', '24000/1001', '24000/1001'], ['f29', '30000/1001', '30000/1001'], ['f60', '60', '60/1']]) {
  ff(...V(hiz), ...X, `${ad}.mp4`); ff('-i', `${ad}.mp4`, '-c', 'copy', `${ad}.mkv`); ff('-i', `${ad}.mkv`, '-c', 'copy', `${ad}-mkvden.mp4`);
  const h = iz(await dosya(`${ad}.mp4`), 'video').hiz, h2 = iz(await dosya(`${ad}-mkvden.mp4`), 'video').hiz;
  denet(`B42: ${hiz}, MKV'den çevrilmişken de aynı`, `${h?.pay}/${h?.payda}` === b && `${h2?.pay}/${h2?.payda}` === b, `${h?.pay}/${h?.payda}, ${h2?.pay}/${h2?.payda}`);
}
{
  const yanlis = [];
  for (const [hiz, b] of [['24', '24/1'], ['25', '25/1'], ['30000/1001', '30000/1001'], ['30', '30/1'], ['50', '50/1'], ['60000/1001', '60000/1001'], ['60', '60/1'], ['24000/1001', '24000/1001']]) for (const sn of hiz.includes('/') ? [2, 3] : [1.2, 1.5, 2, 3]) {
    ff(...V(hiz, sn), ...X, 'kisa.mkv'); ff('-i', 'kisa.mkv', '-c', 'copy', 'kisa.mp4');
    const h = iz(await dosya('kisa.mp4'), 'video').hiz; if (`${h?.pay}/${h?.payda}` !== b) yanlis.push(`${hiz} ${sn} sn: ${h?.pay}/${h?.payda}`);
  }
  denet("Y7: MKV'den çevrilmiş 1-3 sn'lik kliplerde kare hızı doğru", yanlis.length === 0, yanlis.join('; '));
}
ff(...V('30'), '-vf', "select='not(eq(mod(n,5),3))*not(eq(mod(n,7),2))'", '-fps_mode', 'vfr', ...X, 'degisken.mp4');
denet('gerçekten değişken hız sabit sayılmaz', iz(await dosya('degisken.mp4'), 'video').hiz === null && kareHizi(new Map([[3000, 50], [3090, 50]]), 90000, 100) === null);
for (const [kod, uz, bit, kayan, kucuk] of [['pcm_s16le', 'mov', 16, false, true], ['pcm_s16be', 'mov', 16, false, false], ['pcm_s24le', 'mov', 24, false, true], ['pcm_s24be', 'mov', 24, false, false], ['pcm_s32le', 'mov', 32, false, true], ['pcm_f32le', 'mov', 32, true, true], ['pcm_f32be', 'mov', 32, true, false], ['pcm_s24le', 'mp4', 24, false, true]]) {
  ff(...S, '-ac', '2', '-c:a', kod, `${kod}.${uz}`);
  const i = iz(await dosya(`${kod}.${uz}`), 'ses'), p = i.pcm;
  denet(`B45: ${kod} (${uz}, ${i.kod}) tanınır`, p?.bit === bit && p.kayan === kayan && p.kucuk === kucuk && i.paketler.reduce((n, x) => n + x.sure, 0) === 12 * 48000 && i.paketler.reduce((n, x) => n + x.boy, 0) === 12 * 48000 * 2 * bit / 8, `${i.paketler.length} dilim`);
}
for (const [kod, uz] of [['pcm_s16le', 'mov'], ['pcm_s16le', 'mp4'], ['pcm_s24le', 'mov'], ['pcm_s24be', 'mp4']]) for (const [bayrak, tur] of [['frag_keyframe+empty_moov+default_base_moof', 'görüntülü'], ['frag_keyframe+empty_moov', 'yalnız ses']]) {
  ff(...(tur === 'görüntülü' ? [...V('25'), ...S, ...X, '-g', '25'] : S), '-ac', '2', '-c:a', kod, '-movflags', bayrak, ...(tur === 'görüntülü' ? [] : ['-frag_duration', '700000']), `parcali-pcm.${uz}`);
  const m = await dosya(`parcali-pcm.${uz}`), i = iz(m, 'ses'), kare = i.paketler.reduce((n, x) => n + x.boy, 0) / (2 * i.pcm.bit / 8), veri = fs.readFileSync(y(`parcali-pcm.${uz}`));
  ff(...S, '-ac', '2', '-f', kod.slice(4), 'ham.pcm');
  const ayni = Buffer.concat(i.paketler.map(x => veri.subarray(x.konum, x.konum + x.boy))).equals(fs.readFileSync(y('ham.pcm')));
  const bos = zamanBosluklari(i, 48000), bosluk = bos.reduce((n, x) => n + x.boy, 0);
  denet(`Y5: parçalı ${uz}, ${kod}, ${tur}: sesin tamamı bayt bayt aynı, görüntüye göre kaymıyor`, m.parcali && kare === 12 * 48000 && ayni && bosluk === (tur === 'görüntülü' ? 3840 : 0) && yakin(i.sure / i.zaman, (kare + bosluk) / 48000, 0.001), `${kare} kare, boşluk ${JSON.stringify(bos)}`);
}
ff('-f', 'lavfi', '-i', 'anoisesrc=r=48000:d=2:seed=3', '-ac', '2', '-c:a', 'pcm_s32le', 'k32.wav');
for (const [ad, ek] of [['düz', []], ['parçalı', ['-movflags', 'frag_keyframe+empty_moov', '-frag_duration', '700000']], ['görüntülü ve parçalı', ['-movflags', 'frag_keyframe+empty_moov+default_base_moof']]]) {
  ff('-i', 'k32.wav', ...(ad.startsWith('g') ? [...V('25', 2), ...X, '-g', '25'] : []), '-c:a', 'pcm_s24le', ...ek, 's24-32den.mp4'); ff('-i', 'k32.wav', '-c:a', 'pcm_s24le', '-f', 's24le', 'ham24.pcm');
  const i = iz(await dosya('s24-32den.mp4'), 'ses'), v = fs.readFileSync(y('s24-32den.mp4'));
  denet(`başlığı 32 bit diyen 24 bitlik ipcm (${ad}) doğru okunur`, i.pcm.bit === 24 && Buffer.concat(i.paketler.map(x => v.subarray(x.konum, x.konum + x.boy))).equals(fs.readFileSync(y('ham24.pcm'))));
}
const yari = (a, h) => { const b = fs.readFileSync(y(a)); fs.writeFileSync(y(h), b.subarray(0, b.length >> 1)); };
ff(...V('25'), ...X, '-movflags', '+faststart', 'sessiz.mp4'); ff(...V('25', 12), ...S, ...X, '-g', '25', ...A, '-movflags', 'frag_keyframe+empty_moov+default_base_moof', 'parcali.mp4');
yari('sessiz.mp4', 'yarim-sessiz.mp4'); yari('parcali.mp4', 'yarim-parcali.mp4'); yari('tam.mp4', 'yarim-tam.mp4');
denet('B44: yarım kalmış sessiz ve parçalı video bildirilir', (await dosya('yarim-sessiz.mp4')).yarim && (await dosya('yarim-parcali.mp4')).yarim && !(await dosya('sessiz.mp4')).yarim && !(await dosya('parcali.mp4')).yarim);
denet('B44: sesli yarım video reddedilir', await dosya('yarim-tam.mp4').then(() => false, e => /yarım/.test(e.message)));
bitir();
