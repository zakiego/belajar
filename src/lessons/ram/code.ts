// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const bytes = `char word[] = "hello";  // say it lands at 0x1000 //#store
// C adds a 0 byte after the last letter //#end

char *p = word;         // p holds 0x1000 //#ptr
char c = p[1];          // same as *(p + 1) //#read`;

export const cache = `char *a = malloc(1 << 20);  // 1 MB, in no cache yet

char x = a[0];  // miss: L1, L2, then RAM //#miss
                // RAM sends a[0] to a[63] //#line
char y = a[1];  // hit: same line, in L1 //#hit

long sum = 0;
for (int i = 0; i < n; i++)  // in order //#walk
  sum += a[i];           // 1 miss per 64 reads //#walk
for (int i = 0; i < n; i++)  // random order //#random
  sum += a[rand() % n];  // almost every read misses //#random`;

export const power =`char note[16];
strcpy(note, text);  // lives in RAM //#write

FILE *f = fopen("note.txt", "w");  //#save
fwrite(note, 1, len, f);            //#save
fclose(f);           // now it's on the disk //#save

// power off: every bit in RAM is gone //#off

f = fopen("note.txt", "r");        //#load
fread(note, 1, len, f);  // back in RAM //#load`;

export const swap = `// each app asks the OS for memory
char *tabs = malloc(3L << 30);  // 3 GB //#open

// RAM is full, so the OS moves pages //#swapout
// nobody used lately to swap on disk //#swapout

tabs[0] = 1;  // that page is on disk: page fault //#fault
              // ~100 µs from the SSD, not ~100 ns //#fault

free(tabs);   // the memory is free again //#close`;
