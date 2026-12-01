// A TMP36-style sensor on a 5 V Arduino: 0.5 V at 0 °C, 10 mV per degree, read by a 10-bit ADC.
export const VREF = 5;
export const STEPS = 1024;
export const LIMIT = 28;

export const voltsAt = (temp: number) => temp / 100 + 0.5;
export const rawAt = (temp: number) => Math.max(0, Math.min(STEPS - 1, Math.round((voltsAt(temp) * STEPS) / VREF)));
export const voltsOf = (raw: number) => (raw * VREF) / STEPS;
export const tempOf = (raw: number) => (voltsOf(raw) - 0.5) * 100;
export const deg = (t: number) => `${t.toFixed(1)} °C`;
export const secs = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
