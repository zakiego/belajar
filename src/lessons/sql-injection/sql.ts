// A tiny in-memory SQL engine, just enough for the lesson: SELECT ... FROM ... WHERE ...,
// UNION, LIKE, comments and ? parameters. Error messages follow SQLite's wording.
import { esc } from "../../kit/util";

export type Value = string | number | null;
type Row = Record<string, Value>;

export const DB: Record<string, { columns: string[]; rows: Row[] }> = {
  users: {
    columns: ["id", "name", "password", "role"],
    rows: [
      { id: 1, name: "admin", password: "x7#kQ!29", role: "admin" },
      { id: 2, name: "ana", password: "sunflower88", role: "user" },
      { id: 3, name: "budi", password: "budi1990", role: "user" },
    ],
  },
  products: {
    columns: ["id", "name", "price"],
    rows: [
      { id: 1, name: "Kettle", price: 25 },
      { id: 2, name: "Mug", price: 8 },
      { id: 3, name: "Desk lamp", price: 40 },
      { id: 4, name: "Notebook", price: 6 },
    ],
  },
};

export class SqlError extends Error {}

type Tok = { t: "str" | "num" | "id" | "kw" | "op" | "param" | "end"; v: string; at: number };
type Span = { kind: "str" | "cmt"; start: number; end: number };

const KEYWORDS = new Set(["SELECT", "FROM", "WHERE", "AND", "OR", "NOT", "UNION", "ALL", "LIKE"]);
const OPS = ["<>", "!=", "<=", ">=", "==", "=", "<", ">", "*", ",", "(", ")", ";"];

// Splits SQL into tokens and also marks which characters sit inside a string or a comment.
export function lex(sql: string) {
  const toks: Tok[] = [];
  const spans: Span[] = [];
  let error: string | null = null;
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (/\s/.test(c)) {
      i++;
    } else if (sql.startsWith("--", i)) {
      const nl = sql.indexOf("\n", i);
      const end = nl === -1 ? sql.length : nl;
      spans.push({ kind: "cmt", start: i, end });
      i = end;
    } else if (c === "'") {
      let j = i + 1;
      let v = "";
      let closed = false;
      while (j < sql.length) {
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") {
            v += "'";
            j += 2;
            continue;
          }
          closed = true;
          j++;
          break;
        }
        v += sql[j++];
      }
      spans.push({ kind: "str", start: i, end: j });
      if (!closed) {
        error ??= `unrecognized token: "${sql.slice(i, i + 12)}${j - i > 12 ? "…" : ""}"`;
        break;
      }
      toks.push({ t: "str", v, at: i });
      i = j;
    } else if (/\d/.test(c)) {
      const m = sql.slice(i).match(/^\d+(\.\d+)?/)!;
      toks.push({ t: "num", v: m[0], at: i });
      i += m[0].length;
    } else if (/[A-Za-z_]/.test(c)) {
      const m = sql.slice(i).match(/^[A-Za-z_]\w*/)!;
      const up = m[0].toUpperCase();
      toks.push(KEYWORDS.has(up) ? { t: "kw", v: up, at: i } : { t: "id", v: m[0].toLowerCase(), at: i });
      i += m[0].length;
    } else if (c === "?") {
      toks.push({ t: "param", v: "?", at: i });
      i++;
    } else {
      const op = OPS.find((o) => sql.startsWith(o, i));
      if (!op) {
        error ??= `unrecognized token: "${c}"`;
        break;
      }
      toks.push({ t: "op", v: op, at: i });
      i += op.length;
    }
  }
  toks.push({ t: "end", v: "", at: sql.length });
  return { toks, spans, error };
}

export type Expr =
  | { k: "lit"; v: Value; raw: string }
  | { k: "col"; name: string }
  | { k: "param"; i: number }
  | { k: "bin"; op: string; l: Expr; r: Expr }
  | { k: "not"; e: Expr };
type Select = { cols: "*" | Expr[]; table: string; where: Expr | null };

