// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { FileSystemsCopy } from "./copy";

export const samples = (c: FileSystemsCopy["code"]) => {

const app = `int fd = open("/home/ana/draft.txt",           //#lookup,create
               O_CREAT | O_WRONLY, 0644);      //#lookup,create
write(fd, text, len);                          //#write,inode
close(fd);

fd = open("/home/ana/draft.txt", O_RDONLY);    //#read
read(fd, buf, sizeof buf);                     //#read`;

const fs = `// ${c.nameNotThere}
struct inode *dir = namei("/home/ana");          //#lookup
if (!dir_find(dir, "draft.txt")) {               //#lookup
  ino = alloc_inode();             // 43         //#create
  dir_add(dir, "draft.txt", ino->num);           //#create
}

// ${c.every16}
for (size_t i = 0; i < len; i += BLOCK) {        //#write
  int b = alloc_block();                         //#write
  disk_write(b, text + i, BLOCK);                //#write
  ino->blocks[ino->nblocks++] = b;               //#inode
}
ino->size = len;                                 //#inode`;

const namei = `struct inode *namei(const char *path) {
  // ${c.rootOrCwd}
  struct inode *ino = path[0] == '/' ? root : cwd;   //#start
  const char *name;
  while ((name = next_part(&path))) {               //#lookup
    if (!S_ISDIR(ino->mode)) return ERR(-ENOTDIR);  //#enotdir
    int num = dir_find(ino, name); // ${c.oneRow} //#lookup
    if (!num) return ERR(-ENOENT);                  //#enoent
    ino = iget(num);                                //#lookup
  }
  return ino;                                       //#found
}`;

const alloc = `function allocate(disk, n) {
  // ${c.firstFit}
  const run = freeRuns(disk).find((r) => r.length >= n); //#fit
  if (run) return run.slice(0, n);                       //#fit
  if (freeCount(disk) < n) throw new Error("ENOSPC");    //#nospace
  // ${c.lowest}
  return freeBlocks(disk).slice(0, n);                   //#split
}

function remove(disk, file) {
  // ${c.stayPut}
  for (const b of file.blocks) disk[b] = null;           //#free
}

function defragment(disk, files) {
  let next = 0;                                          //#defrag
  // ${c.oneRun}
  for (const f of byFirstBlock(files)) {                 //#defrag
    f.blocks = move(disk, f.blocks, next);               //#defrag
    next += f.blocks.length;                             //#defrag
  }
}`;

  return { app, fs, namei, alloc };
};
