// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { VirtualMemoryCopy } from "./copy";

export const samples = (c: VirtualMemoryCopy["code"]) => {

const translate = `// ${c.everyLoad}
uint64_t translate(uint64_t va) {
  uint64_t vpn = va >> 12;     // ${c.pageNumber} //#split
  uint64_t off = va & 0xfff;   // ${c.offset} //#split
  pte_t *e = tlb_lookup(vpn);                   //#tlb,hit
  if (!e) {                                     //#tlb
    e = &page_table[vpn];      // ${c.walk} //#walk
    if (!e->present) page_fault(va);            //#walk
    tlb_insert(vpn, e);                         //#phys
  }
  return (e->frame << 12) | off;                //#phys,hit
}`;

const mmu = `// ${c.hardware}
pte_t *e = walk(current->page_table, va >> 12);  //#lookup
if (!e || !e->present) page_fault(va);           //#unmapped,notpresent
if (write && !e->writable) page_fault(va);       //#prot
return (e->frame << 12) | (va & 0xfff);          //#ok`;

const fault = `// ${c.kernel}
void page_fault(uint64_t va) {
  struct vma *v = find_vma(current->mm, va);     //#unmapped,notpresent,prot
  if (!v) return force_sig(SIGSEGV);             //#unmapped
  if (write && !(v->flags & VM_WRITE))           //#prot
    return force_sig(SIGSEGV);                   //#prot
  uint64_t frame = alloc_frame();                //#notpresent
  read_from_disk(v, va, frame);                  //#notpresent
  set_pte(va, frame); // ${c.retry} //#notpresent
}`;

const lazy = `char *buf = malloc(64 << 20);  // ${c.noRam} //#malloc

for (size_t i = 0; i < n; i++)      //#touch
  buf[i] = 1;  // ${c.firstWrite} //#touch
               // ${c.zeroed} //#touch`;

  return { translate, mmu, fault, lazy };
};
