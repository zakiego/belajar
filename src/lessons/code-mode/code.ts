// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CodeModeCopy } from "./copy";

export const samples = (c: CodeModeCopy["code"]) => {

const api = `// ${c.generated}
interface Customer { id: string; name: string }              //#api
interface Order { id: string; total: number; date: string }  //#api
declare const crm: {                                         //#api
  /** ${c.findDoc} */
  findCustomer(input: { name: string }): Promise<Customer>;  //#api,find
  /** ${c.listDoc} */
  listOrders(input: {                                        //#api,list
    customerId: string;                                      //#api,list
    year: number;                                            //#api,list
  }): Promise<Order[]>;                                      //#api,list
};                                                           //#api`;

const script = `const ana = await crm.findCustomer({ name: "Ana" });  //#write,find
const orders = await crm.listOrders({                 //#write,list
  customerId: ana.id,                                 //#write,list
  year: 2026,                                         //#write,list
});                                                   //#write,list
console.log(orders.length); // ${c.onlyThis}  //#write,log`;

const host = `// ${c.hostSide}
const run = await sandbox.load({
  code: modelScript,
  globalOutbound: null,      // ${c.noNet}  //#fetch
  env: { crm: crmBinding },  // ${c.noKeys}  //#crm,key
  limits: { cpuMs: 50 },                     //#loop
});

const crmBinding = {
  listOrders: (input) =>                                  //#crm
    mcp.call("list_orders", input, { token: CRM_KEY }),   // ${c.withKey}  //#crm,key
};`;

  return { api, script, host };
};
