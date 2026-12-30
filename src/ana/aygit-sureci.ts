import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { AygitKomut, AygitOlay } from '../ortak/sozlesme.ts';
import { yetis } from './yetis.ts';

export type Yanit = Extract<AygitOlay, { t: 'yanit' }>;
type NosuzKomut = AygitKomut extends infer K ? K extends { no: number } ? Omit<K, 'no'> : never : never;
const EN_COK_CERCEVE = 64 * 1024;

export function cerceveYaz(o: unknown): Buffer {
  const g = Buffer.from(JSON.stringify(o), 'utf8');
  if (g.length > EN_COK_CERCEVE) throw new Error('çerçeve çok büyük');
  const b = Buffer.allocUnsafe(4 + g.length);
  b.writeUInt32LE(g.length, 0); g.copy(b, 4);
  return b;
}
export function cerceveOkuyucu(f: (o: unknown) => void): (d: Buffer) => void {
  let b: Buffer = Buffer.alloc(0);
  return d => {
    b = b.length ? Buffer.concat([b, d]) : d;
    while (b.length >= 4) {
      const n = b.readUInt32LE(0);
      if (!n || n > EN_COK_CERCEVE) throw new Error('bozuk çerçeve');
      if (b.length < 4 + n) break;
      const o: unknown = JSON.parse(b.toString('utf8', 4, 4 + n));
      b = b.subarray(4 + n);
      f(o);
    }
  };
}

export class AygitSureci {
  private s: ChildProcessWithoutNullStreams; private no = 0;
  private bekleyen = new Map<number, { c: (y: Yanit) => void; z: NodeJS.Timeout }>();
  bitti = false; private kapaniyor = false; private olduruldu = false;
  readonly cikis: Promise<void>;
  constructor(exe: string, arg: string[], olay: (o: AygitOlay) => void, oldu: (kod: number | null) => void, ortam: NodeJS.ProcessEnv = process.env) {
    this.s = spawn(exe, arg, { detached: true, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: ortam });
    const oku = cerceveOkuyucu(o => {
      const x = o as AygitOlay;
      if (x.t === 'yanit') { const b = this.bekleyen.get(x.no); if (b) { this.bekleyen.delete(x.no); clearTimeout(b.z); b.c(x); } }
      else olay(x);
    });
    this.s.stdout.on('data', (d: Buffer) => { try { oku(d); } catch (e) { console.error('Aygıt süreci anlaşılmayan veri yolladı:', e); this.s.stdin.end(); this.son(null); } });
    this.s.stderr.on('data', (d: Buffer) => console.error('[aygıt]', d.toString('utf8').trimEnd()));
    this.s.stdin.on('error', () => {});
    let cik!: () => void;
    this.cikis = new Promise(c => { cik = c; });
    this.son = kod => {
      if (this.bitti) return;
      this.bitti = true;
      for (const [no, b] of this.bekleyen) { clearTimeout(b.z); b.c({ t: 'yanit', no, tamam: false, kod: this.kapaniyor && !this.olduruldu ? 'kapaniyor' : 'surecOldu', ileti: 'Ses aygıtı süreci durdu.' }); }
      this.bekleyen.clear();
      oldu(kod); cik();
    };
    this.s.on('error', e => { console.error('Aygıt süreci başlatılamadı:', e.message); this.son(null); });
    this.s.on('exit', kod => this.son(kod));
  }
  private son: (kod: number | null) => void = () => {};
  get pid(): number | undefined { return this.s.pid; }

  komut(k: NosuzKomut, zamanAsimi = 10000): Promise<Yanit> {
    const no = ++this.no;
    if (this.bitti) return Promise.resolve({ t: 'yanit', no, tamam: false, kod: 'surecOldu', ileti: 'Ses aygıtı süreci çalışmıyor.' });
    return new Promise(c => {
      const z = setTimeout(() => { this.bekleyen.delete(no); c({ t: 'yanit', no, tamam: false, kod: 'zamanAsimi', ileti: 'Ses aygıtı yanıt vermedi.' }); }, zamanAsimi);
      this.bekleyen.set(no, { c, z });
      this.s.stdin.write(cerceveYaz({ no, ...k }));
    });
  }
  async kapat(ms = 3000): Promise<void> {
    if (this.bitti) return;
    this.kapaniyor = true;
    void this.komut({ k: 'kapat' }, ms);
    if (await yetis(this.cikis, ms)) return;
    this.s.stdin.end();
    if (await yetis(this.cikis, 1500)) return;
    console.error('Aygıt süreci kapanmadı, durduruldu.');
    this.olduruldu = true; this.s.kill();
    if (!await yetis(this.cikis, 1000)) this.son(null);
  }
}
