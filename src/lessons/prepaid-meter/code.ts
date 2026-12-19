// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { PrepaidMeterCopy } from "./copy";

export const samples = (c: PrepaidMeterCopy["code"]) => {

const vend = `function sellToken(meterNo, kwh) {
  const fields = {                                    //#fields
    cls: 0, sub: 0, rnd: random(4),                   //#fields
    tid: minutesSince(BASE_DATE),                     //#fields
    amount: kwh * 10,                                 //#fields
  };                                                  //#fields
  const data = pack(fields);                          //#crc
  const block = (data << 16n) | crc16(data);          //#crc
  const key = decoderKey(VENDING_KEY, meterNo);       //#encrypt
  const cipher = encrypt(block, key);                 //#encrypt
  // ${c.twentyDigits}
  return ((0n << 64n) | cipher).toString();           //#digits
}`;

const meter = `// ${c.sameKey}
function enterToken(digits) {
  // ${c.noNetwork}
  const n = BigInt(digits);                           //#parse
  const block = decrypt(n & MASK_64, METER_KEY);      //#decrypt
  const fields = unpack(block);                       //#decrypt
  if (crc16(block >> 16n) !== (block & 0xffffn)) {    //#crc
    return reject("checksum");                        //#crc
  }
  // ${c.replay}
  if (memory.includes(fields.tid)) return reject("used");  //#tid
  // ${c.tooOld}
  if (memory.isFull() && fields.tid < memory.oldest()) {   //#old
    return reject("too old");                         //#old
  }
  memory.add(fields.tid);                             //#credit
  balance += fields.amount / 10;                      //#credit
}`;

  return { vend, meter };
};
