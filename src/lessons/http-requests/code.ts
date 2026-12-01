// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import { BODY, HOST, bytes } from "./api";
import type { HttpRequestsCopy } from "./copy";

export const samples = (c: HttpRequestsCopy["code"]) => {

const wire = `// ${c.oneLine}
POST /notes HTTP/1.1                      //#line
Host: ${HOST}                     //#headers
Content-Type: application/json            //#headers
Content-Length: ${bytes(BODY)}                        //#headers,body
// ${c.blankLine}
                                          //#body
${BODY}                       //#body`;

const handler = `app.post("/notes", (req, res) => {        //#route
  const note = create(req.body.text);       //#parse
  res.status(201)                           //#status
    .location(\`/notes/\${note.id}\`)         //#status
    .json(note);                            //#status
});`;

const routes = `app.use(express.json()); // ${c.badJson}  //#badJson
app.get("/notes", (req, res) => res.json(all()));   //#list
app.post("/notes", auth, (req, res) => {
  if (!req.body?.text) return res.sendStatus(400);  //#noText
  const note = create(req.body.text);               //#created
  res.status(201).location(\`/notes/\${note.id}\`).json(note); //#created
});
app.all("/notes", (req, res) => res.set("Allow", "GET, POST").sendStatus(405)); //#method

app.get("/notes/:id", (req, res) => {
  const note = find(req.params.id);                 //#one,missing
  if (!note) return res.sendStatus(404);            //#missing
  res.json(note);                                   //#one
});
app.put("/notes/:id", auth, (req, res) => res.json(replace(req)));  //#updated
app.delete("/notes/:id", auth, (req, res) => res.sendStatus(204));  //#deleted
app.all("/notes/:id", (req, res) => res.set("Allow", "GET, PUT, DELETE").sendStatus(405)); //#method

app.use((req, res) => res.sendStatus(404));         //#noRoute`;

const auth = `function auth(req, res, next) {
  if (!req.headers.authorization) {                 //#auth
    res.set("WWW-Authenticate", "Bearer");          //#auth
    return res.sendStatus(401);                     //#auth
  }
  next();                                           //#pass
}`;

const client = `// ${c.followed}
const res = await fetch("/notes/1");          //#1,3
if (res.ok) return res.json(); // ${c.ok}     //#2
// ${c.fixIt}
if (res.status < 500) throw new Error(res.status); //#4
// ${c.later}
return retryLater(res);                       //#5`;

  return { wire, handler, routes, auth, client };
};
