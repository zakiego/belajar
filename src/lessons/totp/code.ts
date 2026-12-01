// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { TotpCopy } from "./copy";

export const samples = (c: TotpCopy["code"]) => {

const totp = `// ${c.setup}
const secret = crypto.getRandomValues(new Uint8Array(20)); //#secret
showQr(\`otpauth://totp/shop:ana?secret=\${base32(secret)}\`); //#secret

function totp(secret, now = Date.now() / 1000) {
  const T = Math.floor(now / 30);                 //#clock
  const msg = uint64BigEndian(T);                 //#clock
  const mac = hmacSha1(secret, msg); // 20 bytes  //#hmac
  const offset = mac[19] & 0x0f;                  //#truncate
  const bin = ((mac[offset] & 0x7f) << 24)        //#truncate
    | (mac[offset + 1] << 16)                     //#truncate
    | (mac[offset + 2] << 8) | mac[offset + 3];   //#truncate
  return String(bin % 1e6).padStart(6, "0");      //#truncate
}`;

const server = `// ${c.window}
function check(user, code) {
  const T = Math.floor(Date.now() / 1000 / 30);       //#check
  for (const step of [T - 1, T, T + 1]) {             //#check
    if (step <= user.lastStep) continue; // ${c.used}  //#used
    if (totp(user.secret, step * 30) === code) {      //#check
      user.lastStep = step;                           //#match
      return true;                                    //#match
    }
  }
  return false;                                       //#reject
}`;

  return { totp, server };
};
