import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import net from 'node:net';
import { kimlik, Kisi, kutu, odaKur, ozet, sifreliParcalar, Sunucu } from './duzenek.ts';

const GB = 2 ** 30;
let s: Sunucu;
const gizliler: string[] = [];
beforeAll(async () => { s = await new Sunucu().ac(); });
afterAll(async () => { await s.kapat(); });

describe('OS9 sınırlar', () => {
  test('17. üye giremez, biri çıkınca yer açılır', async () => {
    const { yonetmen, oyuncular, katilma, oda } = await odaKur(s, 15), son = new Kisi(s, oda);
    expect(await son.katil(katilma)).toMatchObject({ durum: 409, veri: { kod: 'dolu', tekrar: false } });
    expect((await yonetmen.gor()).veri.uyeler).toHaveLength(16);
    await oyuncular[0]!.iste('DELETE', `/uye/${oyuncular[0]!.uye}`);
    expect((await son.katil(katilma)).durum).toBe(200);
    gizliler.push(oda, katilma, yonetmen.uye, yonetmen.anahtar, son.uye, son.anahtar, son.kunye);
  });
  test('9. açık yükleme bekler', async () => {
    const { oyuncular: [a, b] } = await odaKur(s, 2), dosyalar = Array.from({ length: 8 }, kimlik), [p] = sifreliParcalar(1);
    for (const d of dosyalar) expect((await a!.baslat(d, 'donus', 1, kutu())).durum).toBe(200);
    expect(await a!.baslat(kimlik(), 'donus', 1, kutu())).toMatchObject({ durum: 429, veri: { kod: 'yavas', tekrar: true, bekleSn: 60 } });
    expect((await b!.baslat(kimlik(), 'donus', 1, kutu())).durum).toBe(200);
    await a!.parca(dosyalar[0]!, 1, p!);
    await a!.bitir(dosyalar[0]!);
    expect((await a!.baslat(kimlik(), 'donus', 1, kutu())).durum).toBe(200);
  });
  test('tür sınırları ve oda kotası', async () => {
    const { yonetmen, oyuncular: [a, b, c] } = await odaKur(s, 3);
    for (const [k, tur, boy] of [[yonetmen, 'gidis', 64 * 2 ** 20], [yonetmen, 'video', 6 * GB], [a!, 'donus', GB]] as const) {
      expect(await k.baslat(kimlik(), tur, boy + 1, kutu())).toMatchObject({ durum: 413, veri: { kod: 'buyuk', tekrar: false } });
      expect((await k.baslat(kimlik(), tur, boy, kutu())).durum).toBe(200);
    }
    for (const [k, n] of [[b!, 8], [c!, 4]] as const) for (let i = 0; i < n; i++) expect((await k.baslat(kimlik(), 'donus', GB, kutu())).durum).toBe(200);
    expect(await a!.baslat(kimlik(), 'donus', GB, kutu())).toMatchObject({ durum: 507, veri: { kod: 'kota', tekrar: false } });
    expect((await a!.baslat(kimlik(), 'donus', GB / 2, kutu())).durum).toBe(200);
    expect((await yonetmen.gor()).veri.bayt).toBeLessThanOrEqual(20 * GB);
  });
  test('gövde, künye ve üstveri sınırı', async () => {
    const { yonetmen, katilma, oda } = await odaKur(s, 0), yeni = new Kisi(s, oda);
    expect((await yonetmen.iste('PUT', `/dosya/${kimlik()}`, JSON.stringify({ tur: 'gidis', boy: 1, ustveri: kutu(), dolgu: 'x'.repeat(16_384) }))).durum).toBe(413);
    expect((await yonetmen.baslat(kimlik(), 'gidis', 1, kutu(3075))).durum).toBe(400);
    expect((await yonetmen.baslat(kimlik(), 'gidis', 1, kutu(3072))).durum).toBe(200);
    expect((await yeni.katil(katilma, { kunye: kutu(771) })).durum).toBe(400);
    expect((await yeni.katil(katilma, { kunye: kutu(768) })).durum).toBe(200);
  });
  test('WebSocket kuralları 4004 ile kapatır', async () => {
    const { yonetmen, oyuncular: [a] } = await odaKur(s), izleyen = await yonetmen.bag();
    const kotu: ((b: WebSocket) => void)[] = [
      b => b.send(JSON.stringify({ t: 'durum', durum: kutu(24_579) })), b => b.send('x'.repeat(65_537)), b => b.send('ş'.repeat(32_769)), b => b.send(new Uint8Array([1])),
      b => { for (let i = 0; i < 31; i++) b.send('{"t":"olmayan"}'); },
    ];
    for (const f of kotu) { const b = await a!.bag(); f(b.soket); expect(await b.kapandi).toBe(4004); }
    expect((await yonetmen.gor()).veri.uyeler[1]!.bagli).toBe(false);
    const b = await a!.bag(), enBuyuk = kutu(24_576);
    b.durum(enBuyuk);
    for (const x of ['{', 'null', '{"t":"olmayan"}', '{"t":"durum","durum":"?"}', 'x'.repeat(65_536)]) b.soket.send(x);
    for (let i = 0; i < 40; i++) b.soket.send('p');
    for (let i = 0; i < 24; i++) b.soket.send('{}');
    await izleyen.gelen(i => i.t === 'uye' && i.uye.durum === enBuyuk);
    expect((await a!.gor()).veri.uyeler[1]!.bagli).toBe(true);
    b.soket.send('{}');
    expect(await b.kapandi).toBe(4004);
    await izleyen.kapat();
  });
  test('tek adresin ardındaki 16 kişilik oda bir dakikada kurulur, herkes bir kez yineler', async () => {
    const oda = kimlik(), katilma = kimlik(), [yonetmen, ...oyuncular] = Array.from({ length: 16 }, () => new Kisi(s, oda, '10.200.0.1'));
    for (const _ of [1, 2]) {
      expect((await yonetmen!.kur(katilma)).durum).toBe(200);
      for (const o of oyuncular) expect((await o.katil(katilma)).durum).toBe(200);
    }
    expect((await yonetmen!.gor()).veri.uyeler).toHaveLength(16);
  });
  test('kapanışı yanıtlamayan soketler odayı kapatmaz', async () => {
    const { yonetmen, oyuncular: [a] } = await odaKur(s), hamlar: net.Socket[] = [], [ad, kapi] = s.adres.split(':');
    try {
      for (let i = 0; i < 26; i++) {
        const h = net.connect(Number(kapi), ad);
        hamlar.push(h);
        h.on('error', () => {});
        h.write(`GET /v1/oda/${a!.oda}/bag HTTP/1.1\r\nHost: ${s.adres}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${kutu(16)}\r\nResona-Protokol: 1\r\nAuthorization: ${a!.yetki}\r\nCF-Connecting-IP: ${a!.ip}\r\n\r\n`);
        expect(await new Promise<string>(c => h.once('data', d => c(d.toString('latin1').slice(9, 12))))).toBe('101');
      }
      const bag = await yonetmen.bag();
      expect((await yonetmen.gor()).veri.uyeler.map(u => u.bagli)).toEqual([true, true]);
      expect((await yonetmen.iste('DELETE', `/uye/${a!.uye}`)).durum).toBe(200);
      await bag.kapat();
      await (await yonetmen.bag()).kapat();
    } finally { for (const h of hamlar) h.destroy(); }
  });
  test('hız sınırları', async () => {
    const k = new Kisi(s, kimlik()), kapi: number[] = [], genel: number[] = [];
    await new Promise(c => setTimeout(c, Date.now() % 60_000 > 50_000 ? 60_100 - Date.now() % 60_000 : 0));
    for (let i = 0; i < 42; i++) kapi.push((await k.katil(kimlik())).durum);
    expect([kapi.filter(d => d === 404).length, kapi.filter(d => d === 429).length]).toEqual([40, 2]);
    expect(await k.katil(kimlik())).toMatchObject({ durum: 429, veri: { kod: 'yavas', tekrar: true, bekleSn: 60 } });
    const g = new Kisi(s, kimlik());
    await new Promise(c => setTimeout(c, 10_050 - Date.now() % 10_000));
    for (let i = 0; i < 5; i++) genel.push(...(await Promise.all(Array.from({ length: 24 }, () => g.gor()))).map(y => y.durum));
    expect([genel.filter(d => d === 404).length, genel.filter(d => d === 429).length]).toEqual([100, 20]);
  });
  test('günlükte kimlik ve belirteç yok', async () => {
    const { yonetmen, oyuncular: [a], katilma, oda } = await odaKur(s), d = await a!.gonder('donus');
    await a!.iste('PUT', `/dosya/${kimlik()}`, '{');
    await a!.al(kimlik(), 1);
    gizliler.push(oda, katilma, ozet(katilma), yonetmen.uye, yonetmen.anahtar, ozet(yonetmen.anahtar), a!.uye, a!.anahtar, a!.kunye, a!.ip, d.dosya, s.kurma, ozet(s.kurma));
    const satirlar = s.gunluk.split(/\r?\n/), worker = satirlar.filter(x => !/^\S*\[wrangler:info\]\S* (GET|POST|PUT|DELETE) \/v1\/oda\//.test(x.replace(/\x1b\[[0-9;]*m/g, '')));
    expect(worker.length).toBeLessThan(satirlar.length);
    for (const g of gizliler) expect(worker.filter(x => x.includes(g))).toEqual([]);
    expect(worker.filter(x => /[0-9a-f]{32}/.test(x))).toEqual([]);
  });
});
