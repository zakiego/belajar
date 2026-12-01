// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CpuCacheCopy } from "./copy";

export const samples = (c: CpuCacheCopy["code"]) => {

const app = `int *a = data;    // ${c.sayAt} //#load
int x = a[0];     // ${c.missRam} //#load,split,look,miss,fill
int y = a[1];     // ${c.sameLine} //#hit`;

const lookup = `// ${c.everyLoad}
uint32_t offset = addr & 63;          //#split,hit
uint32_t set    = (addr >> 6) & 63;   //#split,hit
uint32_t tag    = addr >> 12;         //#split,hit
for (int w = 0; w < 8; w++)           //#look,hit
  if (l1[set][w].tag == tag)          //#look,hit
    return l1[set][w].data[offset]; // ${c.l1Hit} //#hit
line = next_level(addr); // ${c.goesOut} //#miss
w = least_recently_used(l1[set]);     //#fill
l1[set][w] = line;   // ${c.evicts} //#fill
return line.data[offset];             //#fill`;

const chase = `// ${c.oneRead}
for (size_t i = 0; i < lines; i++)                //#chase
  next[order[i]] = order[(i + 1) % lines];        //#chase

size_t p = order[0];
for (long k = 0; k < reads; k++)
  p = next[p];   // ${c.waits} //#chase

// ${c.fitsL1} //#l1
// ${c.fitsL2} //#l2
// ${c.fitsL3} //#l3
// ${c.ram} //#ram`;

const walk = `int m[N][N];  // ${c.storedRows}
long sum = 0;

for (int i = 0; i < N; i++)                 //#rows
  for (int j = 0; j < N; j++)               //#rows
    sum += m[i][j];  // ${c.nextInt} //#rows

for (int j = 0; j < N; j++)                 //#cols
  for (int i = 0; i < N; i++)               //#cols
    sum += m[i][j];  // ${c.nAway} //#cols`;

  return { app, lookup, chase, walk };
};
