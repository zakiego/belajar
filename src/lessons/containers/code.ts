// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { ContainersCopy } from "./copy";

export const samples = (c: ContainersCopy["code"]) => {

const run = `# ${c.roughly}
# ${c.oneFs}
mount -t overlay overlay \\                                  //#fs
  -o lowerdir=l4:l3:l2:l1,upperdir=rw,workdir=tmp /merged   //#fs
# ${c.limits}
mkdir /sys/fs/cgroup/shop                                   //#cg
echo 268435456 > /sys/fs/cgroup/shop/memory.max             //#cg
echo "50000 100000" > /sys/fs/cgroup/shop/cpu.max           //#cg
echo $$ > /sys/fs/cgroup/shop/cgroup.procs                  //#cg
# ${c.isolate}
unshare --pid --uts --net --mount --ipc --fork \\           //#ns
  chroot /merged node /app/server.js                        //#start`;

const dockerfile = `FROM node:24-slim                          //#l0
WORKDIR /app                               //#l1
# ${c.depsFirst}
COPY package*.json ./                      //#l2
RUN npm ci                                 //#l3
COPY . .                                   //#l4
CMD ["node", "server.js"]`;

const cache = `// ${c.keyFor}
let key = "";
for (const step of dockerfile) {
  const files = step.copies ? checksum(step.copies) : ""; // ${c.bytes} //#copy
  key = hash(key, step.text, files); // ${c.chain}      //#key
  if (cache.has(key)) {                                  //#hit
    layers.push(cache.get(key));                         //#hit
  } else {
    layers.push(run(step)); // ${c.missAll}             //#miss
  }
}`;

const server = `const held = [];
app.post("/grow", (req, res) => {
  // ${c.touch}
  held.push(Buffer.alloc(64 * 1024 * 1024));   //#alloc
  res.send(\`\${held.length * 64} MB held\`);       //#alloc
});`;

const kernel = `// ${c.kernel}
function charge(cgroup, bytes) {
  if (cgroup.usage + bytes > cgroup.memoryMax) {  //#over
    reclaim(cgroup); // ${c.reclaim}             //#over
  }
  if (cgroup.usage + bytes > cgroup.memoryMax) {  //#kill
    return oomKill(cgroup); // ${c.kill}       //#kill
  }
  cgroup.usage += bytes;                          //#fits
}`;

  return { run, dockerfile, cache, server, kernel };
};
