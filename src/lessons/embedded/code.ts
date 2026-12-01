// Code shown beside each demo. A trailing //#tag marks the lines a step lights up.

export const loop = `const int SENSOR = A0;  // temperature sensor
const int FAN = 9;      // fan, through a transistor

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

export const rule = `// one limit
if (temp > 28) fan = HIGH;             //#s-on
else fan = LOW;                        //#s-off

// two limits, with a gap between them
if (temp > 29) fan = HIGH;             //#g-on
else if (temp < 27) fan = LOW;         //#g-off
// from 27 to 29: leave it as it was   //#g-keep

digitalWrite(FAN, fan);                //#write`;

export const polling = `void loop() {
  if (digitalRead(BUTTON) == LOW) {    //#p-read
    presses++;                         //#p-hit
  }
  delay(1000);  // not looking here    //#p-busy
}`;

export const interrupt = `volatile int presses = 0;

// runs the moment the pin falls
void onPress() {                       //#i-isr
  presses++;                           //#i-isr
}

void setup() {
  attachInterrupt(digitalPinToInterrupt(BUTTON), onPress, FALLING); //#i-attach
}

void loop() {
  delay(1000);  // busy, and that's fine
}`;

export const ram = `// Arduino Uno: 2,048 bytes of RAM in all
float history[N];  // 4 bytes per reading  //#array
int next = 0;

void loop() {
  history[next] = readTemp();          //#store
  next = (next + 1) % N;               //#store
}

// out of RAM? there's no error message   //#crash
// the stack runs into history, the chip resets //#crash`;
