// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { ConnectionPoolingCopy } from "./copy";

export const samples = (c: ConnectionPoolingCopy["code"]) => {

const connect = `// ${c.fresh}
const client = new pg.Client(config);
await client.connect(); // ${c.setup}     //#tcp,tls,auth
const { rows } = await client.query("SELECT * FROM orders WHERE id = $1", [42]); //#query
await client.end();                                    //#query

// ${c.pooled}
const pool = new pg.Pool({ ...config, max: 10 });      //#pool
const res = await pool.query("SELECT * FROM orders WHERE id = $1", [42]); //#pool`;

const wire = `SYN  ->  SYN-ACK                                   //#tcp
SSLRequest  ->  'S'                                //#tls
ClientHello  ->  ServerHello ... Finished          //#tls
StartupMessage  ->  AuthenticationSASL             //#auth
SASLInitialResponse  ->  AuthenticationSASLContinue //#auth
SASLResponse  ->  AuthenticationSASLFinal, AuthenticationOk, ..., ReadyForQuery //#auth
Query  ->  RowDescription, DataRow, CommandComplete //#query,pool`;

const pool = `const pool = new pg.Pool({
  max: 3,                          // ${c.size}   //#size
  connectionTimeoutMillis: 1000,                    //#timeout
});

async function handle(req) {
  const client = await pool.connect(); // ${c.waits} //#wait,timeout
  try {
    return await client.query("SELECT * FROM orders WHERE id = $1", [req.id]); //#run
  } finally {
    client.release(); // ${c.release}         //#run
  }
}`;

const pgconf = `# postgresql.conf, ${c.oneProcess}
max_connections = 100                              //#direct,bouncer
superuser_reserved_connections = 3                 //#direct`;

const bouncer = `# pgbouncer.ini
[databases]
app = host=10.0.0.5 dbname=app

[pgbouncer]
pool_mode = transaction                            //#bouncer
max_client_conn = 1000                             //#bouncer
default_pool_size = 20                             //#bouncer`;

  return { connect, wire, pool, pgconf, bouncer };
};
