// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { TransactionsCopy } from "./copy";

export const samples = (c: TransactionsCopy["code"]) => {

const transfer = `// ${c.noTx}
await db.query("UPDATE accounts SET balance = balance - 300 WHERE id = 'ana'");  //#auto-debit
await db.query("UPDATE accounts SET balance = balance + 300 WHERE id = 'budi'"); //#auto-credit

// ${c.withTx}
await db.query("BEGIN");                                                         //#tx-debit
await db.query("UPDATE accounts SET balance = balance - 300 WHERE id = 'ana'");  //#tx-debit
await db.query("UPDATE accounts SET balance = balance + 300 WHERE id = 'budi'"); //#tx-credit
await db.query("COMMIT");                                                        //#tx-commit`;

const database = `// ${c.onCommit}
wal.append(tx.changes);                     //#tx-commit
wal.flush(); // ${c.flushed}   //#tx-commit
tx.markCommitted();                         //#tx-commit

// ${c.onDisconnect}
socket.on("close", () => {                  //#tx-crash
  if (tx.isOpen) tx.rollback();             //#tx-crash
});`;

const session = `CREATE TABLE accounts (
  id text PRIMARY KEY,
  balance int CHECK (balance >= 0)                             //#check
);

BEGIN;                                                         //#begin
UPDATE accounts SET balance = balance - 300 WHERE id = 'ana';  //#debit
UPDATE accounts SET balance = balance + 300 WHERE id = 'budi'; //#credit
COMMIT;   -- ${c.allAtOnce}                   //#commit

-- ${c.orUndo}
ROLLBACK;                                                      //#rollback`;

const withdraw = `// ${c.sameCode}
async function withdraw(id, amount) {
  await db.query("BEGIN");                                     //#read
  const { rows } = await db.query(
    "SELECT balance FROM accounts WHERE id = $1" +             //#read
      " FOR UPDATE", // ${c.lockOnly}         //#lock
    [id],
  );
  const next = rows[0].balance - amount; // ${c.inApp}      //#read
  await db.query("UPDATE accounts SET balance = $1 WHERE id = $2", [next, id]); //#write
  await db.query("COMMIT"); // ${c.freesLock}                //#write
}`;

  return { transfer, database, session, withdraw };
};
