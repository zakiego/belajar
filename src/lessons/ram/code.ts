// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { RamCopy } from "./copy";

export const samples = (c: RamCopy["code"]) => {

const bytes = `char word[] = "hello";  // ${c.landsAt} //#store
// ${c.addsZero} //#end

char *p = word;         // ${c.pHolds} //#ptr
char c = p[1];          // ${c.sameAs} //#read`;

const cache = `char *a = malloc(1 << 20);  // ${c.noCache}

char x = a[0];  // ${c.miss} //#miss
                // ${c.ramSends} //#line
char y = a[1];  // ${c.hit} //#hit

long sum = 0;
for (int i = 0; i < n; i++)  // ${c.inOrder} //#walk
  sum += a[i];           // ${c.perRead} //#walk
for (int i = 0; i < n; i++)  // ${c.randomOrder} //#random
  sum += a[rand() % n];  // ${c.almostEvery} //#random`;

const power = `char note[16];
strcpy(note, text);  // ${c.livesInRam} //#write

FILE *f = fopen("note.txt", "w");  //#save
fwrite(note, 1, len, f);            //#save
fclose(f);           // ${c.onDisk} //#save

// ${c.powerOff} //#off

f = fopen("note.txt", "r");        //#load
fread(note, 1, len, f);  // ${c.backInRam} //#load`;

const swap = `// ${c.asksOs}
char *tabs = malloc(3L << 30);  // 3 GB //#open

// ${c.ramFull} //#swapout
// ${c.nobodyUsed} //#swapout

tabs[0] = 1;  // ${c.pageFault} //#fault
              // ${c.fromSsd} //#fault

free(tabs);   // ${c.freeAgain} //#close`;

  return { bytes, cache, power, swap };
};
