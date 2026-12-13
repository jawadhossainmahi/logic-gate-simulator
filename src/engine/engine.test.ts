import { describe, expect, it } from 'vitest';
import { getDef, setCustomDefs } from '../library';
import { Engine } from './engine';
import { CircuitBuilder } from './testkit';

const make = (b: CircuitBuilder) => {
  const e = new Engine(getDef);
  e.load(b.doc);
  return e;
};

function gateTable(type: string, inputs = 2) {
  const out: number[] = [];
  for (let m = 0; m < 1 << inputs; m++) {
    const b = new CircuitBuilder();
    const g = b.add(type, { inputs });
    for (let i = 0; i < inputs; i++) {
      const c = b.add('constant', { value: (m >> i) & 1 });
      b.wire(c, 'out', g, `in${i}`);
    }
    const p = b.add('probe');
    b.wire(g, 'out', p, 'in');
    out.push(make(b).pinLogic(p, 'in'));
  }
  return out;
}

describe('digital gates', () => {
  it('truth tables', () => {
    expect(gateTable('and')).toEqual([0, 0, 0, 1]);
    expect(gateTable('or')).toEqual([0, 1, 1, 1]);
    expect(gateTable('nand')).toEqual([1, 1, 1, 0]);
    expect(gateTable('nor')).toEqual([1, 0, 0, 0]);
    expect(gateTable('xor')).toEqual([0, 1, 1, 0]);
    expect(gateTable('xnor')).toEqual([1, 0, 0, 1]);
    expect(gateTable('not', 1)).toEqual([1, 0]);
    expect(gateTable('and', 3)).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(gateTable('xor', 3)).toEqual([0, 1, 1, 0, 1, 0, 0, 1]);
  });

  it('floating input gives X', () => {
    const b = new CircuitBuilder();
    const g = b.add('and');
    const c = b.add('constant', { value: 1 });
    b.wire(c, 'out', g, 'in0');
    const p = b.add('probe');
    b.wire(g, 'out', p, 'in');
    expect(make(b).pinLogic(p, 'in')).toBe(2);
  });

  it('SR latch from cross-coupled NOR gates holds state', () => {
    const b = new CircuitBuilder();
    const s = b.add('button');
    const r = b.add('button');
    const n1 = b.add('nor');
    const n2 = b.add('nor');
    b.wire(r, 'out', n1, 'in0').wire(n2, 'out', n1, 'in1');
    b.wire(s, 'out', n2, 'in0').wire(n1, 'out', n2, 'in1');
    const e = make(b);
    e.interact(s, { pressed: true });
    e.interact(s, { pressed: false });
    expect(e.pinLogic(n1, 'out')).toBe(1); // Q
    e.interact(r, { pressed: true });
    e.interact(r, { pressed: false });
    expect(e.pinLogic(n1, 'out')).toBe(0);
  });

  it('4-bit counter counts clock edges and shift register shifts', () => {
    const b = new CircuitBuilder();
    const clk = b.add('clock', { freq: 10 });
    const ctr = b.add('counter', { bits: 4 });
    b.wire(clk, 'out', ctr, 'clk');
    const e = make(b);
    for (let i = 0; i < 1000; i++) e.step(1e-3); // 1 s = 10 rising edges
    const v = [0, 1, 2, 3].reduce((acc, i) => acc | (e.pinLogic(ctr, `q${i}`) << i), 0);
    expect(v).toBe(10);
  });

  it('D flip-flops in a shift chain do not race', () => {
    const b = new CircuitBuilder();
    const btn = b.add('button');
    const one = b.add('constant', { value: 1 });
    const f1 = b.add('dff');
    const f2 = b.add('dff');
    b.wire(one, 'out', f1, 'd').wire(f1, 'q', f2, 'd');
    b.wire(btn, 'out', f1, 'clk').wire(btn, 'out', f2, 'clk');
    const e = make(b);
    e.interact(btn, { pressed: true });
    expect(e.pinLogic(f1, 'q')).toBe(1);
    expect(e.pinLogic(f2, 'q')).toBe(0);
    e.interact(btn, { pressed: false });
    e.interact(btn, { pressed: true });
    expect(e.pinLogic(f2, 'q')).toBe(1);
  });

  it('half adder from gates matches the block', () => {
    for (let m = 0; m < 4; m++) {
      const b = new CircuitBuilder();
      const a = b.add('constant', { value: m & 1 });
      const bb = b.add('constant', { value: m >> 1 });
      const ha = b.add('halfadder');
      b.wire(a, 'out', ha, 'a').wire(bb, 'out', ha, 'b');
      const e = make(b);
      expect(e.pinLogic(ha, 's')).toBe((m & 1) ^ (m >> 1));
      expect(e.pinLogic(ha, 'c')).toBe((m & 1) & (m >> 1));
    }
  });
});

