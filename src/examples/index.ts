import { CircuitBuilder } from '../engine/testkit';
import type { CircuitDoc } from '../engine/types';

export interface Example {
  name: string;
  description: string;
  build(): CircuitDoc;
}

export const examples: Example[] = [
  {
    name: 'Half adder (gates)',
    description: 'XOR gives the sum, AND gives the carry.',
    build() {
      const b = new CircuitBuilder();
      const A = b.add('toggle', { label: 'A' }, 0, 20);
      const B = b.add('toggle', { label: 'B' }, 0, 140);
      const x = b.add('xor', { inputs: 2 }, 160, 10);
      const a = b.add('and', { inputs: 2 }, 160, 130);
      const S = b.add('probe', { label: 'S', color: 'green' }, 320, 20);
      const C = b.add('probe', { label: 'C', color: 'red' }, 320, 140);
      b.wire(A, 'out', x, 'in0').wire(B, 'out', x, 'in1').wire(A, 'out', a, 'in0').wire(B, 'out', a, 'in1');
      b.wire(x, 'out', S, 'in').wire(a, 'out', C, 'in');
      return b.doc;
    },
  },
  {
    name: 'SR latch (NOR gates)',
    description: 'Two cross-coupled NOR gates remember one bit.',
    build() {
      const b = new CircuitBuilder();
      const S = b.add('button', { label: 'SET' }, 0, 140);
      const R = b.add('button', { label: 'RESET' }, 0, 0);
      const n1 = b.add('nor', { inputs: 2 }, 160, -10);
      const n2 = b.add('nor', { inputs: 2 }, 160, 130);
      const Q = b.add('probe', { label: 'Q', color: 'green' }, 340, 0);
      const NQ = b.add('probe', { label: 'Q̄', color: 'red' }, 340, 140);
      b.wire(R, 'out', n1, 'in0').wire(n2, 'out', n1, 'in1');
      b.wire(n1, 'out', n2, 'in0').wire(S, 'out', n2, 'in1');
      b.wire(n1, 'out', Q, 'in').wire(n2, 'out', NQ, 'in');
      return b.doc;
    },
  },
  {
    name: '4-bit counter + hex display',
    description: 'A clock drives a binary counter, shown on a hex display and a logic analyzer.',
    build() {
      const b = new CircuitBuilder();
      const clk = b.add('clock', { freq: 2, label: 'CLK' }, 0, 160);
      const ctr = b.add('counter', { bits: 4 }, 120, 0);
      const hex = b.add('hexdisplay', { color: 'red' }, 320, -30);
      const la = b.add('analyzer', { channels: 5, timeDiv: 1 }, 120, 220);
      b.wire(clk, 'out', ctr, 'clk');
      for (let i = 0; i < 4; i++) b.wire(ctr, `q${i}`, hex, `d${i}`).wire(ctr, `q${i}`, la, `d${i + 1}`);
      b.wire(clk, 'out', la, 'd0');
      return b.doc;
    },
  },
  {
    name: '4-bit adder with DIP switches',
    description: 'Set A and B with the DIP switches; the result is shown in decimal.',
    build() {
      const b = new CircuitBuilder();
      const A = b.add('dip', { bits: 4, value: 5, label: 'A' }, 0, 0);
      const B = b.add('dip', { bits: 4, value: 3, label: 'B' }, 0, 140);
      const add = b.add('adder', { bits: 4 }, 160, 0);
      const out = b.add('decimal', { bits: 5 }, 360, 20);
      const da = b.add('decimal', { bits: 4 }, -160, 0);
      const db = b.add('decimal', { bits: 4 }, -160, 140);
      for (let i = 0; i < 4; i++) {
        b.wire(A, `q${i}`, add, `a${i}`).wire(B, `q${i}`, add, `b${i}`);
        b.wire(A, `q${i}`, da, `d${i}`).wire(B, `q${i}`, db, `d${i}`);
        b.wire(add, `s${i}`, out, `d${i}`);
      }
      b.wire(add, 'cout', out, 'd4');
      return b.doc;
    },
  },
  {
    name: 'LED with resistor (analog)',
    description: 'Ohm’s law: (9 V − 1.8 V) / 330 Ω ≈ 22 mA. Try 10 Ω to burn the LED!',
    build() {
      const b = new CircuitBuilder();
      const bat = b.add('battery', { voltage: 9 }, 0, 40);
      const sw = b.add('spst', { closed: true }, 80, -20);
      const r = b.add('resistor', { resistance: 330 }, 200, -20);
      const am = b.add('ammeter', {}, 320, -30);
      const led = b.add('led', { color: 'red' }, 460, 80, 90);
      const g = b.add('ground', {}, 10, 180);
      b.wire(bat, 'p', sw, 'a').wire(sw, 'b', r, 'a').wire(r, 'b', am, 'p').wire(am, 'n', led, 'a');
      b.wire(led, 'b', g, 'g').wire(bat, 'n', g, 'g');
      return b.doc;
    },
  },
  {
    name: 'RC charging (oscilloscope)',
    description: 'A 1 Hz square wave charges a capacitor through a resistor (τ = RC = 0.1 s).',
    build() {
      const b = new CircuitBuilder();
      const src = b.add('acsource', { wave: 'square', freq: 1, amplitude: 2.5, offset: 2.5 }, 0, 40);
      const r = b.add('resistor', { resistance: 1000 }, 100, -20);
      const c = b.add('capacitor', { capacitance: 1e-4 }, 240, 60, 90);
      const g = b.add('ground', {}, 10, 180);
      const scope = b.add('scope', { timeDiv: 0.2, voltsDiv: 1, offset: -2.5 }, 360, -40);
      b.wire(src, 'p', r, 'a').wire(r, 'b', c, 'a').wire(c, 'b', g, 'g').wire(src, 'n', g, 'g');
      b.wire(src, 'p', scope, 'ch1').wire(r, 'b', scope, 'ch2');
      return b.doc;
    },
  },
  {
    name: 'Logic gate drives a transistor (mixed)',
    description: 'A digital clock switches an NPN transistor, which turns on an LED.',
    build() {
      const b = new CircuitBuilder();
      const clk = b.add('clock', { freq: 1, label: 'CLK' }, 0, 80);
      const rb = b.add('resistor', { resistance: 1000 }, 100, 80);
      const q = b.add('npn', { beta: 100 }, 220, 60);
      const led = b.add('led', { color: 'green' }, 230, -60, 90);
      const rc = b.add('resistor', { resistance: 220 }, 230, -180, 90);
      const vcc = b.add('vcc', { voltage: 5 }, 240, -240);
      const g = b.add('ground', {}, 240, 180);
      const p = b.add('probe', { color: 'yellow', label: 'logic' }, 100, 160);
      b.wire(clk, 'out', rb, 'a').wire(rb, 'b', q, 'b').wire(q, 'e', g, 'g');
      b.wire(vcc, 'p', rc, 'a').wire(rc, 'b', led, 'a').wire(led, 'b', q, 'c');
      b.wire(clk, 'out', p, 'in');
      return b.doc;
    },
  },
  {
    name: 'Potentiometer → logic threshold',
    description: 'Turn the pot: above 2.5 V the NOT gate input reads as 1.',
    build() {
      const b = new CircuitBuilder();
      const bat = b.add('battery', { voltage: 5 }, 0, 20);
      const pot = b.add('pot', { resistance: 10000, position: 30 }, 100, -40);
      const g = b.add('ground', {}, 10, 160);
      const vm = b.add('voltmeter', {}, 240, 60);
      const inv = b.add('not', {}, 240, 160);
      const p = b.add('probe', { label: 'NOT', color: 'green' }, 380, 160);
      b.wire(bat, 'p', pot, 'a').wire(pot, 'b', g, 'g').wire(bat, 'n', g, 'g');
      b.wire(pot, 'w', vm, 'p').wire(pot, 'w', inv, 'in0').wire(inv, 'out', p, 'in');
      return b.doc;
    },
  },
  {
    name: 'Ripple counter (T flip-flops)',
    description: 'Each T flip-flop halves the frequency of the previous one.',
    build() {
      const b = new CircuitBuilder();
      const clk = b.add('clock', { freq: 4, label: 'CLK' }, 0, 40);
      const one = b.add('constant', { value: 1 }, 0, -60);
      const ffs = [0, 1, 2].map((i) => b.add('tff', { edge: 'falling' }, 120 + i * 140, 0));
      const la = b.add('analyzer', { channels: 4, timeDiv: 0.5 }, 120, 160);
      b.wire(clk, 'out', ffs[0], 'clk').wire(clk, 'out', la, 'd0');
      ffs.forEach((f, i) => {
        b.wire(one, 'out', f, 't');
        if (i > 0) b.wire(ffs[i - 1], 'q', f, 'clk');
        b.wire(f, 'q', la, `d${i + 1}`);
      });
      return b.doc;
    },
  },
];
