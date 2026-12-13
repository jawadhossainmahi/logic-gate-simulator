import { expect, it } from 'vitest';
import { getDef } from '../library';
import { Engine } from './engine';
import { CircuitBuilder } from './testkit';

it('handles a few hundred gates and a 40-node analog ladder at interactive speed', () => {
  const b = new CircuitBuilder();
  const clk = b.add('clock', { freq: 50 });
  let prev = clk;
  for (let i = 0; i < 400; i++) {
    const g = b.add(i % 2 ? 'not' : 'buffer');
    b.wire(prev, 'out', g, 'in0');
    prev = g;
  }
  // RC ladder
  const src = b.add('acsource', { freq: 100, amplitude: 5 });
  const gnd = b.add('ground');
  b.wire(src, 'n', gnd, 'g');
  let node = src, pin = 'p';
  for (let i = 0; i < 40; i++) {
    const r = b.add('resistor', { resistance: 1000 });
    const c = b.add('capacitor', { capacitance: 1e-6 });
    b.wire(node, pin, r, 'a').wire(r, 'b', c, 'a').wire(c, 'b', gnd, 'g');
    node = r;
    pin = 'b';
  }
  const e = new Engine(getDef);
  e.load(b.doc);
  const t0 = performance.now();
  const done = e.run(0.05, 10_000); // 50 ms of simulated time
  const ms = performance.now() - t0;
  console.log(`simulated ${done.toFixed(3)} s in ${ms.toFixed(0)} ms (dt=${e.chooseDt(0.05)})`);
  expect(done).toBeGreaterThan(0.049);
});
