import type { Db, Kimlik, Medya, Proje, Renk } from '../ortak/proje.ts';
import { islenmisBelge } from './guzellestir.ts';
import { belgeParcasi, dbDogrusal, panYasasi } from './miks.ts';

export interface SesxYolu { mutlak: string; goreli: string }
export interface SesxSonucu { metin: string; klip: number; notlar: string[] }

const ANA = 10000, DUZENLE = '<editParameter parameterIndex="0" slotIndex="4294967280"/>';
export const sesxMetni = (s: string): string => s.toWellFormed().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/[\r\n\t]+/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const m = sesxMetni, sayi = (x: number): string => String(Number(x.toFixed(9)));

export function renkTonu(r: Renk | null): number {
  const x = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(r ?? '');
  if (!x) return -1;
  const [k, y, a] = [x[1]!, x[2]!, x[3]!].map(v => parseInt(v, 16)) as [number, number, number], ust = Math.max(k, y, a), f = ust - Math.min(k, y, a);
  return f === 0 ? -1 : Math.round((ust === k ? ((y - a) / f + 6) % 6 : ust === y ? (a - k) / f + 2 : (k - y) / f + 4) * 60) % 360;
}
const kazanc = (id: string, d: number): string => `<component componentID="Audition.Fader" id="${id}" name="volume" powered="true"><parameter index="0" name="volume" parameterValue="1"/><parameter index="1" name="static gain" parameterValue="${sayi(d)}"/></component>`;
const fader = (d: number): string => `<component componentID="Audition.Fader" id="trackFader" name="volume" powered="true"><parameter index="0" name="volume" parameterValue="${sayi(d)}"/><parameter index="1" name="static gain" parameterValue="1"/></component>`;
const sus = (id: string, s: boolean): string => `<component componentID="Audition.Mute" id="${id}" name="Mute" powered="true"><parameter index="0" parameterValue="0"/><parameter index="1" name="mute" parameterValue="${s ? 1 : 0}"/></component>`;
const pan = (id: string, p: number): string => `<component componentID="Audition.StereoPanner" id="${id}" name="StereoPanner" powered="true"><parameter index="0" name="Pan" parameterValue="${sayi(p * 100)}"/></component>`;
const gecis = (ad: 'fadeIn' | 'fadeOut', bas: number, son: number): string => `<${ad} crossFadeLinkType="linkedAsymmetric" endPoint="${son}" shape="0" startPoint="${bas}" type="cosine"/>`;
interface KlipYeri { id: number; dosya: number; ad: string; bas: number; uzunluk: number; kaynak: number; sira: number; ton: number }
const klipOz = (k: KlipYeri): string => `endPoint="${k.bas + k.uzunluk}" fileID="${k.dosya}" hue="${k.ton}" id="${k.id}" lockedInTime="false" name="${m(k.ad)}" offline="false" select="false" sourceInPoint="${k.kaynak}" sourceOutPoint="${k.kaynak + k.uzunluk}" startPoint="${k.bas}" zOrder="${k.sira}"`;
const serit = (kanal: 'ses' | 'ana', solo: boolean, icerik: string): string => `<trackAudioParameters audioChannelType="stereo" automationMode="1" monitoring="false" recordArmed="false" solo="${solo}" soloSafe="${kanal === 'ana'}"><trackOutput outputID="${kanal === 'ana' ? 1 : ANA}" type="${kanal === 'ana' ? 'hardwareOutput' : 'trackID'}"/><trackInput inputID="-1"/>${icerik}</trackAudioParameters>`;

