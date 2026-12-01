// Toy RSA: the real math, with primes small enough to read. A real 2048-bit key uses
// two primes about 300 digits long each. Numbers stay under 2^53, so plain numbers are exact.

export function modPow(base: number, exp: number, mod: number) {
  let result = 1;
  let b = base % mod;
  let e = exp;
  while (e > 0) {
    if (e & 1) result = (result * b) % mod;
    b = (b * b) % mod;
    e = Math.floor(e / 2);
  }
  return result;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

// Extended Euclid: the d with (e * d) % m === 1.
export function modInverse(e: number, m: number) {
  let [oldR, r] = [e, m];
  let [oldS, s] = [1, 0];
  while (r) {
    const q = Math.floor(oldR / r);
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  return ((oldS % m) + m) % m;
}

export const PRIMES = [17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127];

export type Keys = { p: number; q: number; n: number; phi: number; e: number; d: number };

// e is 17 when it shares no factor with phi (like 65537 in real keys), else the next small prime that fits.
export function makeKeys(p: number, q: number): Keys {
  const n = p * q;
  const phi = (p - 1) * (q - 1);
  const e = [17, 3, 5, 7, 11, 13, 19, 23, 29, 31, 37].find((x) => x < phi && gcd(x, phi) === 1)!;
  return { p, q, n, phi, e, d: modInverse(e, phi) };
}

// The classic textbook pair: n = 3233, e = 17, d = 2753.
export const DEMO = makeKeys(61, 53);

export const encryptBytes = (bytes: Uint8Array, k: Keys) => [...bytes].map((m) => modPow(m, k.e, k.n));
export const decryptBytes = (cipher: number[], k: Keys) => cipher.map((c) => modPow(c, k.d, k.n));

// Eve's attack on a toy key: try every number from 2 up to the square root of n.
export function crack(n: number) {
  let tries = 0;
  for (let f = 2; f * f <= n; f++) {
    tries++;
    if (n % f === 0) return { p: f, q: n / f, tries };
  }
  return null;
}
