import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ABECE = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const YEREL = /^(localhost|127\.0\.0\.1):([1-9]\d{0,4})$/, ALAN = /^(?=.{1,100}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;

const taban32 = (b: Uint8Array): string => (Array.from(b, x => x.toString(2).padStart(8, '0')).join('').match(/.{1,5}/g) ?? []).map(x => ABECE[parseInt(x.padEnd(5, '0'), 2)]).join('');
export const yerelMi = (ad: string): boolean => Number(YEREL.exec(ad)?.[2] ?? 65_536) < 65_536;
export const adGecerli = (ad: string): boolean => yerelMi(ad) || ALAN.test(ad);
export function sunucuKodu(anahtar: Uint8Array, ad: string): string {
  const b = Buffer.concat([Buffer.of(1), anahtar, Buffer.of(ad.length), Buffer.from(ad, 'ascii')]);
  return `RESONAS1 ${taban32(Buffer.concat([b, createHash('sha256').update(b).digest().subarray(0, 4)]))}`;
}

if (import.meta.main) {
  const ad = process.argv[2] ?? '';
  if (process.argv.length !== 3 || !adGecerli(ad)) {
    console.error('Kullanım: npm run kod -- <sunucu adı>\nÖrnek: npm run kod -- oda.ornek.test ya da npm run kod -- localhost:8787');
    process.exit(1);
  }
  const anahtar = randomBytes(32), satir = `KURMA_OZETI=${createHash('sha256').update(anahtar).digest('hex')}`;
  console.log(`${sunucuKodu(anahtar, ad)}\n${satir}`);
  if (yerelMi(ad)) {
    fs.writeFileSync(path.resolve(import.meta.dirname, '../.dev.vars'), `${satir}\n`);
    console.log('.dev.vars yazıldı.');
  }
}
