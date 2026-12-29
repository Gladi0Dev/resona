import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bayrakOku, ffk, izler, kareler, ozetler, probe, sesFarki } from './video-ortak.mjs';
import { kaynakOku } from '../../src/ana/mp4-tablo.ts';
import { planla, sec, videoDenetle, videoYaz } from '../../src/ana/mp4-yaz.ts';
import { bitir, denet, klasorAc } from './ana-ortak.mjs';

const k = klasorAc('video-yaz'), y = a => path.join(k, a), ff = (...a) => ffk(k, ...a);
const O = 48000, SN = 4;
const V = (hiz = '25', sn = SN, boy = '320x180') => ['-f', 'lavfi', '-i', `testsrc2=size=${boy}:rate=${hiz}:duration=${sn}`], S = ['-f', 'lavfi', '-i', `sine=frequency=330:sample_rate=${O}:duration=${SN}`];
const X = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-bf', '2', '-g', '25'], A = ['-c:a', 'aac'], VS = ['-map', '0:v', '-map', '1:a'];

ff('-f', 'lavfi', '-i', `aevalsrc='0.4*sin(2*PI*1000*t)*lt(mod(t,1),0.05)|0.3*sin(2*PI*700*t)*lt(mod(t,1),0.05)':s=${O}:d=20`, '-c:a', 'pcm_f32le', 'miks.wav');
ff('-i', 'miks.wav', '-c:a', 'aac', '-b:a', '192k', 'miks.aac');
const adts = fs.readFileSync(y('miks.aac')), paketler = [];
for (let p = 0; p + 7 < adts.length;) { const n = (adts[p + 3] & 3) << 11 | adts[p + 4] << 3 | adts[p + 5] >> 5; paketler.push(adts.subarray(p + 7, p + n)); p += n; }

async function donustur(ad, cikti) {
  const kay = bayrakOku(y(ad)), c = fs.openSync(y(cikti), 'w+');
  try {
    const src = await kaynakOku(kay.oku, kay.boy), s = sec(src), kare = Math.round(s.sureSn * O), n = Math.ceil((kare + 1024) / 1024) + 1, l = paketler.slice(0, n), aac = Buffer.concat(l);
    const plan = planla(src, s, { oran: O, kanal: 2, tanim: Uint8Array.of(0x11, 0x90), bit: 192000, atla: 1024, kare, boylar: l.map(x => x.length) });
    const oz = await videoYaz(plan, kay.oku, async (yer, b) => aac.subarray(yer, yer + b), async (v, yer) => { fs.writeSync(c, v, 0, v.length, yer); }, () => {}, () => {});
    const boy = fs.fstatSync(c).size;
    await videoDenetle(plan, oz, async (yer, b) => { const t = new Uint8Array(Math.max(0, Math.min(b, boy - yer))); fs.readSync(c, t, 0, t.length, yer); return t; }, boy, () => {}, () => {});
    return { plan, s };
  } finally { fs.closeSync(c); kay.kapat(); }
}

