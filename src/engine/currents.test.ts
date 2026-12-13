import { expect, it } from 'vitest';
import { getDef } from '../library';
import { Engine } from './engine';
import { CircuitBuilder } from './testkit';

const current = (e: Engine, edgeId: string) => {
  const s = e.snapshot();
  e.step(1e-4); // currents are recorded on the next step after a snapshot request
  return e.snapshot().edgeCurrent[e.edgeIndex[edgeId]] ?? s.edgeCurrent[e.edgeIndex[edgeId]];
};

it('series loop: every wire carries the same current, in the + -> − direction', () => {
  const b = new CircuitBuilder();
  const bat = b.add('battery', { voltage: 10 });
  const r = b.add('resistor', { resistance: 1000 });
  const g = b.add('ground');
  b.wire(bat, 'p', r, 'a'); // e1: battery+ -> resistor   (current flows source->target: +)
  b.wire(g, 'g', r, 'b'); //   e2: drawn from ground to resistor, current flows resistor->ground: −
  b.wire(bat, 'n', g, 'g'); // e3: battery− -> ground, current flows ground->battery−: −
  const e = new Engine(getDef);
  e.load(b.doc);
  e.step(1e-4);
  const ids = b.doc.edges.map((x) => x.id);
  expect(current(e, ids[0])).toBeCloseTo(0.01, 6);
  expect(current(e, ids[1])).toBeCloseTo(-0.01, 6);
  expect(current(e, ids[2])).toBeCloseTo(-0.01, 6);
});

it('parallel branches split the current (KCL at a junction)', () => {
  const b = new CircuitBuilder();
  const bat = b.add('battery', { voltage: 6 });
  const j = b.add('junction');
  const r1 = b.add('resistor', { resistance: 1000 });
  const r2 = b.add('resistor', { resistance: 2000 });
  const g = b.add('ground');
  b.wire(bat, 'p', j, 'p').wire(j, 'p', r1, 'a').wire(j, 'p', r2, 'a');
  b.wire(r1, 'b', g, 'g').wire(r2, 'b', g, 'g').wire(bat, 'n', g, 'g');
  const e = new Engine(getDef);
  e.load(b.doc);
  e.step(1e-4);
  const ids = b.doc.edges.map((x) => x.id);
  expect(current(e, ids[0])).toBeCloseTo(0.009, 6); // total 6/1k + 6/2k
  expect(current(e, ids[1])).toBeCloseTo(0.006, 6);
  expect(current(e, ids[2])).toBeCloseTo(0.003, 6);
});

it('logic output driving an LED shows its current on the wire', () => {
  const b = new CircuitBuilder();
  const sw = b.add('toggle', { on: true });
  const r = b.add('resistor', { resistance: 220 });
  const led = b.add('led');
  const g = b.add('ground');
  b.wire(sw, 'out', r, 'a').wire(r, 'b', led, 'a').wire(led, 'b', g, 'g');
  const e = new Engine(getDef);
  e.load(b.doc);
  e.step(1e-4);
  const i = current(e, b.doc.edges[0].id);
  expect(i).toBeGreaterThan(0.01);
  expect(i).toBeLessThan(0.02);
});

it('return current through a ground symbol shows on its wire (VCC rail returns via ground)', () => {
  const b = new CircuitBuilder();
  const vcc = b.add('vcc', { voltage: 5 });
  const r = b.add('resistor', { resistance: 500 });
  const g = b.add('ground');
  b.wire(vcc, 'p', r, 'a').wire(r, 'b', g, 'g');
  const e = new Engine(getDef);
  e.load(b.doc);
  e.step(1e-4);
  expect(current(e, b.doc.edges[1].id)).toBeCloseTo(0.01, 6);
});

/** two wires in parallel between the same pair of pins (a loop inside one net) */
function parallelWires(lenShort: number, lenLong: number) {
  const b = new CircuitBuilder();
  // battery at (0,0): + pin at (30,0); resistor a pin at (x,0)
  const bat = b.add('battery', { voltage: 10 }, 0, 0);
  const j1 = b.add('junction', {}, 20, -10 - 0); // pin at (30,0)
  const j2 = b.add('junction', {}, 20 + lenShort, -10); // pin at (30+lenShort, 0)
  const j3 = b.add('junction', {}, 20, -10 - lenLong / 2); // detour up...
  const j4 = b.add('junction', {}, 20 + lenShort, -10 - lenLong / 2);
  const r = b.add('resistor', { resistance: 1000 }, 30 + lenShort, -20); // pin a at (30+lenShort, 0)
  const g = b.add('ground', {}, 10, 120);
  b.wire(bat, 'p', j1, 'p');
  b.wire(j1, 'p', j2, 'p'); // short path
  b.wire(j1, 'p', j3, 'p').wire(j3, 'p', j4, 'p').wire(j4, 'p', j2, 'p'); // long detour
  b.wire(j2, 'p', r, 'a').wire(r, 'b', g, 'g').wire(bat, 'n', g, 'g');
  return b;
}

it('current divides between parallel wires inversely to their length (loops inside a net)', () => {
  const b = parallelWires(100, 200);
  const e = new Engine(getDef);
  e.load(b.doc);
  e.step(1e-4);
  const ids = b.doc.edges.map((x) => x.id);
  const total = current(e, ids[0]);
  const short = current(e, ids[1]);
  const long = current(e, ids[3]);
  expect(total).toBeCloseTo(0.01, 6);
  // KCL: both paths together carry the full current
  expect(short + long).toBeCloseTo(total, 9);
  // short path: 100 px + 10 stub; long path: 100 + 100 + 100 px + 3 stubs
  const rs = 110,
    rl = 330;
  expect(short / total).toBeCloseTo(rl / (rs + rl), 6);
  expect(long / total).toBeCloseTo(rs / (rs + rl), 6);
  // the whole detour carries the same current
  expect(current(e, ids[2])).toBeCloseTo(long, 9);
  expect(current(e, ids[4])).toBeCloseTo(long, 9);
});

it('two identical wires between the same pins share the current equally', () => {
  const b = new CircuitBuilder();
  const bat = b.add('battery', { voltage: 5 });
  const r = b.add('resistor', { resistance: 500 });
  const g = b.add('ground');
  b.wire(bat, 'p', r, 'a').wire(bat, 'p', r, 'a'); // duplicate wire
  b.wire(r, 'b', g, 'g').wire(bat, 'n', g, 'g');
  const e = new Engine(getDef);
  e.load(b.doc);
  e.step(1e-4);
  const ids = b.doc.edges.map((x) => x.id);
  expect(current(e, ids[0])).toBeCloseTo(0.005, 6);
  expect(current(e, ids[1])).toBeCloseTo(0.005, 6);
});
