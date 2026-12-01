// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { ReplicationCopy } from "./copy";

export const samples = (c: ReplicationCopy["code"]) => {

const app = `// ${c.writes}
await primary.query("INSERT INTO orders VALUES (42, 'pending')");     //#insert
await primary.query("UPDATE orders SET status = 'paid' WHERE id = 42"); //#update

// ${c.reads}
await replica.query("SELECT status FROM orders WHERE id = 42");         //#read`;

const wal = `// ${c.primarySide}
const lsn = wal.append(record);         //#insert,update
wal.flush();                            //#insert,update
commit(tx);                             //#insert,update
walsender.stream(lsn);                  //#ship

// ${c.replicaSide}
walreceiver.on("record", (rec) => {     //#ship
  wal.write(rec);                       //#ship
  replay(rec); // ${c.apply}  //#ship
});`;

const read = `await primary.query("UPDATE users SET name = $1 WHERE id = 7", [name]); //#write

// ${c.later}
const db = route === "primary" ? primary : replica;             //#replica,primary
const { rows } = await db.query("SELECT name FROM users WHERE id = 7"); //#replica,primary,wait`;

const lsnWait = `// ${c.waitLsn}
const { rows: [w] } = await primary.query("SELECT pg_current_wal_lsn() AS lsn"); //#wait
for (;;) {                                                       //#wait
  const { rows: [r] } = await replica.query(
    "SELECT pg_last_wal_replay_lsn() >= $1::pg_lsn AS ready", [w.lsn]); //#wait
  if (r.ready) break;                                            //#wait
  await sleep(20);                                               //#wait
}`;

const config = `# postgresql.conf on the primary

# ${c.asyncCfg}
synchronous_standby_names = ''              //#async

# ${c.syncCfg}
synchronous_standby_names = 'replica1'      //#sync
synchronous_commit = on                     //#sync`;

  return { app, wal, read, lsnWait, config };
};
