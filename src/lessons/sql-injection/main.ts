import "@ui-sdk/web/button";
import "@ui-sdk/web/field";
import "@ui-sdk/web/input";
import { lightCode } from "../../kit/code";
import { makeFlow } from "../../kit/flow";
import { svg } from "../../kit/icons";
import { pick } from "../../kit/lang";
import { runner, type Runner, type Step } from "../../kit/runner";
import { esc, label, short } from "../../kit/util";
import { queryHtml, run, whereText, type Piece, type Result } from "./sql";
import { copy } from "./copy";

const T = pick(copy);
const P = T.params;

const byId = (id: string) => document.getElementById(id)!;
const sqlOf = (pieces: Piece[]) => pieces.map((p) => p.text).join("");
const LOGIN_HEAD = "SELECT id, name, role FROM users\nWHERE name = '";

// Builds the query, renders it and runs it. `injected` is true once the visitor's text lands outside a string.
function attempt(pieces: Piece[], params: (string | number)[] = []) {
  const html = queryHtml(pieces);
  const injected = html.includes('class="inj"');
  try {
    return { html, injected, result: run(sqlOf(pieces), params), error: null as string | null };
  } catch (e) {
    return { html, injected, result: null, error: (e as Error).message };
  }
}

// The rows a query returned. Rows from a table other than `home` are marked as leaked.
function rowsHtml(r: Result | null, home: string) {
  if (!r) return `<p class="sql-empty">${T.rows.didntRun}</p>`;
  if (!r.rows.length) return `<p class="sql-empty">${T.rows.none}</p>`;
  const head = r.columns.map((c) => `<th>${esc(c)}</th>`).join("");
  const body = r.rows
    .map((row, i) => `<tr${r.tables[i] !== home ? ' class="leak"' : ""}>${row.map((v) => `<td>${esc(v ?? "NULL")}</td>`).join("")}</tr>`)
    .join("");
  return `<table class="sql-rows"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

const nameOf = (r: Result, i = 0) => String(r.rows[i][r.columns.indexOf("name")]);

/* ---------- 01 Login ---------- */
{
  const nameIn = byId("login-name") as HTMLInputElement;
  const passIn = byId("login-pass") as HTMLInputElement;
  const sqlEl = byId("login-sql");
  const rowsEl = byId("login-rows");
  const status = byId("login-status");

  function paint() {
    const name = nameIn.value;
    const pass = passIn.value;
    const a = attempt([{ text: LOGIN_HEAD }, { text: name, user: true }, { text: "' AND password = '" }, { text: pass, user: true }, { text: "'" }]);
    sqlEl.innerHTML = a.html;
    rowsEl.innerHTML = rowsHtml(a.result, "users");
    if (!name && !pass) {
      status.className = "status";
      status.textContent = "";
      lightCode("login", null);
      return;
    }
    const r = a.result;
    if (!r) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}500 ${esc(a.error)}`;
      lightCode("login", ["glue", "run"]);
    } else if (!r.rows.length) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}${T.login.wrong}`;
      lightCode("login", ["glue", "run", "fail"]);
    } else {
      const many = r.rows.length > 1 ? T.login.firstOf(r.rows.length) : "";
      status.className = `status ${a.injected ? "bad" : "ok"}`;
      status.innerHTML = a.injected
        ? `${svg("warning")}${T.login.noPassword(esc(nameOf(r)), many)}`
        : `${svg("check")}${T.login.loggedIn(esc(nameOf(r)))}`;
      lightCode("login", ["glue", "run", "ok"]);
    }
  }

  nameIn.addEventListener("input", paint);
  passIn.addEventListener("input", paint);
  paint();
}

/* ---------- 02 UNION ---------- */
{
  const input = byId("search-q") as HTMLInputElement;
  const sqlEl = byId("search-sql");
  const rowsEl = byId("search-rows");
  const status = byId("search-status");

  function paint() {
    const q = input.value;
    const a = attempt([{ text: "SELECT name, price FROM products\nWHERE name LIKE '%" }, { text: q, user: true }, { text: "%'" }]);
    sqlEl.innerHTML = a.html;
    rowsEl.innerHTML = rowsHtml(a.result, "products");
    if (!q) {
      status.className = "status";
      status.textContent = "";
      lightCode("search", null);
      return;
    }
    const r = a.result;
    if (!r) {
      status.className = "status bad";
      status.innerHTML = `${svg("x")}500 ${esc(a.error)}`;
      lightCode("search", ["glue", "run"]);
      return;
    }
    const leaked = r.tables.filter((t) => t !== "products");
    if (leaked.length) {
      status.className = "status bad";
      status.innerHTML = `${svg("warning")}${T.search.leaked(leaked.length, esc(leaked[0]))}`;
    } else {
      status.className = "status";
      status.textContent = T.search.products(r.rows.length);
    }
    lightCode("search", ["glue", "run", "rows"]);
  }

  input.addEventListener("input", paint);
  paint();
}

/* ---------- 03 Parameters ---------- */
{
  const root = byId("flow-params");
  const flow = makeFlow(root);
  const panel = root.querySelector<HTMLElement>("[data-panel]")!;
  const PARAM_SQL = LOGIN_HEAD.replace("name = '", "name = 'admin' AND password = ?");
  const state = {
    password: "",
    glued: null as ReturnType<typeof attempt> | null,
    bound: null as ReturnType<typeof attempt> | null,
  };
  const light = (tag: string | string[] | null) => {
    lightCode("unsafe", tag);
    lightCode("safe", tag);
  };
  const gluedPieces = (): Piece[] => [{ text: LOGIN_HEAD + "admin' AND password = '" }, { text: state.password, user: true }, { text: "'" }];
  const input = () => panel.querySelector("input");
  const rowCount = (r: Result | null) => (r ? T.rows.count(r.rows.length) : T.rows.error);

  let r: Runner;
  const steps: Step[] = [
    {
      caption: P.write,
      button: P.send,
      validate: () => input()!.reportValidity(),
      enter() {
        light(null);
        flow.active("browser");
        panel.innerHTML = `${label(P.loginForm, ` <b>name: admin</b>`)}
          <ui-field class="field"><ui-field-label>${P.password}</ui-field-label><ui-input><input data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" class="sql-in" type="text" value="${esc(state.password)}" placeholder="${P.passwordPlaceholder}" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" required /></ui-input></ui-field>`;
        const el = input()!;
        el.addEventListener("input", () => (state.password = el.value));
        el.addEventListener("keydown", (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          r.advance();
        });
      },
    },
    {
      pending: P.sending,
      caption: P.exactly,
      button: P.glue,
      async enter(ctx) {
        light("send");
        flow.active("browser");
        panel.innerHTML = `${label(P.request, ` <b>POST /login</b>`)}<pre class="json">${esc(JSON.stringify({ name: "admin", password: state.password }, null, 2))}</pre>`;
        await flow.move(ctx, "browser", "server", `password: ${short(state.password, 12)}`);
        flow.active("server");
      },
    },
    {
      pending: P.building,
      caption: () => (state.glued?.injected ? P.closed : P.inside),
      button: P.runIt,
      async enter(ctx) {
        light("glue");
        flow.active("server");
        state.glued = attempt(gluedPieces());
        panel.innerHTML = `${label(P.gluedQuery)}<pre class="sql reveal">${state.glued.html}</pre>`;
        await ctx.wait(600);
      },
    },
    {
      pending: P.running,
      caption: () => {
        const g = state.glued!;
        if (!g.result) return P.broke;
        if (g.result.rows.length && g.injected) return P.ranYours;
        return g.result.rows.length ? P.rightPassword : P.noMatch;
      },
      button: P.nowParams,
      async enter(ctx) {
        const g = state.glued!;
        light("run");
        flow.active("server");
        panel.innerHTML = `${label(P.gluedQuery)}<pre class="sql">${g.html}</pre>`;
        await flow.move(ctx, "server", "db", P.oneString, g.injected ? "bad" : "");
        flow.active("db");
        let where: string;
        try {
          where = esc(whereText(sqlOf(gluedPieces())));
        } catch {
          where = `<span class="inj">${esc(g.error)}</span>`;
        }
        const n = g.result?.rows.length ?? 0;
        const verdict = !g.result
          ? `<div class="check-row bad reveal">${svg("x")}${P.syntaxError}</div>`
          : g.injected && n
            ? `<div class="check-row bad reveal">${svg("x")}${P.everyRow}</div>`
            : "";
        panel.innerHTML = `${label(P.readsWhere)}<pre class="sql">${where}</pre>
          <div class="reveal" style="margin-top:16px">${rowsHtml(g.result, "users")}</div>${verdict}`;
        await ctx.wait(700);
        await flow.move(ctx, "db", "server", rowCount(g.result), g.result && !(g.injected && n) ? "" : "bad");
        flow.active("server");
      },
    },
    {
      caption: P.travels,
      button: P.sendBoth,
      async enter(ctx) {
        light("param");
        flow.active("server");
        state.bound = attempt([{ text: PARAM_SQL }], [state.password]);
        panel.innerHTML = `${label(P.statement)}<pre class="sql">${esc(PARAM_SQL)}</pre>
          <div class="reveal" style="margin-top:16px">${label(P.value)}<pre class="json">${esc(JSON.stringify([state.password]))}</pre></div>`;
        await ctx.wait(600);
      },
    },
    {
      pending: P.running,
      caption: () => (state.bound?.result?.rows.length ? P.rightPassword : P.onlyCompared),
      button: P.startOver,
      async enter(ctx) {
        const b = state.bound!;
        light("bind");
        flow.active("server");
        panel.innerHTML = `${label(P.statement)}<pre class="sql">${esc(PARAM_SQL)}</pre>`;
        await flow.move(ctx, "server", "db", P.withParam);
        flow.active("db");
        panel.innerHTML = `${label(P.parsedBefore)}<pre class="sql">${esc(whereText(PARAM_SQL))}</pre>`;
        await flow.move(ctx, "server", "db", short(state.password, 12), "token");
        const n = b.result?.rows.length ?? 0;
        if (!n) light(["bind", "reject"]);
        panel.insertAdjacentHTML(
          "beforeend",
          `<div class="compare reveal">
            <div><span class="lab">${P.paramIs}</span><span class="val"><span class="data">${esc(JSON.stringify(state.password))}</span></span></div>
            <div><span class="lab">${P.matches}</span><span class="val">${rowCount(b.result)}</span></div>
          </div>
          <div class="check-row ok reveal">${svg("check")}${state.glued?.injected ? P.justChar : P.cantChange}</div>`,
        );
        await ctx.wait(700);
        await flow.move(ctx, "db", "server", rowCount(b.result), "ok");
        flow.active("server");
      },
    },
  ];
  r = runner(root, steps);
  r.go(0);
}