export function parse(sql: string): Select[] {
  const { toks, error } = lex(sql);
  if (error) throw new SqlError(error);
  let p = 0;
  let params = 0;
  const peek = () => toks[p];
  const near = () => {
    const t = peek();
    return new SqlError(t.t === "end" ? "incomplete input" : `near "${t.t === "str" ? `'${t.v}'` : t.v}": syntax error`);
  };
  const isKw = (v: string) => peek().t === "kw" && peek().v === v;
  const isOp = (v: string) => peek().t === "op" && peek().v === v;
  const kw = (v: string) => {
    if (!isKw(v)) throw near();
    p++;
  };

  function primary(): Expr {
    const t = peek();
    if (t.t === "str") return p++, { k: "lit", v: t.v, raw: `'${t.v.replace(/'/g, "''")}'` };
    if (t.t === "num") return p++, { k: "lit", v: Number(t.v), raw: t.v };
    if (t.t === "id") return p++, { k: "col", name: t.v };
    if (t.t === "param") return p++, { k: "param", i: params++ };
    if (isOp("(")) {
      p++;
      const e = or();
      if (!isOp(")")) throw near();
      p++;
      return e;
    }
    throw near();
  }
  function cmp(): Expr {
    let l = primary();
    while (["=", "==", "!=", "<>", "<", ">", "<=", ">="].includes(peek().v) && peek().t === "op") {
      const op = toks[p++].v;
      l = { k: "bin", op: op === "==" ? "=" : op === "!=" ? "<>" : op, l, r: primary() };
    }
    if (isKw("LIKE")) {
      p++;
      l = { k: "bin", op: "LIKE", l, r: primary() };
    }
    return l;
  }
  function not(): Expr {
    if (isKw("NOT")) {
      p++;
      return { k: "not", e: not() };
    }
    return cmp();
  }
  function and(): Expr {
    let l = not();
    while (isKw("AND")) {
      p++;
      l = { k: "bin", op: "AND", l, r: not() };
    }
    return l;
  }
  function or(): Expr {
    let l = and();
    while (isKw("OR")) {
      p++;
      l = { k: "bin", op: "OR", l, r: and() };
    }
    return l;
  }
  function select(): Select {
    kw("SELECT");
    let cols: Select["cols"];
    if (isOp("*")) {
      p++;
      cols = "*";
    } else {
      cols = [primary()];
      while (isOp(",")) {
        p++;
        cols.push(primary());
      }
    }
    kw("FROM");
    if (peek().t !== "id") throw near();
    const table = toks[p++].v;
    let where: Expr | null = null;
    if (isKw("WHERE")) {
      p++;
      where = or();
    }
    return { cols, table, where };
  }

  const parts = [select()];
  while (isKw("UNION")) {
    p++;
    if (isKw("ALL")) p++;
    parts.push(select());
  }
  if (isOp(";")) {
    p++;
    if (peek().t !== "end") throw new SqlError("you can only run one statement at a time");
  }
  if (peek().t !== "end") throw near();
  return parts;
}

const num = (v: Value | boolean) => (typeof v === "boolean" ? (v ? 1 : 0) : v);
const truthy = (v: Value | boolean) => {
  const n = num(v);
  if (n === null) return false;
  return typeof n === "number" ? n !== 0 : (Number.parseFloat(n) || 0) !== 0;
};
const likeRe = (pattern: string) =>
  new RegExp("^" + pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".") + "$", "is");

function evaluate(e: Expr, row: Row, params: Value[]): Value | boolean {
  switch (e.k) {
    case "lit":
      return e.v;
    case "param":
      return params[e.i] ?? null;
    case "col":
      if (!(e.name in row)) throw new SqlError(`no such column: ${e.name}`);
      return row[e.name];
    case "not":
      return !truthy(evaluate(e.e, row, params));
    case "bin": {
      if (e.op === "AND") return truthy(evaluate(e.l, row, params)) && truthy(evaluate(e.r, row, params));
      if (e.op === "OR") return truthy(evaluate(e.l, row, params)) || truthy(evaluate(e.r, row, params));
      const a = num(evaluate(e.l, row, params));
      const b = num(evaluate(e.r, row, params));
      if (a === null || b === null) return false;
      if (e.op === "LIKE") return likeRe(String(b)).test(String(a));
      const both = typeof a === "number" && typeof b === "number";
      const x = both ? a : String(a);
      const y = both ? b : String(b);
      if (e.op === "=") return x === y;
      if (e.op === "<>") return x !== y;
      if (e.op === "<") return x < y;
      if (e.op === ">") return x > y;
      if (e.op === "<=") return x <= y;
      return x >= y;
    }
  }
}