function isaretler(p: Proje): string {
  const adlar = new Map(p.karakterler.map(k => [k.id, k.ad])), l = [
    ...p.replikler.map(r => ({ bas: r.giris, uzunluk: r.cikis - r.giris, ad: `${adlar.get(r.karakter) ? `${adlar.get(r.karakter)}: ` : ''}${r.metin}`, id: r.id })),
    ...p.isaretler.map(x => ({ bas: x.konum, uzunluk: x.uzunluk, ad: x.ad || x.not || 'İşaret', id: x.id })),
  ].sort((a, b) => a.bas - b.bas);
  if (!l.length) return '';
  const li = l.map(x => `<rdf:li rdf:parseType="Resource"><xmpDM:startTime>${x.bas}</xmpDM:startTime><xmpDM:duration>${x.uzunluk}</xmpDM:duration><xmpDM:name>${m([...x.ad].slice(0, 80).join(''))}</xmpDM:name><xmpDM:cuePointParams><rdf:Seq><rdf:li rdf:parseType="Resource"><xmpDM:key>marker_guid</xmpDM:key><xmpDM:value>xmp:id:${x.id}</xmpDM:value></rdf:li></rdf:Seq></xmpDM:cuePointParams><xmpDM:guid>xmp:id:${x.id}</xmpDM:guid></rdf:li>`).join('');
  return `<xmpMetadata><![CDATA[<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmpDM="http://ns.adobe.com/xmp/1.0/DynamicMedia/"><xmpDM:Tracks><rdf:Bag><rdf:li rdf:parseType="Resource"><xmpDM:trackName>CuePoint Markers</xmpDM:trackName><xmpDM:trackType>Cue</xmpDM:trackType><xmpDM:frameRate>f${p.oran}</xmpDM:frameRate><xmpDM:markers><rdf:Seq>${li}</rdf:Seq></xmpDM:markers></rdf:li></rdf:Bag></xmpDM:Tracks></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>]]></xmpMetadata>`;
}

