import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => { const b = randomBytes(20); let bits = '', out = ''; for (const x of b) bits += x.toString(2).padStart(8, '0'); for (let i = 0; i < bits.length; i += 5) out += A[parseInt(bits.slice(i, i + 5), 2)]; return out; };
const decode = (s: string) => { let bits = ''; for (const c of s.replace(/=+$/, '')) bits += A.indexOf(c).toString(2).padStart(5, '0'); const out: number[] = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); };
export const stepNow = (t = Date.now()) => Math.floor(t / 30_000);
export function code(secret: string, step: number) {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', decode(secret)).update(c).digest(); const o = h[19] & 15;
  return String(((h[o] & 0x7f) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1_000_000).padStart(6, '0');
}
/** Verifica con ventana ±1 paso. Devuelve el paso aceptado (para anti-replay) o null. */
export function verify(secret: string, input: string, lastStep?: number | null, t = Date.now()): number | null {
  const given = Buffer.from(input.replace(/\s/g, '')); const n = stepNow(t);
  for (const st of [n, n - 1, n + 1]) { const want = Buffer.from(code(secret, st)); if (want.length === given.length && timingSafeEqual(want, given)) return lastStep != null && st <= lastStep ? null : st; }
  return null;
}
export const otpauthUrl = (email: string, secret: string) => `otpauth://totp/HI%20DOC!:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent('HI DOC!')}&digits=6&period=30`;