const uret = {
  'duz.mp4': () => ff(...V(), ...S, ...X, ...A, 'duz.mp4'),
  'basta.mp4': () => ff('-i', 'duz.mp4', '-c', 'copy', '-movflags', '+faststart', 'basta.mp4'),
  'sessiz.mp4': () => ff(...V(), ...X, 'sessiz.mp4'),
  'ntsc.mp4': () => ff(...V('30000/1001'), ...S, ...X, ...A, 'ntsc.mp4'),
  'film.mp4': () => ff(...V('24000/1001'), ...S, ...X, ...A, 'film.mp4'),
  'degisken.mp4': () => ff(...V('30'), ...S, '-vf', "select='not(eq(mod(n,5),3))*not(eq(mod(n,7),2))'", '-fps_mode', 'vfr', ...X, ...A, 'degisken.mp4'),
  'dondurulmus.mp4': () => ff('-display_rotation', '90', '-i', 'duz.mp4', '-c', 'copy', 'dondurulmus.mp4'),
  'gec-goruntu.mp4': () => ff('-itsoffset', '0.48', ...V(), ...S, ...VS, ...X, ...A, 'gec-goruntu.mp4'),
  'gec-ses.mp4': () => ff(...V(), '-itsoffset', '0.5', ...S, ...VS, ...X, ...A, 'gec-ses.mp4'),
  'listesiz.mp4': () => ff(...V(), ...S, ...X, ...A, '-use_editlist', '0', 'listesiz.mp4'),
  'kesik.mp4': () => ff('-ss', '1.3', '-i', 'duz.mp4', '-c', 'copy', 'kesik.mp4'),
  'uzun-ses.mp4': () => ff(...V('25', 2), ...S, ...X, ...A, 'uzun-ses.mp4'),
  'kisa-ses.mp4': () => ff(...V('25', 6), ...S, ...X, ...A, 'kisa-ses.mp4'),
  'saniyeli.mp4': () => ff(...V('30000/1001', 6), ...S, ...X, ...A, '-bf', '0', '-movie_timescale', '1', 'saniyeli.mp4'),
  'hdr.mp4': () => ff(...V(), ...S, '-vf', 'format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv', '-c:v', 'libx265', '-preset', 'ultrafast', '-tag:v', 'hvc1', '-x265-params', 'log-level=error:hdr10=1:repeat-headers=1:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,1):max-cll=1000,400', ...A, 'hdr.mp4'),
  'hlg.mov': () => ff(...V(), ...S, '-vf', 'format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc:range=tv', '-c:v', 'libx265', '-preset', 'ultrafast', '-tag:v', 'hvc1', '-x265-params', 'log-level=error', ...A, 'hlg.mov'),
  'av1.mp4': () => ff(...V('25', 2), ...S, '-c:v', 'libsvtav1', '-preset', '12', ...A, 'av1.mp4'),
  'vp9.mp4': () => ff(...V('25', 2), ...S, '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', ...A, 'vp9.mp4'),
  'parcali.mp4': () => ff(...V(), ...S, ...X, ...A, '-movflags', 'frag_keyframe+empty_moov+default_base_moof', 'parcali.mp4'),
  'parcali-eski.mp4': () => ff(...V(), ...S, ...X, ...A, '-movflags', 'frag_keyframe+empty_moov', 'parcali-eski.mp4'),
  'parcali-moovlu.mp4': () => ff(...V(), ...S, ...X, ...A, '-movflags', 'frag_keyframe', 'parcali-moovlu.mp4'),
  'parcali-gecikmeli.mp4': () => ff(...V(), ...S, ...X, ...A, '-movflags', 'frag_keyframe+empty_moov+default_base_moof+delay_moov', 'parcali-gecikmeli.mp4'),
  'parcali-eksi.mp4': () => ff(...V(), ...S, ...X, ...A, '-movflags', 'frag_keyframe+empty_moov+default_base_moof+negative_cts_offsets', 'parcali-eksi.mp4'),
  'parcali-ayri.mp4': () => ff(...V(), ...S, ...X, ...A, '-movflags', 'frag_keyframe+empty_moov+separate_moof+omit_tfhd_offset', 'parcali-ayri.mp4'),
  'parcali-degisken.mp4': () => ff('-i', 'degisken.mp4', '-c', 'copy', '-movflags', 'frag_keyframe+empty_moov+default_base_moof', 'parcali-degisken.mp4'),
  'parcali-gec.mp4': () => ff('-i', 'gec-goruntu.mp4', '-c', 'copy', '-movflags', 'frag_keyframe+empty_moov+default_base_moof+delay_moov', 'parcali-gec.mp4'),
};
fs.writeFileSync(y('a.srt'), '1\n00:00:00,500 --> 00:00:01,500\nMerhaba, günaydın.\n\n2\n00:00:02,000 --> 00:00:03,000\nİyi geceler.\n');
fs.writeFileSync(y('b.txt'), ';FFMETADATA1\ntitle=Deneme filmi\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=2000\ntitle=Birinci\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=2000\nEND=4000\ntitle=İkinci\n');
Object.assign(uret, {
  'dolu.mp4': () => ff(...V(), ...S, ...S, '-i', 'a.srt', '-i', 'b.txt', '-map', '0:v', '-map', '1:a', '-map', '2:a', '-map', '3:s', '-map_metadata', '4', '-map_chapters', '4', ...X, ...A, '-c:s', 'mov_text', '-metadata:s:s:0', 'language=tur', 'dolu.mp4'),
  'dolu.mov': () => ff(...V(), ...S, '-i', 'b.txt', '-map', '0:v', '-map', '1:a', '-map_metadata', '2', '-map_chapters', '2', '-timecode', '01:00:00:00', '-metadata', 'com.apple.quicktime.location.ISO6709=+41.0000+029.0000/', '-metadata', 'com.apple.quicktime.make=Deneme', '-movflags', 'use_metadata_tags', ...X, '-c:a', 'pcm_s16le', 'dolu.mov'),
  'yerli.mp4': () => ff('-i', 'duz.mp4', '-c', 'copy', '-metadata', 'location=+41.0000+029.0000/', '-metadata', 'title=Yer', '-movflags', '+use_metadata_tags', 'yerli.mp4'),
  'yerli.mov': () => ff('-i', 'duz.mp4', '-c', 'copy', '-metadata', 'location=+41.0000+029.0000/', '-metadata', 'title=Yer', 'yerli.mov'),
});
uret['parcali-onsn.mp4'] = () => ff(...V(), ...S, ...X, ...A, '-output_ts_offset', '10', '-movflags', 'frag_keyframe+empty_moov+default_base_moof+delay_moov', 'parcali-onsn.mp4');
uret['parcali-saatli.mp4'] = () => {
  ff(...V(), ...S, ...X, ...A, '-movflags', 'frag_keyframe+empty_moov+default_base_moof', 'parcali-saatli.mp4');
  const b = fs.readFileSync(y('parcali-saatli.mp4')); let n = -1;
  while ((n = b.indexOf('tfdt', n + 1, 'latin1')) >= 0) { const no = b.readUInt32BE(b.lastIndexOf('tfhd', n, 'latin1') + 8), ek = 10 * (no === 1 ? 12800 : O); if (b[n + 4]) b.writeBigUInt64BE(b.readBigUInt64BE(n + 8) + BigInt(ek), n + 8); else b.writeUInt32BE(b.readUInt32BE(n + 8) + ek, n + 8); }
  fs.writeFileSync(y('parcali-saatli.mp4'), b);
};
const KAYDIRMA = { 'parcali-eksi.mp4': 0.04, 'parcali-saatli.mp4': 10 };
const farklar = (a, b) => a.length !== b.length ? [NaN] : a.flatMap((x, i) => { const [p, d, ...n] = x.split(','), [q, e, ...m] = b[i].split(','); return n.join() === m.join() ? [p - q, d - e] : [NaN]; });
const sira = Object.keys(uret), istenen = process.argv.slice(2), alan = s => JSON.stringify(['codec_name', 'codec_tag_string', 'profile', 'width', 'height', 'pix_fmt', 'color_range', 'color_space', 'color_transfer', 'color_primaries', 'sample_aspect_ratio', 'field_order', 'avg_frame_rate', 'side_data_list', 'nb_frames'].map(a => s[a]));
for (const ad of sira) if (!istenen.length || istenen.includes(ad) || /^(duz|degisken|gec-goruntu)\.mp4$/.test(ad)) uret[ad]();
for (const ad of istenen.length ? istenen : sira) {
  const cikti = `${ad.replace('.', '-')}-cikti.mp4`;
  try {
    const { s } = await donustur(ad, cikti), a = probe(y(ad)), b = probe(y(cikti)), va = izler(a, 'video')[0], vb = izler(b, 'video')[0], parcali = ad.startsWith('parcali');
    const ka = kareler(y(ad), 'v:0'), kb = kareler(y(cikti), 'v:0'), oa = ozetler(y(ad), '0:v:0'), ob = ozetler(y(cikti), '0:v:0');
    const cozum = spawnSync('ffmpeg', ['-v', 'error', '-i', y(cikti), '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true }).stderr.trim(), ses = sesFarki(y(cikti), y('miks.wav'), Math.round(s.sureSn * O));
    denet(`${ad}: görüntü paketleri bayt bayt aynı`, oa === ob && oa !== '', oa.slice(-12));
    const fark = farklar(ka, kb), kd = KAYDIRMA[ad] ?? 0;
    denet(`${ad}: kare zamanları ve anahtar kareler aynı${kd ? `, hepsi ${kd.toFixed(3)} sn öne alınmış` : ''}`, ka.length > 0 && fark.every(x => Math.abs(x - kd) < (kd ? 0.0011 : 1e-9)), `${ka.length} kare${fark.some(Number.isNaN) ? `; ${ka.slice(0, 4)} / ${kb.slice(0, 4)}` : `, fark ${Math.min(...fark).toFixed(4)}..${Math.max(...fark).toFixed(4)}`}`);
    denet(`${ad}: boyut, renk, HDR ve döndürme aynı`, parcali ? va.color_transfer === vb.color_transfer && vb.nb_frames === String(ka.length) : alan(va) === alan(vb), alan(va) === alan(vb) || parcali ? '' : `${alan(va)}\n${alan(vb)}`);
    const sesS = izler(b, 'audio');
    denet(`${ad}: tek ses izi, miks yerinde, uyarısız çözülüyor`, sesS.length === 1 && sesS[0].tags.language === 'tur' && cozum === '' && ses.kayma === 0 && ses.benzer > 0.98 && Math.abs(ses.kare - Math.round(s.sureSn * O)) <= 1024, `kayma ${ses.kayma} örnek, benzerlik ${ses.benzer.toFixed(4)}, ${ses.kare} / ${Math.round(s.sureSn * O)} kare${cozum && `; ${cozum.slice(0, 200)}`}`);
    if (ad === 'saniyeli.mp4') denet(`${ad}: ses görüntüden uzun değil`, Math.abs(s.sureSn - 6.006) < 0.001, `${s.sureSn} sn`);
    if (ad === 'dolu.mp4') denet(`${ad}: altyazı, bölümler ve başlık duruyor`, izler(b, 'subtitle').length === 1 && izler(b, 'subtitle')[0].tags.language === 'tur' && ozetler(y(ad), '0:s:0') === ozetler(y(cikti), '0:s:0') && JSON.stringify(a.chapters) === JSON.stringify(b.chapters) && b.chapters.length === 2 && b.format.tags.title === 'Deneme filmi' && s.gidenler.some(x => /2 ses izi/.test(x)), s.gidenler.join(' '));
    if (ad === 'dolu.mov') denet(`${ad}: zaman kodu, bölümler ve üst veri duruyor, konum gitmiyor`, vb.tags.timecode === '01:00:00:00' && b.chapters.length === 2 && b.format.tags['com.apple.quicktime.make'] === 'Deneme' && !fs.readFileSync(y(cikti)).includes('+41.0000') && s.gidenler.some(x => /yerin bilgisi/.test(x)), JSON.stringify(b.format.tags));
    if (ad.startsWith('yerli')) denet(`${ad}: konum silinir ve söylenir`, fs.readFileSync(y(ad)).includes('+41.0000') && !fs.readFileSync(y(cikti)).includes('+41.0000') && s.gidenler.some(x => /yerin bilgisi/.test(x)) && b.format.tags.title === 'Yer', JSON.stringify(b.format.tags));
  } catch (e) { denet(ad, false, e.stack); }
}
if (!istenen.length) {
  const b = fs.readFileSync(y('parcali.mp4')); fs.writeFileSync(y('yarim-parcali.mp4'), b.subarray(0, b.length * 0.7 | 0));
  const { s, plan } = await donustur('yarim-parcali.mp4', 'yarim-parcali-cikti.mp4');
  denet('yarım kalmış parçalı video: olduğu kadarı çıkar ve söylenir', plan.secim.ana.t.n > 25 && plan.secim.ana.t.n < 100 && s.gidenler.some(x => /sonu eksik/.test(x)) && kareler(y('yarim-parcali-cikti.mp4'), 'v:0').length === plan.secim.ana.t.n, `${plan.secim.ana.t.n} kare`);
  const t = fs.readFileSync(y('basta.mp4')); fs.writeFileSync(y('yarim.mp4'), t.subarray(0, t.length >> 1));
  denet('yarım kalmış video: açık ileti', await donustur('yarim.mp4', 'x.mp4').then(() => false, e => /yarım/.test(e.message)));
}
if (!process.exitCode) fs.rmSync(k, { recursive: true, force: true }); else console.log(k);
bitir();
