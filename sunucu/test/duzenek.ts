import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { DosyaBaslatYaniti, DosyaBitirYaniti, OdaDosyaTuru, OdaGorunumu, OdaHatasi, SunucuIletisi } from '../../src/ortak/oda.ts';

export const PARCA_DUZ = 8_388_592;
export const kok = path.resolve(import.meta.dirname, '..');
export const kimlik = (): string => randomBytes(16).toString('hex');
export const ozet = (onaltilik: string): string => createHash('sha256').update(Buffer.from(onaltilik, 'hex')).digest('hex');
export const kutu = (boy = 40): string => randomBytes(boy).toString('base64');
export const bekle = (ms: number): Promise<void> => new Promise(c => setTimeout(c, ms));
export async function olana<T>(f: () => Promise<T | false | null | undefined> | T | false | null | undefined, ms = 30_000): Promise<T> {
  for (const son = Date.now() + ms; ;) {
    const v = await f();
    if (v) return v;
    if (Date.now() > son) throw new Error('Beklenen olmadı.');
    await bekle(50);
  }
}
async function bosKapi(): Promise<number> {
  const s = net.createServer().listen(0, '127.0.0.1');
  await once(s, 'listening');
  const { port } = s.address() as net.AddressInfo;
  s.close();
  await once(s, 'close');
  return port;
}

export class Sunucu {
  readonly kurma = randomBytes(32).toString('hex');
  readonly klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-oda-'));
  gunluk = '';
  adres = '';
  private surec: ChildProcess | null = null;
  constructor(readonly giris: string | null = null) {}

  async ac(): Promise<this> {
    const kapi = await bosKapi(), denetci = await bosKapi();
    const surec = spawn(process.execPath, [path.join(kok, 'betik/yerel.mjs'), ...(this.giris ? [this.giris] : []), '--port', String(kapi), '--inspector-port', String(denetci),
      '--persist-to', this.klasor, '--var', `KURMA_OZETI:${ozet(this.kurma)}`], { cwd: kok, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
    this.surec = surec;
    let bu = '';
    for (const a of [surec.stdout, surec.stderr]) a.on('data', (b: Buffer) => { bu += b; this.gunluk += b; });
    await olana(() => { if (surec.exitCode !== null) throw new Error(bu); return bu.includes('Ready on'); }, 60_000);
    this.adres = `127.0.0.1:${kapi}`;
    return this;
  }
  async oldur(): Promise<void> {
    const s = this.surec;
    this.surec = null;
    if (!s?.pid || s.exitCode !== null) return;
    const bitti = once(s, 'close');
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(s.pid), '/T', '/F'], { windowsHide: true });
    else process.kill(-s.pid, 'SIGKILL');
    await bitti;
  }
  async kapat(): Promise<void> { await this.oldur(); fs.rmSync(this.klasor, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); }
  async sinama<T = unknown>(oda: string, is: string, v: string | number = ''): Promise<T> {
    const y = await fetch(`http://${this.adres}/sinama/${oda}/${is}/${v}`);
    if (!y.ok) throw new Error(`${is}: ${y.status}`);
    return await y.json() as T;
  }
}

export interface Yanit<T> { durum: number; veri: T; basliklar: Headers }
let sayac = 0;
const yeniIp = (): string => { sayac++; return `10.${sayac >> 16 & 255}.${sayac >> 8 & 255}.${sayac & 255}`; };

export class Kisi {
  readonly uye = kimlik();
  readonly anahtar = randomBytes(32).toString('hex');
  readonly kunye = kutu();
  readonly ip = yeniIp();
  constructor(readonly s: Sunucu, readonly oda: string) {}
  get yetki(): string { return `Resona ${this.uye}.${this.anahtar}`; }

