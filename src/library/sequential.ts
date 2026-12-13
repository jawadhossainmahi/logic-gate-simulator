import type { ComponentDef, Logic, Props } from '../engine/types';
import { LX } from '../engine/types';
import { active, bitsToNum, chip, edge, intProp, numToBits, range, readBus, writeBus } from './helpers';

const bits = (p: Props, lo = 1, hi = 8, def = 4) => intProp(p, 'bits', lo, hi, def);
const enabled = (v: Logic) => v !== 0;
const labelsFor = (prefix: string, n: number, up: string) => Object.fromEntries(range(n, prefix).map((id, i) => [id, `${up}${i}`]));
const ctl = { clk: 'CLK', en: 'EN', clr: 'CLR', load: 'LD', sin: 'SIN', sout: 'SOUT', dn: 'DN', co: 'CO', we: 'WE' };

/** parse ROM text: hex numbers separated by spaces / commas / new lines */
export function parseHexWords(text: string): number[] {
  return String(text ?? '')
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((w) => parseInt(w.replace(/^0x/i, ''), 16))
    .map((n) => (Number.isFinite(n) ? n : 0));
}

export const sequential: ComponentDef[] = [
  chip({
    type: 'register',
    label: 'Register',
    category: 'Sequential',
    title: (p) => `REG ${bits(p)}`,
    description: 'Stores N bits on the rising clock edge while EN is 1 (or unconnected). CLR resets to 0.',
    keywords: 'register storage latch memory parallel',
    defaultProps: { bits: 4 },
    propSchema: [{ key: 'bits', label: 'Bits', type: 'number', min: 1, max: 8, step: 1 }],
    inputs: (p) => range(bits(p), 'd'),
    outputs: (p) => range(bits(p), 'q'),
    bottom: () => ['clk', 'en', 'clr'],
    clocks: ['clk'],
    labels: { ...ctl, ...labelsFor('d', 8, 'D'), ...labelsFor('q', 8, 'Q') },
    initState: () => ({ v: 0 }),
    evaluate: (ctx) => {
      const n = bits(ctx.props);
      const s = ctx.state;
      const e = edge(s, ctx.get('clk'));
      if (active(ctx.get('clr'))) s.v = 0;
      else if (e && enabled(ctx.get('en'))) s.v = bitsToNum(readBus(ctx, range(n, 'd')));
      const outs = range(n, 'q');
      return s.v === null ? writeBus({}, outs, outs.map(() => LX)) : writeBus({}, outs, numToBits(s.v, n));
    },
    display: (ctx) => ({ value: ctx.state.v }),
  }),
  chip({
    type: 'shiftreg',
    label: 'Shift Register',
    category: 'Sequential',
    title: (p) => `SHIFT ${bits(p)}`,
    description:
      'Each rising edge shifts SIN into Q0 and moves Q0→Q1→… (SIPO). With LD = 1 the D inputs are loaded in parallel instead (PISO). SOUT is the last bit.',
    keywords: 'shift register sipo piso serial parallel',
    defaultProps: { bits: 4 },
    propSchema: [{ key: 'bits', label: 'Bits', type: 'number', min: 2, max: 8, step: 1 }],
    inputs: (p) => ['sin', ...range(bits(p, 2), 'd')],
    outputs: (p) => [...range(bits(p, 2), 'q'), 'sout'],
    bottom: () => ['clk', 'load', 'clr'],
    clocks: ['clk'],
    width: 100,
    labels: { ...ctl, ...labelsFor('d', 8, 'D'), ...labelsFor('q', 8, 'Q') },
    initState: () => ({ q: [] as Logic[] }),
    evaluate: (ctx) => {
      const n = bits(ctx.props, 2);
      const s = ctx.state;
      if (s.q.length !== n) s.q = Array(n).fill(0);
      const e = edge(s, ctx.get('clk'));
      if (active(ctx.get('clr'))) s.q = Array(n).fill(0);
      else if (e) {
        if (active(ctx.get('load'))) s.q = readBus(ctx, range(n, 'd')).map((v) => (v === 0 || v === 1 ? v : LX));
        else {
          const sin = ctx.get('sin');
          s.q = [sin === 0 || sin === 1 ? sin : LX, ...s.q.slice(0, n - 1)];
        }
      }
      return writeBus({ sout: s.q[n - 1] }, range(n, 'q'), s.q);
    },
  }),
  chip({
    type: 'counter',
    label: 'Counter',
    category: 'Sequential',
    title: (p) => `CTR ${bits(p)}`,
    description:
      'Counts clock edges while EN is 1 (or unconnected). DN = 1 counts down. CO pulses at the wrap-around. Set "Modulo" to e.g. 10 for a decade counter.',
    keywords: 'counter binary up down decade modulo divider',
    defaultProps: { bits: 4, modulo: 0 },
    propSchema: [
      { key: 'bits', label: 'Bits', type: 'number', min: 1, max: 8, step: 1 },
      { key: 'modulo', label: 'Modulo (0 = 2^bits)', type: 'number', min: 0, max: 256, step: 1 },
    ],
    inputs: () => ['en', 'dn'],
    outputs: (p) => [...range(bits(p), 'q'), 'co'],
    bottom: () => ['clk', 'clr'],
    clocks: ['clk'],
    labels: { ...ctl, ...labelsFor('q', 8, 'Q') },
    initState: () => ({ v: 0 }),
    evaluate: (ctx) => {
      const n = bits(ctx.props);
      const max = Number(ctx.props.modulo) > 0 ? Math.min(Number(ctx.props.modulo), 1 << n) : 1 << n;
      const s = ctx.state;
      const e = edge(s, ctx.get('clk'));
      const down = active(ctx.get('dn'));
      if (active(ctx.get('clr'))) s.v = 0;
      else if (e && enabled(ctx.get('en'))) s.v = down ? (s.v - 1 + max) % max : (s.v + 1) % max;
      if (s.v >= max) s.v = 0;
      const co: Logic = down ? (s.v === 0 ? 1 : 0) : s.v === max - 1 ? 1 : 0;
      return writeBus({ co }, range(n, 'q'), numToBits(s.v, n));
    },
    display: (ctx) => ({ value: ctx.state.v }),
  }),
  chip({
    type: 'ringcounter',
    label: 'Ring Counter',
    category: 'Sequential',
    title: (p) => (p.johnson ? `JOHNSON ${bits(p, 2)}` : `RING ${bits(p, 2)}`),
    description: 'A single 1 circulates through the outputs on every clock edge. The Johnson variant feeds back the inverted last bit.',
    keywords: 'ring counter johnson twisted one hot sequencer',
    defaultProps: { bits: 4, johnson: false },
    propSchema: [
      { key: 'bits', label: 'Bits', type: 'number', min: 2, max: 8, step: 1 },
      { key: 'johnson', label: 'Johnson (twisted ring)', type: 'boolean' },
    ],
    inputs: () => ['clk', 'clr'],
    outputs: (p) => range(bits(p, 2), 'q'),
    clocks: ['clk'],
    labels: { ...ctl, ...labelsFor('q', 8, 'Q') },
    initState: () => ({ q: [] as Logic[] }),
    evaluate: (ctx) => {
      const n = bits(ctx.props, 2);
      const s = ctx.state;
      const reset = () => (s.q = Array.from({ length: n }, (_, i) => (!ctx.props.johnson && i === 0 ? 1 : 0)));
      if (s.q.length !== n) reset();
      const e = edge(s, ctx.get('clk'));
      if (active(ctx.get('clr'))) reset();
      else if (e) {
        const last = s.q[n - 1];
        s.q = [ctx.props.johnson ? (last === 1 ? 0 : 1) : last, ...s.q.slice(0, n - 1)];
      }
      return writeBus({}, range(n, 'q'), s.q);
    },
  }),
  chip({
    type: 'ram',
    label: 'RAM',
    category: 'Sequential',
    title: (p) => `RAM ${1 << intProp(p, 'addrBits', 1, 8, 4)}×${intProp(p, 'dataBits', 1, 8, 4)}`,
    description: 'Q always shows the word at address A. On a rising clock edge with WE = 1, D is written there.',
    keywords: 'ram memory sram storage read write',
    defaultProps: { addrBits: 4, dataBits: 4 },
    propSchema: [
      { key: 'addrBits', label: 'Address bits', type: 'number', min: 1, max: 8, step: 1 },
      { key: 'dataBits', label: 'Data bits', type: 'number', min: 1, max: 8, step: 1 },
    ],
    inputs: (p) => [...range(intProp(p, 'addrBits', 1, 8, 4), 'a'), ...range(intProp(p, 'dataBits', 1, 8, 4), 'd')],
    outputs: (p) => range(intProp(p, 'dataBits', 1, 8, 4), 'q'),
    bottom: () => ['we', 'clk'],
    clocks: ['clk'],
    width: 100,
    labels: { ...ctl, ...labelsFor('a', 8, 'A'), ...labelsFor('d', 8, 'D'), ...labelsFor('q', 8, 'Q') },
    initState: () => ({ mem: {} as Record<number, number> }),
    evaluate: (ctx) => {
      const na = intProp(ctx.props, 'addrBits', 1, 8, 4);
      const nd = intProp(ctx.props, 'dataBits', 1, 8, 4);
      const s = ctx.state;
      const addr = bitsToNum(readBus(ctx, range(na, 'a')));
      if (edge(s, ctx.get('clk')) && active(ctx.get('we')) && addr !== null) {
        const d = bitsToNum(readBus(ctx, range(nd, 'd')));
        if (d !== null) s.mem[addr] = d;
      }
      const outs = range(nd, 'q');
      if (addr === null) return writeBus({}, outs, outs.map(() => LX));
      return writeBus({}, outs, numToBits(s.mem[addr] ?? 0, nd));
    },
    display: (ctx) => ({ mem: { ...ctx.state.mem } }),
  }),
  chip({
    type: 'rom',
    label: 'ROM',
    category: 'Sequential',
    title: (p) => `ROM ${1 << intProp(p, 'addrBits', 1, 8, 4)}×${intProp(p, 'dataBits', 1, 8, 8)}`,
    description: 'Read-only memory. Type the contents as hex words (e.g. "3F 06 5B ...") in the properties panel.',
    keywords: 'rom memory lookup table eprom program',
    defaultProps: { addrBits: 4, dataBits: 8, contents: '3F 06 5B 4F 66 6D 7D 07 7F 6F 77 7C 39 5E 79 71' },
    propSchema: [
      { key: 'addrBits', label: 'Address bits', type: 'number', min: 1, max: 8, step: 1 },
      { key: 'dataBits', label: 'Data bits', type: 'number', min: 1, max: 8, step: 1 },
      { key: 'contents', label: 'Contents (hex)', type: 'textarea' },
    ],
    inputs: (p) => range(intProp(p, 'addrBits', 1, 8, 4), 'a'),
    outputs: (p) => range(intProp(p, 'dataBits', 1, 8, 8), 'q'),
    labels: { ...labelsFor('a', 8, 'A'), ...labelsFor('q', 8, 'Q') },
    evaluate: (ctx) => {
      const na = intProp(ctx.props, 'addrBits', 1, 8, 4);
      const nd = intProp(ctx.props, 'dataBits', 1, 8, 8);
      const words = parseHexWords(ctx.props.contents);
      const addr = bitsToNum(readBus(ctx, range(na, 'a')));
      const outs = range(nd, 'q');
      if (addr === null) return writeBus({}, outs, outs.map(() => LX));
      return writeBus({}, outs, numToBits(words[addr] ?? 0, nd));
    },
  }),
];
