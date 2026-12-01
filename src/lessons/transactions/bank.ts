// A tiny bank that follows PostgreSQL's rules for one session: autocommit outside BEGIN,
// a private copy of changes inside it, and an aborted state after an error. No DOM here.

export type Who = "ana" | "budi";
export type Accounts = Record<Who, number>;

export const START: Accounts = { ana: 500, budi: 200 };

export type Tx = { pending: Accounts; aborted: boolean };
export type Db = { committed: Accounts; tx: Tx | null };

export type Stmt = { kind: "begin" } | { kind: "commit" } | { kind: "rollback" } | { kind: "update"; who: Who; delta: number };

// What psql prints back. `tag` is the command tag, `error` and `warning` are server messages.
export type Reply = { tag: string | null; error?: string; warning?: string };

export const CHECK_ERROR = 'new row for relation "accounts" violates check constraint "accounts_balance_check"';
export const ABORTED_ERROR = "current transaction is aborted, commands ignored until end of transaction block";

export const fresh = (): Db => ({ committed: { ...START }, tx: null });
export const total = (a: Accounts) => a.ana + a.budi;

// What this session sees: its own uncommitted changes win.
export const ownView = (db: Db): Accounts => db.tx?.pending ?? db.committed;

// psql's prompt: `=>` idle, `=*>` inside a transaction, `=!>` inside a failed one.
export const prompt = (db: Db) => `bank=${db.tx ? (db.tx.aborted ? "!" : "*") : ""}>`;

export function sql(s: Stmt): string {
  if (s.kind === "begin") return "BEGIN;";
  if (s.kind === "commit") return "COMMIT;";
  if (s.kind === "rollback") return "ROLLBACK;";
  const sign = s.delta < 0 ? "-" : "+";
  return `UPDATE accounts SET balance = balance ${sign} ${Math.abs(s.delta)} WHERE id = '${s.who}';`;
}

export function exec(db: Db, s: Stmt): { db: Db; reply: Reply } {
  const tx = db.tx;
  switch (s.kind) {
    case "begin":
      if (tx?.aborted) return { db, reply: { tag: null, error: ABORTED_ERROR } };
      if (tx) return { db, reply: { tag: "BEGIN", warning: "there is already a transaction in progress" } };
      return { db: { ...db, tx: { pending: { ...db.committed }, aborted: false } }, reply: { tag: "BEGIN" } };
    case "rollback":
      if (!tx) return { db, reply: { tag: "ROLLBACK", warning: "there is no transaction in progress" } };
      return { db: { ...db, tx: null }, reply: { tag: "ROLLBACK" } };
    case "commit":
      if (!tx) return { db, reply: { tag: "COMMIT", warning: "there is no transaction in progress" } };
      // COMMIT on a failed transaction rolls it back instead
      if (tx.aborted) return { db: { ...db, tx: null }, reply: { tag: "ROLLBACK" } };
      return { db: { committed: { ...tx.pending }, tx: null }, reply: { tag: "COMMIT" } };
    case "update": {
      if (tx?.aborted) return { db, reply: { tag: null, error: ABORTED_ERROR } };
      const base = tx ? tx.pending : db.committed;
      const next = base[s.who] + s.delta;
      if (next < 0) {
        // Inside a transaction an error poisons it until ROLLBACK. Outside, only the statement fails.
        const after = tx ? { ...db, tx: { ...tx, aborted: true } } : db;
        return { db: after, reply: { tag: null, error: CHECK_ERROR } };
      }
      const changed = { ...base, [s.who]: next };
      return { db: tx ? { ...db, tx: { ...tx, pending: changed } } : { ...db, committed: changed }, reply: { tag: "UPDATE 1" } };
    }
  }
}

/* Two withdrawals from Ana's 500 at the same moment: A takes 100, B takes 50. */
export const BALANCE = 500;
export const A_TAKES = 100;
export const B_TAKES = 50;

// The balance each session reads and writes, plain read-modify-write vs SELECT ... FOR UPDATE.
export function race(lock: boolean) {
  const aRead = BALANCE;
  const aWrite = aRead - A_TAKES;
  // With the lock, B's read waits until A commits, so it sees A's write.
  const bRead = lock ? aWrite : BALANCE;
  const bWrite = bRead - B_TAKES;
  return { aRead, aWrite, bRead, bWrite, final: bWrite, expected: BALANCE - A_TAKES - B_TAKES };
}