  async iste<T = OdaHatasi>(yontem: string, yol: string, govde?: unknown, ek: Record<string, string> = {}): Promise<Yanit<T>> {
    const y = await fetch(`http://${this.s.adres}/v1/oda/${this.oda}${yol}`, {
      method: yontem, headers: { 'Resona-Protokol': '1', Authorization: this.yetki, 'CF-Connecting-IP': this.ip, ...ek },
      ...(govde === undefined ? {} : { body: govde instanceof Uint8Array ? new Uint8Array(govde) : typeof govde === 'string' ? govde : JSON.stringify(govde) }),
    });
    return { durum: y.status, veri: await y.json() as T, basliklar: y.headers };
  }
  kur<T = OdaGorunumu>(katilma: string, ek: object = {}): Promise<Yanit<T>> {
    return this.iste<T>('POST', '', { uye: this.uye, anahtarOzeti: ozet(this.anahtar), katilmaOzeti: ozet(katilma), kunye: this.kunye, ...ek }, { Authorization: `ResonaKur ${this.s.kurma}` });
  }
  katil<T = OdaGorunumu>(katilma: string, ek: object = {}): Promise<Yanit<T>> {
    return this.iste<T>('POST', '/uye', { uye: this.uye, anahtarOzeti: ozet(this.anahtar), katilma, kunye: this.kunye, ...ek });
  }
  gor<T = OdaGorunumu>(sonra?: number): Promise<Yanit<T>> { return this.iste<T>('GET', sonra === undefined ? '' : `?sonra=${sonra}`); }
  baslat<T = DosyaBaslatYaniti>(dosya: string, tur: OdaDosyaTuru, boy: number, ustveri: string): Promise<Yanit<T>> { return this.iste<T>('PUT', `/dosya/${dosya}`, { tur, boy, ustveri }); }
  parca<T = object>(dosya: string, no: number, v: Uint8Array): Promise<Yanit<T>> { return this.iste<T>('PUT', `/dosya/${dosya}/parca/${no}`, v); }
  bitir<T = DosyaBitirYaniti>(dosya: string): Promise<Yanit<T>> { return this.iste<T>('POST', `/dosya/${dosya}/bitir`); }
  alindi<T = object>(dosya: string, sonuc = 'tamam'): Promise<Yanit<T>> { return this.iste<T>('POST', `/dosya/${dosya}/alindi`, { sonuc }); }
  async al(dosya: string, no: number): Promise<{ durum: number; veri: Buffer; basliklar: Headers }> {
    const y = await fetch(`http://${this.s.adres}/v1/oda/${this.oda}/dosya/${dosya}/parca/${no}`, { headers: { 'Resona-Protokol': '1', Authorization: this.yetki, 'CF-Connecting-IP': this.ip } });
    return { durum: y.status, veri: Buffer.from(await y.arrayBuffer()), basliklar: y.headers };
  }
  async gonder(tur: OdaDosyaTuru, boy = 20, dosya = kimlik()): Promise<{ dosya: string; parcalar: Buffer[]; sira: number }> {
    const ustveri = kutu(), parcalar = sifreliParcalar(boy), b = await this.baslat(dosya, tur, boy, ustveri);
    if (b.durum !== 200) throw new Error(JSON.stringify(b.veri));
    for (const [i, p] of parcalar.entries()) { const y = await this.parca(dosya, i + 1, p); if (y.durum !== 200) throw new Error(JSON.stringify(y.veri)); }
    const y = await this.bitir(dosya);
    if (y.durum !== 200) throw new Error(JSON.stringify(y.veri));
    return { dosya, parcalar, sira: y.veri.sira };
  }
  async bag(yokla = true): Promise<Bag> {
    const b = new Bag(this);
    await b.acildi;
    if (yokla) b.soket.send('p');
    return b;
  }
}
export const sifreliParcalar = (boy: number): Buffer[] => {
  const n = Math.ceil(boy / PARCA_DUZ);
  return Array.from({ length: n }, (_, i) => randomBytes(i + 1 < n ? PARCA_DUZ + 16 : boy - i * PARCA_DUZ + 16));
};

export class Bag {
  readonly iletiler: (SunucuIletisi | string)[] = [];
  readonly acildi: Promise<unknown>;
  readonly kapandi: Promise<number>;
  readonly soket: WebSocket;
  constructor(k: Kisi) {
    this.soket = new WebSocket(`ws://${k.s.adres}/v1/oda/${k.oda}/bag`, { headers: { 'Resona-Protokol': '1', Authorization: k.yetki, 'CF-Connecting-IP': k.ip } } as unknown as string[]);
    this.soket.addEventListener('message', e => { this.iletiler.push(e.data === 'o' ? 'o' : JSON.parse(e.data as string) as SunucuIletisi); });
    this.kapandi = new Promise(c => this.soket.addEventListener('close', e => c(e.code)));
    this.acildi = new Promise((c, r) => { this.soket.addEventListener('open', c); this.soket.addEventListener('close', e => r(new Error(`kapandı ${e.code}`))); });
    this.acildi.catch(() => {});
  }
  durum(v: string): void { this.soket.send(JSON.stringify({ t: 'durum', durum: v })); }
  gelen(f: (i: SunucuIletisi) => boolean): Promise<SunucuIletisi> { return olana(() => this.iletiler.find((i): i is SunucuIletisi => typeof i !== 'string' && f(i))); }
  async kapat(): Promise<void> { this.soket.close(); await this.kapandi; }
}
export async function odaKur(s: Sunucu, oyuncu = 1): Promise<{ yonetmen: Kisi; oyuncular: Kisi[]; katilma: string; oda: string }> {
  const oda = kimlik(), katilma = kimlik(), yonetmen = new Kisi(s, oda), oyuncular = Array.from({ length: oyuncu }, () => new Kisi(s, oda));
  if ((await yonetmen.kur(katilma)).durum !== 200) throw new Error('Oda kurulamadı.');
  for (const o of oyuncular) if ((await o.katil(katilma)).durum !== 200) throw new Error('Katılınamadı.');
  return { yonetmen, oyuncular, katilma, oda };
}
