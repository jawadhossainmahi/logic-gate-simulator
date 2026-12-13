import type { ComponentDef, DisplayCtx, PinDef } from '../engine/types';
import { G, intProp, range } from './helpers';

const SAMPLES = 240;

const probePins = (w: number, h: number): PinDef[] => [
  { id: 'p', label: '+', x: 0, y: h / 2, side: 'left', kind: 'probe' },
  { id: 'n', label: '−', x: w, y: h / 2, side: 'right', kind: 'probe' },
];

const voltmeter: ComponentDef = {
  type: 'voltmeter',
  label: 'Voltmeter',
  category: 'Instruments',
  description: 'Shows V(+) − V(−). Leave − unconnected to measure against ground. Draws no current.',
  keywords: 'voltmeter voltage meter multimeter measure',
  defaultProps: {},
  size: () => ({ w: 100, h: 60 }),
  pins: () => probePins(100, 60),
  symbol: 'meter',
  meta: { unit: 'V' },
  display: (ctx) => {
    const p = ctx.volt('p');
    const n = ctx.volt('n');
    return { value: p - (Number.isNaN(n) ? 0 : n) };
  },
};

const ammeter: ComponentDef = {
  type: 'ammeter',
  label: 'Ammeter',
  category: 'Instruments',
  description: 'Measures the current flowing from + to −. Place it in series (it is a 0 Ω wire).',
  keywords: 'ammeter current meter multimeter measure',
  defaultProps: {},
  size: () => ({ w: 100, h: 60 }),
  pins: () => [
    { id: 'p', label: '+', x: 0, y: 30, side: 'left', kind: 'analog' },
    { id: 'n', label: '−', x: 100, y: 30, side: 'right', kind: 'analog' },
  ],
  symbol: 'meter',
  meta: { unit: 'A' },
  analog: {
    branches: () => 1,
    stamp: (s, el) => s.voltageSource(el.n.p, el.n.n, el.vs[0], 0),
    commit: (s, el) => (el.state.i = s.branch(el.vs[0])),
  },
  display: (ctx) => ({ value: ctx.state.i ?? 0 }),
};

const TEST_I = 1e-3;
const ohmmeter: ComponentDef = {
  type: 'ohmmeter',
  label: 'Ohmmeter',
  category: 'Instruments',
  description: 'Measures resistance by pushing 1 mA through the part. Only use it on unpowered parts.',
  keywords: 'ohmmeter resistance meter multimeter measure continuity',
  defaultProps: {},
  size: () => ({ w: 100, h: 60 }),
  pins: () => [
    { id: 'p', label: '+', x: 0, y: 30, side: 'left', kind: 'analog' },
    { id: 'n', label: '−', x: 100, y: 30, side: 'right', kind: 'analog' },
  ],
  symbol: 'meter',
  meta: { unit: 'Ω' },
  analog: {
    stamp: (s, el) => s.current(el.n.n, el.n.p, TEST_I),
    commit: (s, el) => (el.state.r = (s.v(el.n.p) - s.v(el.n.n)) / TEST_I),
  },
  display: (ctx) => {
    const r = ctx.state.r ?? Infinity;
    return { value: r > 1e8 ? Infinity : r };
  },
};

/** circular buffer helper */
function pushSample(buf: number[], idx: number, v: number) {
  buf[idx % SAMPLES] = v;
}
function ordered(buf: number[], idx: number): number[] {
  const out: number[] = [];
  const n = Math.min(idx, SAMPLES);
  const start = idx - n;
  for (let i = start; i < idx; i++) out.push(buf[i % SAMPLES]);
  return out;
}

const scope: ComponentDef = {
  type: 'scope',
  label: 'Oscilloscope',
  category: 'Instruments',
  description: 'Plots the voltage of CH1 (green) and CH2 (yellow) against time, relative to ground.',
  keywords: 'oscilloscope scope plot waveform graph probe',
  defaultProps: { timeDiv: 0.1, voltsDiv: 1, offset: 0 },
  propSchema: [
    { key: 'timeDiv', label: 'Time / div', type: 'number', min: 1e-6, step: 0.01, unit: 's' },
    { key: 'voltsDiv', label: 'Volts / div', type: 'number', min: 1e-3, step: 0.5, unit: 'V' },
    { key: 'offset', label: 'Vertical offset', type: 'number', step: 0.5, unit: 'V' },
  ],
  size: () => ({ w: 280, h: 180 }),
  pins: () => [
    { id: 'ch1', label: 'CH1', x: 0, y: 60, side: 'left', kind: 'probe' },
    { id: 'ch2', label: 'CH2', x: 0, y: 120, side: 'left', kind: 'probe' },
  ],
  symbol: 'scope',
  initState: () => ({ b1: [] as number[], b2: [] as number[], idx: 0, last: -Infinity }),
  sample: (ctx: DisplayCtx) => {
    const s = ctx.state;
    const interval = (Math.max(1e-6, Number(ctx.props.timeDiv) || 0.1) * 10) / SAMPLES;
    if (ctx.time - s.last < interval) return;
    s.last = ctx.time;
    pushSample(s.b1, s.idx, ctx.volt('ch1'));
    pushSample(s.b2, s.idx, ctx.volt('ch2'));
    s.idx++;
  },
  display: (ctx) => ({
    ch1: ordered(ctx.state.b1, ctx.state.idx),
    ch2: ordered(ctx.state.b2, ctx.state.idx),
    v1: ctx.volt('ch1'),
    v2: ctx.volt('ch2'),
    n: SAMPLES,
  }),
};

