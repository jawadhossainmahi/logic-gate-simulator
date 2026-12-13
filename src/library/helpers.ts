import type { Category, ComponentDef, DigitalCtx, DisplayCtx, Logic, PinDef, PropField, Props } from '../engine/types';
import { LX } from '../engine/types';

export const G = 20; // pin pitch in px

export const toLogic = (b: boolean): Logic => (b ? 1 : 0);
export const isKnown = (v: Logic) => v === 0 || v === 1;

/** value of bits (LSB first). null if any bit is X/Z */
export function bitsToNum(vals: Logic[]): number | null {
  let n = 0;
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    if (v === 1) n |= 1 << i;
    else if (v !== 0) return null;
  }
  return n;
}

export function numToBits(n: number, count: number): Logic[] {
  const out: Logic[] = [];
  for (let i = 0; i < count; i++) out.push(((n >> i) & 1) as Logic);
  return out;
}

export const range = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

/** read a bus of pins */
export const readBus = (ctx: DigitalCtx, ids: string[]) => ids.map((id) => ctx.get(id));

/** assign bus values to an output record */
export function writeBus(out: Record<string, Logic>, ids: string[], vals: Logic[]) {
  ids.forEach((id, i) => (out[id] = vals[i]));
  return out;
}

export const allX = (ids: string[]) => {
  const o: Record<string, Logic> = {};
  for (const id of ids) o[id] = LX;
  return o;
};

/** rising (or falling) edge detector, keeps last clock in state[key] */
export function edge(state: any, clk: Logic, falling = false, key = '_clk'): boolean {
  const prev = state[key];
  state[key] = clk;
  return falling ? prev === 1 && clk === 0 : prev === 0 && clk === 1;
}

/** active-high control pin: unconnected (Z) counts as inactive */
export const active = (v: Logic) => v === 1;

export interface ChipSpec {
  type: string;
  label: string;
  category: Category;
  title?: string | ((p: Props) => string);
  description?: string;
  keywords?: string;
  defaultProps?: Props;
  propSchema?: PropField[];
  inputs: (p: Props) => string[];
  outputs: (p: Props) => string[];
  top?: (p: Props) => string[];
  bottom?: (p: Props) => string[];
  clocks?: string[];
  width?: number;
  labels?: Record<string, string>;
  initState?(p: Props): any;
  evaluate(ctx: DigitalCtx): Record<string, Logic>;
  display?(ctx: DisplayCtx): any;
  tick?: ComponentDef['tick'];
  maxFreq?: ComponentDef['maxFreq'];
  interact?: ComponentDef['interact'];
  symbol?: string;
  meta?: Record<string, any>;
}

export function chipLayout(spec: Pick<ChipSpec, 'inputs' | 'outputs' | 'top' | 'bottom' | 'width'>, p: Props) {
  const ins = spec.inputs(p);
  const outs = spec.outputs(p);
  const top = spec.top?.(p) ?? [];
  const bottom = spec.bottom?.(p) ?? [];
  const rows = Math.max(ins.length, outs.length, 2);
  // extra room above/below for the labels of top/bottom pins
  const padTop = top.length ? G : 0;
  const padBottom = bottom.length ? G : 0;
  const h = (rows + 1) * G + padTop + padBottom;
  const w = Math.max(spec.width ?? 100, (Math.max(top.length, bottom.length) + 1) * G);
  return { ins, outs, top, bottom, rows, w, h, padTop };
}

export function chip(spec: ChipSpec): ComponentDef {
  const pins = (p: Props): PinDef[] => {
    const { ins, outs, top, bottom, rows, w, h, padTop } = chipLayout(spec, p);
    const lbl = (id: string) => spec.labels?.[id] ?? id;
    const offIn = padTop + ((rows - ins.length) * G) / 2;
    const offOut = padTop + ((rows - outs.length) * G) / 2;
    const list: PinDef[] = [];
    ins.forEach((id, i) =>
      list.push({ id, label: lbl(id), x: 0, y: offIn + (i + 1) * G, side: 'left', kind: 'digital', dir: 'in', clock: spec.clocks?.includes(id) }),
    );
    outs.forEach((id, i) =>
      list.push({ id, label: lbl(id), x: w, y: offOut + (i + 1) * G, side: 'right', kind: 'digital', dir: 'out' }),
    );
    const offTop = (w - (top.length + 1) * G) / 2;
    top.forEach((id, i) => list.push({ id, label: lbl(id), x: offTop + (i + 1) * G, y: 0, side: 'top', kind: 'digital', dir: 'in' }));
    const offBot = (w - (bottom.length + 1) * G) / 2;
    bottom.forEach((id, i) =>
      list.push({ id, label: lbl(id), x: offBot + (i + 1) * G, y: h, side: 'bottom', kind: 'digital', dir: 'in', clock: spec.clocks?.includes(id) }),
    );
    return list;
  };
  return {
    type: spec.type,
    label: spec.label,
    category: spec.category,
    description: spec.description,
    keywords: spec.keywords,
    defaultProps: spec.defaultProps ?? {},
    propSchema: spec.propSchema,
    size: (p) => {
      const { w, h } = chipLayout(spec, p);
      return { w, h };
    },
    pins,
    symbol: spec.symbol ?? 'chip',
    title: typeof spec.title === 'string' ? spec.title : undefined,
    meta: { ...(spec.meta ?? {}), titleFn: typeof spec.title === 'function' ? spec.title : undefined },
    initState: spec.initState,
    evaluate: spec.evaluate,
    display: spec.display,
    tick: spec.tick,
    maxFreq: spec.maxFreq,
    interact: spec.interact,
  };
}

export const bitsField = (label = 'Bits', min = 1, max = 8): PropField => ({ key: 'bits', label, type: 'number', min, max, step: 1 });

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const intProp = (p: Props, key: string, lo: number, hi: number, def: number) => {
  const v = Math.round(Number(p[key]));
  return Number.isFinite(v) ? clamp(v, lo, hi) : def;
};

/** two-terminal analog part pins: a (left), b (right) */
export const twoTerminal = (w = 80, h = 40, a = 'a', b = 'b', la?: string, lb?: string): PinDef[] => [
  { id: a, label: la, x: 0, y: h / 2, side: 'left', kind: 'analog' },
  { id: b, label: lb, x: w, y: h / 2, side: 'right', kind: 'analog' },
];

/** vertical source pins: p (top, +), n (bottom, −) */
export const verticalSource = (w = 60, h = 80): PinDef[] => [
  { id: 'p', label: '+', x: w / 2, y: 0, side: 'top', kind: 'analog' },
  { id: 'n', label: '−', x: w / 2, y: h, side: 'bottom', kind: 'analog' },
];
