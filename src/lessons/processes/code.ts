// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { ProcessesCopy } from "./copy";

export const samples = (c: ProcessesCopy["code"]) => {

const shell = `char *line = readline("$ ");   // ${c.readsLine} //#read
char *argv[] = { line, NULL };                  //#read

pid_t pid = fork();                             //#fork
if (pid == 0) {          // ${c.child} //#fork,exec
  execvp(argv[0], argv); // ${c.replaces} //#exec
  _exit(127);            // ${c.execFailed}
}
int status;
waitpid(pid, &status, 0); // ${c.parentWaits} //#exec,exit,wait
printf("%d\\n", WEXITSTATUS(status));           //#wait`;

const program = `// ${c.yourProgram}
int main(int argc, char **argv) {               //#exec
  list(argc > 1 ? argv[1] : ".");               //#exec
  return 0;              // ${c.becomesExit} //#exit
}`;

const procs = `int count = 0;      // ${c.sameAddr} //#mem

pid_t pid = fork();                     //#start
if (pid == 0) {
  count++;          // ${c.ownCopy} //#incB
  *(int *)0 = 1;    // ${c.crashes} //#crash
} else {
  count++;          // ${c.parentA} //#incA
}`;

const threads = `int count = 0;      // ${c.oneCopy} //#mem

void *b(void *arg) {
  count++;                              //#incB
  *(int *)0 = 1;    // ${c.crashes} //#crash
  return NULL;
}

pthread_t t;
pthread_create(&t, NULL, b, NULL);      //#start
count++;            // ${c.bothSame} //#incA
// ${c.killsAll} //#crash`;

const loop = `int n = N;
for (int i = 0; i < n; i++)            //#loop
  fork();           // ${c.eachPass} //#loop
printf("hi\\n");    // ${c.oncePer} //#print`;

  return { shell, program, procs, threads, loop };
};
