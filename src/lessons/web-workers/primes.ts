// Pure work shared by the page and the worker. No DOM here, so both threads can import it.

// Count the primes below n by trial division: test each odd number against odd divisors
// up to its square root. Slow on purpose, so the demos have real work to hand off.
export function countPrimes(n: number): number {
  let count = n > 2 ? 1 : 0;
  for (let i = 3; i < n; i += 2) {
    let prime = true;
    for (let d = 3; d * d <= i; d += 2) {
      if (i % d === 0) {
        prime = false;
        break;
      }
    }
    if (prime) count++;
  }
  return count;
}

// What the page sends to the worker, and what comes back.
export type ToWorker =
  | { id: number; kind: "primes"; n: number }
  | { id: number; kind: "echo"; buf: ArrayBuffer; transfer: boolean };

export type FromWorker =
  | { id: number; kind: "primes"; count: number; ms: number }
  | { id: number; kind: "echo"; buf: ArrayBuffer };

export const MB = 1024 * 1024;