const analyzer: ComponentDef = {
  type: 'analyzer',
  label: 'Logic Analyzer',
  category: 'Instruments',
  description: 'Timing diagram of up to 8 digital signals.',
  keywords: 'logic analyzer timing diagram waveform digital',
  defaultProps: { channels: 4, timeDiv: 0.5 },
  propSchema: [
    { key: 'channels', label: 'Channels', type: 'number', min: 1, max: 8, step: 1 },
    { key: 'timeDiv', label: 'Time / div', type: 'number', min: 1e-6, step: 0.1, unit: 's' },
  ],
  size: (p) => ({ w: 300, h: Math.max(4, intProp(p, 'channels', 1, 8, 4) + 1) * G + 20 }),
  pins: (p) => range(intProp(p, 'channels', 1, 8, 4), 'd').map((id, i) => ({ id, label: `D${i}`, x: 0, y: (i + 1) * G + 20, side: 'left', kind: 'digital', dir: 'in' })),
  symbol: 'analyzer',
  initState: () => ({ bufs: [] as number[][], idx: 0, last: -Infinity }),
  sample: (ctx) => {
    const s = ctx.state;
    const n = intProp(ctx.props, 'channels', 1, 8, 4);
    const interval = (Math.max(1e-6, Number(ctx.props.timeDiv) || 0.5) * 10) / SAMPLES;
    if (ctx.time - s.last < interval) return;
    s.last = ctx.time;
    for (let c = 0; c < n; c++) {
      if (!s.bufs[c]) s.bufs[c] = [];
      pushSample(s.bufs[c], s.idx, ctx.get(`d${c}`));
    }
    s.idx++;
  },
  display: (ctx) => {
    const n = intProp(ctx.props, 'channels', 1, 8, 4);
    return { ch: range(n, '').map((_, c) => ordered(ctx.state.bufs[c] ?? [], ctx.state.idx)), n: SAMPLES };
  },
};

export const instruments = [voltmeter, ammeter, ohmmeter, scope, analyzer];

// ======================= Wiring / organisation =======================
const junction: ComponentDef = {
  type: 'junction',
  label: 'Junction',
  category: 'Wiring',
  description: 'A connection dot to branch or route wires.',
  keywords: 'junction node dot wire split branch',
  defaultProps: {},
  size: () => ({ w: 20, h: 20 }),
  pins: () => [{ id: 'p', x: 10, y: 10, side: 'right', kind: 'probe' }],
  symbol: 'junction',
};

const tunnel: ComponentDef = {
  type: 'tunnel',
  label: 'Net Label (Tunnel)',
  category: 'Wiring',
  description: 'All tunnels with the same label are connected, without drawing a wire.',
  keywords: 'tunnel net label wireless connect bus name',
  defaultProps: { label: 'A' },
  propSchema: [{ key: 'label', label: 'Label', type: 'text' }],
  size: () => ({ w: 80, h: 40 }),
  pins: () => [{ id: 'p', x: 0, y: 20, side: 'left', kind: 'probe' }],
  symbol: 'tunnel',
  netRole: 'tunnel',
};

const port: ComponentDef = {
  type: 'port',
  label: 'Sub-circuit Pin',
  category: 'Wiring',
  description: 'Marks a pin of a custom sub-circuit. Inputs appear on the left of the block, outputs on the right.',
  keywords: 'port pin subcircuit io input output interface',
  defaultProps: { label: 'IN', side: 'left' },
  propSchema: [
    { key: 'label', label: 'Pin name', type: 'text' },
    {
      key: 'side',
      label: 'Side on block',
      type: 'select',
      options: [
        { value: 'left', label: 'Left (input)' },
        { value: 'right', label: 'Right (output)' },
      ],
    },
  ],
  size: () => ({ w: 80, h: 40 }),
  pins: (p) => [p.side === 'right' ? { id: 'p', x: 0, y: 20, side: 'left', kind: 'probe' } : { id: 'p', x: 80, y: 20, side: 'right', kind: 'probe' }],
  symbol: 'port',
  netRole: 'port',
};

const text: ComponentDef = {
  type: 'text',
  label: 'Text Note',
  category: 'Wiring',
  description: 'A free text label for documenting your circuit.',
  keywords: 'text label note comment annotation',
  defaultProps: { text: 'Note', size: 16 },
  propSchema: [
    { key: 'text', label: 'Text', type: 'textarea' },
    { key: 'size', label: 'Font size', type: 'number', min: 8, max: 72, step: 1 },
  ],
  size: () => ({ w: 120, h: 40 }),
  pins: () => [],
  symbol: 'text',
};

export const wiring = [junction, tunnel, port, text];
