// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { ToolCallingCopy } from "./copy";

export const samples = (c: ToolCallingCopy["code"]) => {

const tools = `{
  "name": "list_orders",                         //#tools
  "description": "List a customer's orders",     //#tools
  "input_schema": {                              //#tools
    "type": "object",
    "properties": {
      "customer_id": { "type": "string" },
      "year": { "type": "number" }
    }
  }
}`;

const agent = `const messages = [{ role: "user", content: question }];
while (true) {
  // ${c.everyTurn}
  const reply = await model(messages, tools);              //#ask
  if (reply.type !== "tool_call") return reply.text;       //#done
  messages.push(reply);                                    //#call
  const result = await mcp.call(reply.name, reply.input);  //#run
  messages.push({ role: "tool", content: result });        //#push
}`;

const budget = `// ${c.upFront}
let context = tools.length * 350;              //#defs
for (const call of task) {
  const rows = await mcp.call(call);
  // ${c.perCall}
  context += rows.length * 40;                 //#results
}
if (context > 200_000) fail("window full");    //#over`;

  return { tools, agent, budget };
};
