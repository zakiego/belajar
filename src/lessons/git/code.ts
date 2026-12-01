// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { GitCopy } from "./copy";

export const samples = (c: GitCopy["code"]) => {

const add = `// git add <file>
function add(name) {
  const id = hashObject("blob", read(name)); // ${c.hashFile}  //#add,second
  index.set(name, id); // ${c.nameToId}                        //#add,second
}`;

const commit = `// git commit -m <message>
function commit(message) {
  const tree = writeTree(index); // ${c.snapshot}            //#tree,second
  const parent = readRef("HEAD"); // ${c.noParent}           //#commit,second
  const id = hashObject("commit", [                          //#commit,second
    \`tree \${tree}\`,                                          //#commit,second
    parent && \`parent \${parent}\`,                            //#commit,second
    \`author \${me} \${now}\`, "", message,                       //#commit,second
  ]);
  write(".git/refs/heads/main", id + "\\n"); // ${c.branchFile}  //#ref,second
}`;

const hash = `function hashObject(type, body) {
  const header = \`\${type} \${byteLength(body)}\\0\`;    //#header
  const id = sha1(header + body);                    //#id
  const path = \`.git/objects/\${id.slice(0, 2)}/\${id.slice(2)}\`; //#path
  if (exists(path)) return id; // ${c.sameContent}   //#exists
  write(path, deflate(header + body)); // ${c.deflate}  //#write
  return id;
}`;

const branch = `// git switch -c feature
function createBranch(name) {
  write(\`.git/refs/heads/\${name}\`, readRef("HEAD") + "\\n"); //#branch
  write(".git/HEAD", \`ref: refs/heads/\${name}\\n\`);       //#branch
}

function commitOnHead(tree, message) {
  const parent = readRef("HEAD");                          //#commit
  const id = writeCommit({ tree, parents: [parent], message }); //#commit
  write(currentBranchFile(), id + "\\n"); // ${c.onlyThisMoves} //#commit
}`;

const merge = `// git merge feature
function merge(other) {
  const ours = readRef("HEAD");                          //#merge
  const theirs = readRef(other);                         //#merge
  const base = mergeBase(ours, theirs); // ${c.shared}  //#merge
  if (base === ours) return moveBranch(theirs); // ${c.fastForward}
  const tree = threeWayMerge(base, ours, theirs);        //#merge
  const id = writeCommit({ tree, parents: [ours, theirs] }); //#merge
  moveBranch(id);                                        //#merge
}

// git branch -d feature
function deleteBranch(name) {
  remove(\`.git/refs/heads/\${name}\`); // ${c.commitsStay} //#delete
}`;

  return { add, commit, hash, branch, merge };
};