export type Result = { columns: string[]; rows: Value[][]; tables: string[] };

// Runs a query. Each row in `tables` names the table it came from, so leaked rows can be marked.
export function run(sql: string, params: Value[] = []): Result {
  const parts = parse(sql);
  let columns: string[] = [];
  const rows: Value[][] = [];
  const tables: string[] = [];
  const seen = new Set<string>();
  parts.forEach((s, n) => {
    const table = DB[s.table];
    if (!table) throw new SqlError(`no such table: ${s.table}`);
    const cols: Expr[] = s.cols === "*" ? table.columns.map((name) => ({ k: "col", name })) : s.cols;
    if (n === 0) columns = cols.map((c) => (c.k === "col" ? c.name : c.k === "lit" ? c.raw : "?"));
    else if (cols.length !== columns.length) throw new SqlError("SELECTs to the left and right of UNION do not have the same number of result columns");
    for (const row of table.rows) {
      if (s.where && !truthy(evaluate(s.where, row, params))) continue;
      const out = cols.map((c) => num(evaluate(c, row, params)));
      const key = JSON.stringify(out);
      if (parts.length > 1 && seen.has(key)) continue;
      seen.add(key);
      rows.push(out);
      tables.push(s.table);
    }
  });
  return { columns, rows, tables };
}

// The WHERE clause the way the database groups it, with brackets only where AND meets OR.
export function whereText(sql: string): string | null {
  const where = parse(sql)[0].where;
  if (!where) return null;
  const show = (e: Expr, parent?: string): string => {
    if (e.k === "lit") return e.raw;
    if (e.k === "col") return e.name;
    if (e.k === "param") return "?";
    if (e.k === "not") return `NOT ${show(e.e, "NOT")}`;
    const text = `${show(e.l, e.op)} ${e.op} ${show(e.r, e.op)}`;
    const logic = e.op === "AND" || e.op === "OR";
    return logic && parent && parent !== e.op ? `(${text})` : text;
  };
  return show(where);
}

export type Piece = { text: string; user?: boolean };

// Renders a query built from pieces. The visitor's characters are marked as data while they stay
// inside a string, and as injected SQL once they land outside one. Comments are dimmed.
export function queryHtml(pieces: Piece[]) {
  const sql = pieces.map((p) => p.text).join("");
  const user: boolean[] = pieces.flatMap((p) => [...p.text].map(() => !!p.user));
  const kind: ("code" | "str" | "quote" | "cmt" | "dash")[] = [...sql].map(() => "code");
  for (const s of lex(sql).spans) {
    for (let i = s.start; i < s.end; i++) kind[i] = s.kind;
    if (s.kind === "cmt") kind[s.start] = kind[s.start + 1] = "dash";
    if (s.kind === "str") {
      kind[s.start] = "quote";
      if (s.end - 1 > s.start && sql[s.end - 1] === "'") kind[s.end - 1] = "quote";
    }
  }
  const cls = (i: number) => {
    if (kind[i] === "cmt") return "cmt";
    if (kind[i] === "dash") return user[i] ? "inj" : "cmt";
    if (!user[i]) return "";
    return kind[i] === "str" ? "data" : "inj";
  };
  let html = "";
  let run = "";
  let cur = "";
  for (let i = 0; i < sql.length; i++) {
    const c = cls(i);
    if (c !== cur) {
      html += cur ? `<span class="${cur}">${esc(run)}</span>` : esc(run);
      run = "";
      cur = c;
    }
    run += sql[i];
  }
  html += cur ? `<span class="${cur}">${esc(run)}</span>` : esc(run);
  return html;
}
