// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { CiCdCopy } from "./copy";

export const samples = (c: CiCdCopy["code"]) => {

const deploy = `on:
  push:
    branches: [main]                    //#push
jobs:
  ship:
    runs-on: ubuntu-latest              //#runner
    steps:
      - uses: actions/checkout@v7       //#runner
      - run: npm ci                     //#install
      - run: npm test                   //#test,fail
      - run: npm run build              //#build
      - run: ./deploy.sh dist/          //#deploy`;

const runner = `// ${c.whatRunnerDoes}
for (const step of job.steps) {               //#runner,install,test,build,deploy,fail
  const code = await exec(step);              //#runner,install,test,build,deploy,fail
  if (code !== 0) {                           //#fail
    return report("failure"); // ${c.restSkipped}   //#fail
  }
}
report("success");                            //#deploy`;

const ci = `on: push                                  //#push
jobs:
  ship:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7         //#checkout
      - run: npm ci                       //#install
      - run: npm test                     //#test
      - run: npm run build                //#build
      # ${c.onlyMain}
      - if: github.ref == 'refs/heads/main' //#branch
        run: ./deploy.sh dist/            //#deploy`;

const test = `import { total } from "./price.js";

test("adds 11% tax", () => {
  expect(total(10000)).toBe(11100);     //#t1
});
test("rounds half a cent up", () => {
  expect(total(1050)).toBe(1166);       //#t2
});
test("free stays free", () => {
  expect(total(0)).toBe(0);             //#t3
});`;

  return { deploy, runner, ci, test };
};
