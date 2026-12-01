// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.
// Comments come from copy.ts so they follow the page language.
import type { EmbeddedCopy } from "./copy";

export const samples = (c: EmbeddedCopy["code"]) => {

const loop = `const int SENSOR = A0;  // ${c.tempSensor}
const int FAN = 9;      // ${c.fanTransistor}

void setup() {
  pinMode(FAN, OUTPUT);                  //#setup
}

void loop() {                            //#loop
  int raw = analogRead(SENSOR);          //#read
  float volts = raw * 5.0 / 1024;        //#convert
  float temp = (volts - 0.5) * 100;      //#convert
  bool hot = temp > 28;                  //#decide
  digitalWrite(FAN, hot ? HIGH : LOW);   //#write
  delay(1000);                           //#delay
}`;

const rule = `// ${c.oneLimit}
if (temp > 28) fan = HIGH;             //#s-on
else fan = LOW;                        //#s-off

// ${c.twoLimits}
if (temp > 29) fan = HIGH;             //#g-on
else if (temp < 27) fan = LOW;         //#g-off
// ${c.leaveIt}   //#g-keep

digitalWrite(FAN, fan);                //#write`;

const polling = `void loop() {
  if (digitalRead(BUTTON) == LOW) {    //#p-read
    presses++;                         //#p-hit
  }
  delay(1000);  // ${c.notLooking}    //#p-busy
}`;

const interrupt = `volatile int presses = 0;

// ${c.pinFalls}
void onPress() {                       //#i-isr
  presses++;                           //#i-isr
}

void setup() {
  attachInterrupt(digitalPinToInterrupt(BUTTON), onPress, FALLING); //#i-attach
}

void loop() {
  delay(1000);  // ${c.busyFine}
}`;

const ram = `// ${c.unoRam}
float history[N];  // ${c.perReading}  //#array
int next = 0;

void loop() {
  history[next] = readTemp();          //#store
  next = (next + 1) % N;               //#store
}

// ${c.noError}   //#crash
// ${c.stackRuns} //#crash`;

  return { loop, rule, polling, interrupt, ram };
};
