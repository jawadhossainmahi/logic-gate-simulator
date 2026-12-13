import type { ComponentDef, Logic, PinDef, Props } from '../engine/types';
import { LX, LZ } from '../engine/types';
import { G, intProp } from './helpers';

export const andL = (v: Logic[]): Logic => {
  let unknown = false;
  for (const x of v) {
    if (x === 0) return 0;
    if (x !== 1) unknown = true;
  }
  return unknown ? LX : 1;
};
export const orL = (v: Logic[]): Logic => {
  let unknown = false;
  for (const x of v) {
    if (x === 1) return 1;
    if (x !== 0) unknown = true;
  }
  return unknown ? LX : 0;
};
export const xorL = (v: Logic[]): Logic => {
  let p = 0;
  for (const x of v) {
    if (x !== 0 && x !== 1) return LX;
    p ^= x;
  }
  return p as Logic;
};
export const notL = (x: Logic): Logic => (x === 0 ? 1 : x === 1 ? 0 : LX);
export const bufL = (x: Logic): Logic => (x === 0 || x === 1 ? x : LX);

type Shape = 'and' | 'or' | 'xor' | 'buf';

function gate(
  type: string,
  label: string,
  shape: Shape,
  bubble: boolean,
  fn: (v: Logic[]) => Logic,
  description: string,
  single = false,
): ComponentDef {
  const nIn = (p: Props) => (single ? 1 : intProp(p, 'inputs', 2, 8, 2));
  const size = (p: Props) => {
    const n = nIn(p);
    return { w: 80, h: single ? 40 : (n + 1) * G };
  };
  return {
    type,
    label,
    category: 'Gates',
    description,
    keywords: 'gate logic boolean',
    defaultProps: single ? {} : { inputs: 2 },
    propSchema: single ? [] : [{ key: 'inputs', label: 'Inputs', type: 'number', min: 2, max: 8, step: 1 }],
    size,
    pins: (p) => {
      const n = nIn(p);
      const { w, h } = size(p);
      const pins: PinDef[] = [];
      if (single) pins.push({ id: 'in0', x: 0, y: 20, side: 'left', kind: 'digital', dir: 'in' });
      else for (let i = 0; i < n; i++) pins.push({ id: `in${i}`, x: 0, y: (i + 1) * G, side: 'left', kind: 'digital', dir: 'in' });
      pins.push({ id: 'out', x: w, y: h / 2, side: 'right', kind: 'digital', dir: 'out' });
      return pins;
    },
    symbol: 'gate',
    meta: { shape, bubble },
    evaluate: (ctx) => {
      const n = nIn(ctx.props);
      const vals: Logic[] = [];
      for (let i = 0; i < n; i++) vals.push(ctx.get(`in${i}`));
      return { out: fn(vals) };
    },
  };
}

const triState: ComponentDef = {
  type: 'tristate',
  label: 'Tri-State Buffer',
  category: 'Gates',
  description: 'Passes IN to OUT when EN = 1, otherwise the output floats (Z). Use several to share a bus.',
  keywords: 'tri state bus enable buffer',
  defaultProps: { invert: false },
  propSchema: [{ key: 'invert', label: 'Inverting', type: 'boolean' }],
  size: () => ({ w: 80, h: 40 }),
  pins: () => [
    { id: 'in0', x: 0, y: 20, side: 'left', kind: 'digital', dir: 'in' },
    { id: 'en', label: 'EN', x: 40, y: 40, side: 'bottom', kind: 'digital', dir: 'in' },
    { id: 'out', x: 80, y: 20, side: 'right', kind: 'digital', dir: 'out' },
  ],
  symbol: 'gate',
  meta: { shape: 'buf', bubble: false, tri: true },
  evaluate: (ctx) => {
    const en = ctx.get('en');
    if (en === 0 || en === LZ) return { out: LZ };
    if (en !== 1) return { out: LX };
    const v = ctx.get('in0');
    return { out: ctx.props.invert ? notL(v) : bufL(v) };
  },
};

export const gates: ComponentDef[] = [
  gate('and', 'AND', 'and', false, andL, 'Output is 1 only when all inputs are 1.'),
  gate('or', 'OR', 'or', false, orL, 'Output is 1 when any input is 1.'),
  gate('not', 'NOT', 'buf', true, (v) => notL(v[0]), 'Inverter: output is the opposite of the input.', true),
  gate('nand', 'NAND', 'and', true, (v) => notL(andL(v)), 'NOT-AND: output is 0 only when all inputs are 1. Universal gate.'),
  gate('nor', 'NOR', 'or', true, (v) => notL(orL(v)), 'NOT-OR: output is 1 only when all inputs are 0. Universal gate.'),
  gate('xor', 'XOR', 'xor', false, xorL, 'Exclusive OR: 1 when an odd number of inputs are 1.'),
  gate('xnor', 'XNOR', 'xor', true, (v) => notL(xorL(v)), 'Exclusive NOR: 1 when an even number of inputs are 1.'),
  gate('buffer', 'Buffer', 'buf', false, (v) => bufL(v[0]), 'Copies its input to its output.', true),
  triState,
];
