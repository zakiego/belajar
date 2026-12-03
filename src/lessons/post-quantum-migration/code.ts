// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { MigrationCopy } from "./copy";

export const samples = (c: MigrationCopy["code"]) => {

const plan = `// ${c.inventory}
const inventory = scan(everySystem);                            //#inventory

// ${c.flagged}
const flagged = ["DSA", "EdDSA", "old DH groups", "pairings"];  //#replace
const allowedCurves = ["P-384", "P-521"];                       //#replace
// ${c.stopgap}
const stopgap = ["RSA 3072", "P-384", "RSA 2048"];              //#stopgap
// ${c.target}
const target = ["ML-KEM", "ML-DSA", "X25519MLKEM768"];          //#keep

for (const alg of inventory) {                                  //#inventory
  if (target.includes(alg)) keep(alg);                          //#keep
  else if (stopgap.includes(alg)) planTheMove(alg);             //#stopgap
  else replaceNow(alg);                                         //#replace
}`;

  return { plan };
};
