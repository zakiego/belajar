// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { RagCopy } from "./copy";

export const samples = (c: RagCopy["code"]) => {

const index = `// ${c.once}
const chunks = splitIntoChunks(helpPage, 80);  //#split
for (const text of chunks) {
  const vector = await embed(text);            //#embed
  await db.insert({ text, vector });           //#store
}`;

const ask = `// ${c.everyTime}
const q = await embed(question);               //#search
const hits = await db.query(q, { topK: 2 });   //#search
const prompt = [
  "Answer only from these notes and cite them like [1].", //#prompt
  "If the notes don't say, say you don't know.",          //#prompt
  ...hits.map((h) => \`[\${h.n}] \${h.text}\`),           //#prompt
  \`Question: \${question}\`,                              //#prompt
].join("\\n");
const answer = await llm(prompt);              //#answer`;

const split = `function splitIntoChunks(doc, size, overlap) {
  const sentences = doc.split(/(?<=[.!?]) /);  //#split
  const chunks = [];
  let current = [];
  for (const s of sentences) {
    // ${c.cutByWords} //#words
    if ([...current, s].join(" ").length > size) { //#size
      chunks.push(current.join(" "));            //#size
      current = overlap ? [current.at(-1)] : []; //#overlap
    }
    current.push(s);
  }
  return [...chunks, current.join(" ")];
}`;

const search = `function cosine(a, b) {
  // ${c.sameDirection}   //#score
  return dot(a, b) / (norm(a) * norm(b));        //#score
}

const q = await embed(question);                 //#embed
const hits = chunks
  .map((c) => ({ ...c, score: cosine(q, c.vector) })) //#score
  .sort((a, b) => b.score - a.score)             //#rank
  .filter((h) => h.score >= 0.4)                 //#rank
  .slice(0, topK);                               //#topk`;

const compare = `// ${c.withoutRetrieval}
const guess = await llm(question);                    //#plain

// ${c.withRetrieval}
const hits = await search(question, { topK: 2 });     //#rag
const prompt = buildPrompt(question, hits);           //#rag
const answer = await llm(prompt);                     //#grounded
// ${c.citesOrSays}         //#grounded`;

  return { index, ask, split, search, compare };
};
