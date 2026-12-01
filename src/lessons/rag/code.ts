// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const index = `// once, ahead of time
const chunks = splitIntoChunks(helpPage, 80);  //#split
for (const text of chunks) {
  const vector = await embed(text);            //#embed
  await db.insert({ text, vector });           //#store
}`;

export const ask = `// every time someone asks
const q = await embed(question);               //#search
const hits = await db.query(q, { topK: 2 });   //#search
const prompt = [
  "Answer only from these notes and cite them like [1].", //#prompt
  "If the notes don't say, say you don't know.",          //#prompt
  ...hits.map((h) => \`[\${h.n}] \${h.text}\`),           //#prompt
  \`Question: \${question}\`,                              //#prompt
].join("\\n");
const answer = await llm(prompt);              //#answer`;

export const split = `function splitIntoChunks(doc, size, overlap) {
  const sentences = doc.split(/(?<=[.!?]) /);  //#split
  const chunks = [];
  let current = [];
  for (const s of sentences) {
    // a sentence longer than size is cut by words //#words
    if ([...current, s].join(" ").length > size) { //#size
      chunks.push(current.join(" "));            //#size
      current = overlap ? [current.at(-1)] : []; //#overlap
    }
    current.push(s);
  }
  return [...chunks, current.join(" ")];
}`;

export const search = `function cosine(a, b) {
  // 1 means same direction, 0 means unrelated   //#score
  return dot(a, b) / (norm(a) * norm(b));        //#score
}

const q = await embed(question);                 //#embed
const hits = chunks
  .map((c) => ({ ...c, score: cosine(q, c.vector) })) //#score
  .sort((a, b) => b.score - a.score)             //#rank
  .filter((h) => h.score >= 0.4)                 //#rank
  .slice(0, topK);                               //#topk`;

export const compare = `// without retrieval: only what the model learned
const guess = await llm(question);                    //#plain

// with retrieval: the closest chunks go in first
const hits = await search(question, { topK: 2 });     //#rag
const prompt = buildPrompt(question, hits);           //#rag
const answer = await llm(prompt);                     //#grounded
// it cites a note, or says it doesn't know         //#grounded`;
