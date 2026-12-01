// The real process tree that `for (i = 0; i < n; i++) fork();` builds. No DOM here.

export type Proc = { pid: number; ppid: number | null; born: number; kids: Proc[] };

// On every pass, each process alive at the start of the pass forks one child.
// The child starts at i + 1, so it forks on the later passes too. PIDs go in creation order.
export function forkLoop(n: number, firstPid = 500) {
  const root: Proc = { pid: firstPid, ppid: null, born: -1, kids: [] };
  const all = [root];
  let next = firstPid + 1;
  for (let i = 0; i < n; i++) {
    for (const p of [...all]) {
      const child: Proc = { pid: next++, ppid: p.pid, born: i, kids: [] };
      p.kids.push(child);
      all.push(child);
    }
  }
  return { root, all };
}

export type TreeLine = { proc: Proc; prefix: string };

// Depth-first, like pstree: each line gets its branch drawing.
export function treeLines(root: Proc): TreeLine[] {
  const out: TreeLine[] = [];
  const walk = (p: Proc, lead: string, last: boolean, top: boolean) => {
    out.push({ proc: p, prefix: top ? "" : lead + (last ? "└─ " : "├─ ") });
    const nextLead = top ? "" : lead + (last ? "   " : "│  ");
    p.kids.forEach((k, j) => walk(k, nextLead, j === p.kids.length - 1, false));
  };
  walk(root, "", true, true);
  return out;
}