export function sesxYaz(p: Proje, ad: string, yolu: (x: Medya) => SesxYolu | null): SesxSonucu {
  const belgeler = new Map(p.belgeler.map(b => [b.id, b])), medyalar = new Map(p.medya.map(x => [x.id, x])), buslar = new Map(p.buslar.map(b => [b.id, b])), dosyalar = new Map<Kimlik, { id: number; yol: SesxYolu; tur: Medya['tur'] } | null>();
  const dosya = (x: Medya | undefined): number | null => {
    if (!x) return null;
    let d = dosyalar.get(x.id);
    if (d === undefined) { const yol = yolu(x); d = yol && { id: dosyalar.size, yol, tur: x.tur }; dosyalar.set(x.id, d); }
    return d?.id ?? null;
  };
  let klip = 0, eksik = 0, ters = 0, stereo = 0, uzunluk: number = p.oran;
  const izler = p.izler.map((z, no) => {
    const yer = panYasasi(z.pan, p.panYasasi);
    let d = dbDogrusal(z.kazanc), sustur = z.sustur, t = z.fazTers;
    for (let b = buslar.get(z.cikis), n = 0; b && n < 32; b = buslar.get(b.cikis), n++) { d *= dbDogrusal(b.kazanc); sustur ||= b.sustur; t = t !== b.fazTers; }
    const l = p.klipler.map((k, sira) => ({ k, sira })).filter(x => x.k.iz === z.id && x.k.uzunluk > 0).sort((a, b) => a.k.kat - b.k.kat || a.sira - b.sira);
    const klipler = l.flatMap(({ k }, sira) => {
      const ham = k.kaynak.tur === 'belge' ? belgeler.get(k.kaynak.belge) : undefined;
      for (const b of [islenmisBelge(k, belgeler), ham]) {
        const c = b && belgeParcasi(b), x = c ? medyalar.get(c.medya) : undefined, id = c && x?.ses?.oran === c.oran ? dosya(x) : null;
        if (!b || !c || id === null) continue;
        const dengele = b.kanallar.length > 1 ? 1 / yer.mono : 1;
        klip++; if (k.fazTers !== t) ters++; if (dengele !== 1) stereo++;
        const uz = Math.round(k.uzunluk), bas = Math.round(k.bas), gf = Math.min(uz, Math.round(k.girisFade?.uzunluk ?? 0)), cf = Math.min(uz, Math.round(k.cikisFade?.uzunluk ?? 0)), kaynak = Math.max(0, Math.round(k.icerikBas + c.bas * p.oran / c.oran));
        uzunluk = Math.max(uzunluk, bas + uz);
        return [{ bas, xml: `<audioClip clipAutoCrossfade="true" crossFadeHeadClipID="-1" crossFadeTailClipID="-1" looped="false" ${klipOz({ id: sira, dosya: id, ad: k.ad || x!.ad, bas, uzunluk: uz, kaynak, sira, ton: renkTonu(k.renk) })}>${kazanc('clipGain', dbDogrusal(k.kazanc) * dengele)}${sus('clipMute', k.sustur)}${pan('clipPan', k.pan)}${gecis('fadeIn', 0, gf)}${gecis('fadeOut', uz - cf, uz)}${DUZENLE}<channelMap>${b.kanallar.map((_, i) => `<channel index="${i}" sourceIndex="${i}"/>`).join('')}</channelMap></audioClip>` }];
      }
      eksik++;
      return [];
    }).sort((a, b) => a.bas - b.bas).map(x => x.xml).join('\n');
    return `<audioTrack automationLaneOpenState="false" id="${ANA + 1 + no}" index="${no + 1}" select="false" visible="true"><trackParameters trackHeight="134" trackHue="${renkTonu(z.renk)}"><name>${m(z.ad)}</name></trackParameters>${serit('ses', z.solo, fader(d) + sus('trackMute', sustur) + pan('trackPan', yer.denge))}${DUZENLE}\n${klipler}</audioTrack>`;
  });
  const v = p.videolar.find(x => x.goster) ?? p.videolar[0], vm = v && medyalar.get(v.medya), vid = v ? dosya(vm) : null, hiz = vm?.video?.hiz ?? { pay: 25, payda: 1 };
  if (v) uzunluk = Math.max(uzunluk, v.bas + v.uzunluk);
  const video = v && vm?.video && vid !== null ? `<videoTrack id="0" select="false"><trackParameters trackHeight="134" trackHue="-1"><name>Video</name></trackParameters><videoClip ${klipOz({ id: 0, dosya: vid, ad: vm.ad, bas: Math.round(v.bas), uzunluk: Math.round(v.uzunluk), kaynak: Math.round(v.ilkKare * hiz.payda / hiz.pay * p.oran), sira: 0, ton: -1 })}><videoFormat fieldType="0" height="${vm.video.boy}" parDenominator="1" parNumerator="1" pixelType="0" sampleSize="${hiz.payda}" timeScale="${hiz.pay}" width="${vm.video.en}"/></videoClip></videoTrack>\n` : '';
  const ana = `<masterTrack automationLaneOpenState="false" id="${ANA}" index="${p.izler.length + 1}" select="true" visible="true"><trackParameters trackHeight="134" trackHue="-1"><name>${m(p.master.ad || 'Ana')}</name></trackParameters>${serit('ana', false, fader(dbDogrusal(p.master.kazanc)) + sus('trackMute', p.master.sustur) + pan('trackPan', p.master.pan))}${DUZENLE}</masterTrack>`;
  const durum = `<sessionState ctiPosition="0" smpteStart="0"><selectionState selectionDuration="0" selectionStart="0"/><viewState horizontalViewDuration="${uzunluk}" horizontalViewStart="0" trackControlsWidth="224" verticalScrollOffset="0"/><mixingOptionState defaultPanModeLogarithmic="false" panPower="${p.panYasasi}"/></sessionState>`;
  const liste = [...dosyalar.values()].flatMap(d => d ? [`<file absolutePath="${m(d.yol.mutlak)}" id="${d.id}" mediaHandler="${d.tur === 'video' ? 'ImporterHost' : 'AmioWav'}" relativePath="${m(d.yol.goreli)}"/>`] : []).join('\n');
  const metin = `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>\n<!DOCTYPE sesx>\n<sesx version="1.0">\n<session appVersion="5.0" audioChannelType="stereo" bitDepth="32" duration="${uzunluk}" sampleRate="${p.oran}">\n<name>${m(ad)}</name>\n<tracks>\n${video}${izler.join('\n')}\n${ana}\n</tracks>\n${durum}\n${isaretler(p)}<clipGroups/>\n</session>\n<files>\n${liste}\n</files>\n</sesx>\n`;
  return { metin, klip, notlar: sesxNotlari(p, eksik, ters, stereo) };
}

const ses = (d: Db): boolean => d !== '-inf';
function sesxNotlari(p: Proje, eksik: number, ters: number, stereo: number): string[] {
  const c: string[] = [], efektli = p.izler.filter(z => ses(z.kazanc) && z.efektler.some(e => e.acik)).map(z => `“${z.ad}”`);
  if (eksik) c.push(`${eksik} klip taşınamadı, ses dosyası bulunamıyor.`);
  if (efektli.length) c.push(`İz efektleri taşınmaz: ${efektli.slice(0, 3).join(', ')}${efektli.length > 3 ? ` ve ${efektli.length - 3} iz daha` : ''}. Efektli hâlini “İzleri ayır” ile alırsın.`);
  if (p.master.efektler.some(e => e.acik)) c.push('Ana mikse koyduğun efekt taşınmaz.');
  if (ters) c.push(`${ters} klipte faz çevirme taşınmaz.`);
  if (stereo) c.push('Stereo kliplerin düzeyi Audition’da 3 dB yüksek yazar. O programın stereo sesi kısmasını karşılar, duyduğun aynıdır.');
  return c;
}
