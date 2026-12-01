// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
import type { GraphSearchCopy } from "./copy";

export const samples = (c: GraphSearchCopy["code"]) => {

const bfs = `function bfs(graph, start) {
  const queue = [start];                    //#init
  const seen = new Set([start]);            //#init
  // ${c.oneIndex}
  for (let head = 0; head < queue.length; head++) {
    const node = queue[head]; // ${c.fifo}  //#take
    visit(node);                            //#take
    for (const next of graph[node]) {       //#add
      if (seen.has(next)) continue;         //#add
      seen.add(next);                       //#add
      queue.push(next);                     //#add
    }
  }
}`;

const dfs = `function dfs(graph, start) {
  const stack = [start];                    //#init
  const seen = new Set();                   //#init
  while (stack.length) {
    const node = stack.pop(); // ${c.lifo}  //#take,skip
    if (seen.has(node)) continue;           //#skip
    seen.add(node);                         //#take
    visit(node);                            //#take
    // ${c.sameOrder}
    for (const next of [...graph[node]].reverse()) { //#add
      if (!seen.has(next)) stack.push(next);         //#add
    }
  }
}`;

const path = `// ${c.remember}
parent.set(next, node);                           //#search

// ${c.walkBack}
const path = [];                                  //#path
for (let at = goal; at !== undefined; at = parent.get(at)) { //#path
  path.unshift(at);                               //#path
}`;

  return { bfs, dfs, path };
};
