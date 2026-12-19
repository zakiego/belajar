// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { MeterKeysCopy } from "./copy";

export const samples = (c: MeterKeysCopy["code"]) => {

const derive = `// ${c.oneKey}
const vendingKey = hsm.key;                       //#vk
function decoderKey(meterNumber) {
  const pan = toBlock(meterNumber);               //#derive
  return encrypt(pan, vendingKey) ^ pan;          //#derive
}
const keyA = decoderKey("45012345678");           //#a
const keyB = decoderKey("45098765432");           //#b`;

const meter = `// ${c.insideMeter}
function enter(digits) {
  const block = decrypt(digits, myKey);           //#decrypt
  if (crc16(block.data) !== block.crc) {          //#crc
    return reject("wrong token");                 //#crc
  }
  if (usedTids.includes(block.tid)) {             //#tid
    return reject("already used");                //#tid
  }
  usedTids.push(block.tid);                       //#ok
  balance += block.kwh;                           //#ok
}`;

const clock = `// ${c.minutes}
const BASE = meter.krn === 2
  ? Date.UTC(2014, 0, 1)                          //#base2
  : Date.UTC(1993, 0, 1);                         //#base1
const tid = Math.floor((now - BASE) / 60000);     //#count
if (tid > 16777215) {                             //#full
  // ${c.noRoom}
  throw new Error("TID rollover");                //#full
}`;

  return { derive, meter, clock };
};