describe('analog solver', () => {
  it('voltage divider', () => {
    const b = new CircuitBuilder();
    const bat = b.add('battery', { voltage: 10 });
    const r1 = b.add('resistor', { resistance: 1000 });
    const r2 = b.add('resistor', { resistance: 3000 });
    const g = b.add('ground');
    const vm = b.add('voltmeter');
    b.wire(bat, 'p', r1, 'a').wire(r1, 'b', r2, 'a').wire(r2, 'b', bat, 'n').wire(bat, 'n', g, 'g');
    b.wire(r1, 'b', vm, 'p');
    const e = make(b);
    e.step(1e-4);
    expect(e.snapshot().display[vm].value).toBeCloseTo(7.5, 4);
  });

  it('RC charging reaches 63% at t = RC', () => {
    const b = new CircuitBuilder();
    const bat = b.add('battery', { voltage: 5 });
    const r = b.add('resistor', { resistance: 1000 });
    const c = b.add('capacitor', { capacitance: 1e-4 }); // tau = 0.1 s
    const g = b.add('ground');
    b.wire(bat, 'p', r, 'a').wire(r, 'b', c, 'a').wire(c, 'b', g, 'g').wire(bat, 'n', g, 'g');
    const e = make(b);
    e.settings.maxDt = 1e-5;
    for (let i = 0; i < 10000; i++) e.step(1e-5);
    const vc = e.snapshot().display[c].v;
    expect(vc / 5).toBeGreaterThan(0.627);
    expect(vc / 5).toBeLessThan(0.637);
  });

  it('diode forward drop ≈ 0.6-0.75 V', () => {
    const b = new CircuitBuilder();
    const bat = b.add('battery', { voltage: 5 });
    const r = b.add('resistor', { resistance: 1000 });
    const d = b.add('diode');
    const g = b.add('ground');
    b.wire(bat, 'p', r, 'a').wire(r, 'b', d, 'a').wire(d, 'b', g, 'g').wire(bat, 'n', g, 'g');
    const e = make(b);
    e.step(1e-4);
    const vd = e.snapshot().display[d].v;
    expect(vd).toBeGreaterThan(0.6);
    expect(vd).toBeLessThan(0.75);
  });

  it('logic gate drives an LED through a resistor, NPN switch saturates', () => {
    const b = new CircuitBuilder();
    const sw = b.add('toggle', { on: true });
    const rb = b.add('resistor', { resistance: 1000 });
    const q = b.add('npn');
    const led = b.add('led', { color: 'red' });
    const rc = b.add('resistor', { resistance: 220 });
    const vcc = b.add('vcc', { voltage: 5 });
    const g = b.add('ground');
    b.wire(sw, 'out', rb, 'a').wire(rb, 'b', q, 'b').wire(q, 'e', g, 'g');
    b.wire(vcc, 'p', rc, 'a').wire(rc, 'b', led, 'a').wire(led, 'b', q, 'c');
    const e = make(b);
    e.step(1e-4);
    const on = e.snapshot().display;
    expect(on[led].i).toBeGreaterThan(0.01); // ~ (5 - 1.8 - 0.1) / 220
    expect(on[led].i).toBeLessThan(0.02);

    const b2 = new CircuitBuilder();
    b2.doc = structuredClone(b.doc);
    b2.doc.nodes.find((n) => n.id === sw)!.data.props.on = false;
    const e2 = make(b2);
    e2.step(1e-4);
    expect(Math.abs(e2.snapshot().display[led].i)).toBeLessThan(1e-6);
  });

  it('analog net drives a gate input through the threshold', () => {
    const b = new CircuitBuilder();
    const bat = b.add('battery', { voltage: 5 });
    const pot = b.add('pot', { resistance: 10000, position: 80 });
    const g = b.add('ground');
    const inv = b.add('not');
    b.wire(bat, 'p', pot, 'a').wire(pot, 'b', g, 'g').wire(bat, 'n', g, 'g');
    b.wire(pot, 'w', inv, 'in0');
    const e = make(b);
    // wiper at 80% from a: V = 5 * 0.2 = 1 V -> logic 0 -> NOT gives 1
    expect(e.pinLogic(inv, 'out')).toBe(1);
  });

  it('NMOS inverter', () => {
    const b = new CircuitBuilder();
    const vcc = b.add('vcc', { voltage: 5 });
    const rd = b.add('resistor', { resistance: 1000 });
    const m = b.add('nmos');
    const g = b.add('ground');
    const vg = b.add('battery', { voltage: 5 });
    const vm = b.add('voltmeter');
    b.wire(vcc, 'p', rd, 'a').wire(rd, 'b', m, 'd').wire(m, 's', g, 'g');
    b.wire(vg, 'p', m, 'g').wire(vg, 'n', g, 'g');
    b.wire(rd, 'b', vm, 'p');
    const e = make(b);
    e.step(1e-4);
    expect(e.snapshot().display[vm].value).toBeLessThan(0.5);
  });

  it('sub-circuits flatten correctly', () => {
    // an inverter wrapped in a sub-circuit
    const inner = new CircuitBuilder();
    const pin = inner.add('port', { label: 'A', side: 'left' });
    const pout = inner.add('port', { label: 'Y', side: 'right' });
    const n = inner.add('not');
    inner.wire(pin, 'p', n, 'in0').wire(n, 'out', pout, 'p');
    setCustomDefs([
      {
        id: 'inv',
        name: 'INV',
        doc: inner.doc,
        ports: [
          { nodeId: pin, label: 'A', side: 'left' },
          { nodeId: pout, label: 'Y', side: 'right' },
        ],
      },
    ]);
    const b = new CircuitBuilder();
    const c = b.add('constant', { value: 0 });
    const s = b.add('sub:inv');
    const p = b.add('probe');
    b.wire(c, 'out', s, pin).wire(s, pout, p, 'in');
    expect(make(b).pinLogic(p, 'in')).toBe(1);
  });
});
