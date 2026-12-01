// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const app = `// 1. talk to the disk controller yourself
outsb(0x1f0, note, len);         // ring 3: fault //#direct

// 2. ask the kernel to do it
int fd = open("note.txt", O_WRONLY | O_CREAT, 0644);
ssize_t n = write(fd, note, len);                //#call,ret

// inside libc, write() is a thin wrapper
ssize_t write(int fd, const void *buf, size_t len) { //#call
  long ret;
  asm volatile ("syscall"                        //#trap
    : "=a" (ret)                                 //#ret
    : "a" (1), "D" (fd), "S" (buf), "d" (len)    //#regs
    : "rcx", "r11", "memory");
  return ret;                                    //#ret
}`;

export const kern = `// ring 0. sys_call_table[1] points here
long sys_write(unsigned int fd, const char __user *buf, size_t n) { //#trap
  struct file *f = fget(fd);                     //#check
  if (!f) return -EBADF;                         //#check
  if (!(f->f_mode & FMODE_WRITE)) return -EBADF; //#check
  if (!access_ok(buf, n)) return -EFAULT;        //#check
  long ret = vfs_write(f, buf, n, &f->f_pos);    //#driver
  return ret;            // sysret, back to ring 3 //#ret
}`;

export const rings = `int main(void) {
  int sum = a + b;                         //#add
  char *buf = malloc(64);                  //#own
  buf[0] = 'h';                            //#own
  char *k = (char *)0xffffffff81000000;    //#kernel
  char c = *k;             // page fault   //#kernel
  outb(0x42, 0x1f0);       // #GP fault    //#disk
  return 0;
}`;

export const programs = `// music, process A
for (;;) { frame++; play(frame); }       //#runA

// zip, process B
for (;;) { block++; pack(block); }       //#runB

// neither one ever gives the CPU back`;

export const sched = `// the timer interrupts the CPU every 4 ms
void timer_interrupt(void) {                    //#tick
  struct task *prev = current;                  //#tick
  struct task *next = pick_next_task();         //#pick
  save_regs(&prev->regs);  // pc, sp, rbx, ...  //#save
  load_regs(&next->regs);                       //#load
  current = next;                               //#load
  iret();                  // back to ring 3     //#resume
}`;

export const permApp = `int fd = open(path, flags);   // O_RDONLY or O_WRONLY //#open
if (fd == -1) {                                       //#fail
  perror(path);              // Permission denied     //#fail
  return 1;                                           //#fail
}
read(fd, buf, sizeof buf);                            //#ok`;

export const permKern = `// inside open(), before you get an fd
if (uid == 0) return 0;          // root skips the bits //#root
if (uid == inode->uid) bits = mode >> 6;    // owner    //#owner
else if (in_group(inode->gid)) bits = mode >> 3; // group //#group
else bits = mode;                           // other    //#other
if ((bits & want) != want) return -EACCES;              //#deny
return 0;                                               //#allow`;
