import type { ComponentDef, Logic, Props } from '../engine/types';
import { LX, LZ } from '../engine/types';
import { allX, bitsField, bitsToNum, chip, intProp, numToBits, range, readBus, writeBus } from './helpers';
import { HEX_SEGMENTS } from './io';

const bits = (p: Props, lo = 1, hi = 8, def = 4) => intProp(p, 'bits', lo, hi, def);
/** enable pins: unconnected counts as enabled */
const enabled = (v: Logic) => v !== 0;

const labelsFor = (prefix: string, n: number, up: string) => Object.fromEntries(range(n, prefix).map((id, i) => [id, `${up}${i}`]));

export const combinational: ComponentDef[] = [
  chip({
    type: 'halfadder',
    label: 'Half Adder',
    category: 'Combinational',
    title: 'HA',
    description: 'S = A XOR B, C = A AND B.',
    keywords: 'half adder sum carry arithmetic',
    inputs: () => ['a', 'b'],
    outputs: () => ['s', 'c'],
    labels: { a: 'A', b: 'B', s: 'S', c: 'C' },
    evaluate: (ctx) => {
      const n = bitsToNum([ctx.get('a'), ctx.get('b')]);
      if (n === null) return allX(['s', 'c']);
      const sum = (n & 1) + (n >> 1);
      return { s: (sum & 1) as Logic, c: (sum >> 1) as Logic };
    },
  }),
  chip({
    type: 'fulladder',
    label: 'Full Adder',
    category: 'Combinational',
    title: 'FA',
    description: 'Adds A + B + Cin, giving sum S and carry Cout.',
    keywords: 'full adder sum carry arithmetic',
    inputs: () => ['a', 'b', 'cin'],
    outputs: () => ['s', 'cout'],
    labels: { a: 'A', b: 'B', cin: 'Cin', s: 'S', cout: 'Cout' },
    evaluate: (ctx) => {
      const v = [ctx.get('a'), ctx.get('b'), ctx.get('cin')];
      if (v.some((x) => x !== 0 && x !== 1)) return allX(['s', 'cout']);
      const sum = (v[0] as number) + (v[1] as number) + (v[2] as number);
      return { s: (sum & 1) as Logic, cout: (sum >> 1) as Logic };
    },
  }),
  chip({
    type: 'adder',
    label: 'N-bit Adder',
    category: 'Combinational',
    title: (p) => `ADD ${bits(p)}`,
    description: 'Adds two N-bit numbers A + B + Cin (bit 0 = LSB).',
    keywords: 'adder ripple carry arithmetic alu sum',
    defaultProps: { bits: 4 },
    propSchema: [bitsField()],
    inputs: (p) => [...range(bits(p), 'a'), ...range(bits(p), 'b'), 'cin'],
    outputs: (p) => [...range(bits(p), 's'), 'cout'],
    width: 120,
    labels: { cin: 'Cin', cout: 'Cout', ...labelsFor('a', 8, 'A'), ...labelsFor('b', 8, 'B'), ...labelsFor('s', 8, 'S') },
    evaluate: (ctx) => {
      const n = bits(ctx.props);
      const A = bitsToNum(readBus(ctx, range(n, 'a')));
      const B = bitsToNum(readBus(ctx, range(n, 'b')));
      const c = ctx.get('cin');
      const outs = [...range(n, 's'), 'cout'];
      const cin = c === 1 ? 1 : c === 0 || c === LZ ? 0 : null;
      if (A === null || B === null || cin === null) return allX(outs);
      return writeBus({}, outs, numToBits(A + B + cin, n + 1));
    },
  }),
  chip({
    type: 'comparator',
    label: 'Comparator',
    category: 'Combinational',
    title: (p) => `CMP ${bits(p)}`,
    description: 'Compares two N-bit unsigned numbers.',
    keywords: 'comparator magnitude equal greater less',
    defaultProps: { bits: 4 },
    propSchema: [bitsField()],
    inputs: (p) => [...range(bits(p), 'a'), ...range(bits(p), 'b')],
    outputs: () => ['gt', 'eq', 'lt'],
    width: 120,
    labels: { gt: 'A>B', eq: 'A=B', lt: 'A<B', ...labelsFor('a', 8, 'A'), ...labelsFor('b', 8, 'B') },
    evaluate: (ctx) => {
      const n = bits(ctx.props);
      const A = bitsToNum(readBus(ctx, range(n, 'a')));
      const B = bitsToNum(readBus(ctx, range(n, 'b')));
      if (A === null || B === null) return allX(['gt', 'eq', 'lt']);
      return { gt: A > B ? 1 : 0, eq: A === B ? 1 : 0, lt: A < B ? 1 : 0 };
    },
  }),
  chip({
    type: 'mux',
    label: 'Multiplexer',
    category: 'Combinational',
    title: (p) => `MUX ${1 << bits(p, 1, 3, 1)}:1`,
    description: 'Selects one data input (chosen by S) and sends it to Y.',
    keywords: 'mux multiplexer selector data select',
    defaultProps: { bits: 1 },
    propSchema: [bitsField('Select bits', 1, 3)],
    inputs: (p) => range(1 << bits(p, 1, 3, 1), 'd'),
    outputs: () => ['y'],
    bottom: (p) => range(bits(p, 1, 3, 1), 's'),
    width: 120,
    labels: { y: 'Y', ...labelsFor('d', 8, 'D'), ...labelsFor('s', 3, 'S') },
    evaluate: (ctx) => {
      const n = bits(ctx.props, 1, 3, 1);
      const s = bitsToNum(readBus(ctx, range(n, 's')));
      if (s === null) return { y: LX };
      const v = ctx.get(`d${s}`);
      return { y: v === 0 || v === 1 ? v : LX };
    },
  }),
  chip({
    type: 'demux',
    label: 'Demultiplexer',
    category: 'Combinational',
    title: (p) => `DEMUX 1:${1 << bits(p, 1, 3, 1)}`,
    description: 'Routes input D to the output chosen by S; the other outputs are 0.',
    keywords: 'demux demultiplexer distributor',
    defaultProps: { bits: 1 },
    propSchema: [bitsField('Select bits', 1, 3)],
    inputs: () => ['d'],
    outputs: (p) => range(1 << bits(p, 1, 3, 1), 'y'),
    bottom: (p) => range(bits(p, 1, 3, 1), 's'),
    width: 120,
    labels: { d: 'D', ...labelsFor('y', 8, 'Y'), ...labelsFor('s', 3, 'S') },
    evaluate: (ctx) => {
      const n = bits(ctx.props, 1, 3, 1);
      const outs = range(1 << n, 'y');
      const s = bitsToNum(readBus(ctx, range(n, 's')));
      if (s === null) return allX(outs);
      const d = ctx.get('d');
      const o: Record<string, Logic> = {};
      outs.forEach((id, i) => (o[id] = i === s ? (d === 0 || d === 1 ? d : LX) : 0));
      return o;
    },
  }),
  chip({
    type: 'decoder',
    label: 'Decoder',
    category: 'Combinational',
    title: (p) => `DEC ${bits(p, 1, 4, 2)}:${1 << bits(p, 1, 4, 2)}`,
    description: 'Sets exactly one output to 1: the one whose number is on the A inputs. EN = 0 turns all outputs off.',
    keywords: 'decoder binary one hot address 2:4 3:8',
    defaultProps: { bits: 2 },
    propSchema: [bitsField('Input bits', 1, 4)],
    inputs: (p) => range(bits(p, 1, 4, 2), 'a'),
    outputs: (p) => range(1 << bits(p, 1, 4, 2), 'y'),
    bottom: () => ['en'],
    labels: { en: 'EN', ...labelsFor('a', 4, 'A'), ...labelsFor('y', 16, 'Y') },
    evaluate: (ctx) => {
      const n = bits(ctx.props, 1, 4, 2);
      const outs = range(1 << n, 'y');
      const a = bitsToNum(readBus(ctx, range(n, 'a')));
      const en = enabled(ctx.get('en'));
      if (en && a === null) return allX(outs);
      const o: Record<string, Logic> = {};
      outs.forEach((id, i) => (o[id] = en && i === a ? 1 : 0));
      return o;
    },
  }),
  chip({
    type: 'encoder',
    label: 'Encoder',
    category: 'Combinational',
    title: (p) => `ENC ${1 << bits(p, 1, 3, 2)}:${bits(p, 1, 3, 2)}`,
    description: 'Outputs the binary number of the active input (assumes only one input is 1). V = any input active.',
    keywords: 'encoder binary',
    defaultProps: { bits: 2 },
    propSchema: [bitsField('Output bits', 1, 3)],
    inputs: (p) => range(1 << bits(p, 1, 3, 2), 'd'),
    outputs: (p) => [...range(bits(p, 1, 3, 2), 'y'), 'v'],
    labels: { v: 'V', ...labelsFor('d', 8, 'D'), ...labelsFor('y', 3, 'Y') },
    evaluate: (ctx) => {
      const n = bits(ctx.props, 1, 3, 2);
      const d = readBus(ctx, range(1 << n, 'd'));
      let y = 0;
      let any = false;
      d.forEach((v, i) => {
        if (v === 1) {
          y |= i;
          any = true;
        }
      });
      return writeBus({ v: any ? 1 : 0 }, range(n, 'y'), numToBits(y, n));
    },
  }),
  chip({
    type: 'priorityencoder',
    label: 'Priority Encoder',
    category: 'Combinational',
    title: (p) => `PRI ${1 << bits(p, 1, 3, 2)}:${bits(p, 1, 3, 2)}`,
    description: 'Outputs the number of the highest active input. V = any input active.',
    keywords: 'priority encoder interrupt',
    defaultProps: { bits: 2 },
    propSchema: [bitsField('Output bits', 1, 3)],
    inputs: (p) => range(1 << bits(p, 1, 3, 2), 'd'),
    outputs: (p) => [...range(bits(p, 1, 3, 2), 'y'), 'v'],
    labels: { v: 'V', ...labelsFor('d', 8, 'D'), ...labelsFor('y', 3, 'Y') },
    evaluate: (ctx) => {
      const n = bits(ctx.props, 1, 3, 2);
      const d = readBus(ctx, range(1 << n, 'd'));
      let y = -1;
      for (let i = d.length - 1; i >= 0; i--)
        if (d[i] === 1) {
          y = i;
          break;
        }
      return writeBus({ v: y >= 0 ? 1 : 0 }, range(n, 'y'), numToBits(Math.max(0, y), n));
    },
  }),
  chip({
    type: 'bcd7seg',
    label: 'BCD to 7-Segment',
    category: 'Combinational',
    title: 'BCD→7SEG',
    description: 'Converts a 4-bit value (0-F) into segment signals a-g for a 7-segment display.',
    keywords: 'bcd seven segment decoder driver 7447 hex',
    inputs: () => ['d0', 'd1', 'd2', 'd3'],
    outputs: () => ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    width: 120,
    labels: { d0: 'D0', d1: 'D1', d2: 'D2', d3: 'D3' },
    evaluate: (ctx) => {
      const segs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
      const n = bitsToNum(readBus(ctx, ['d0', 'd1', 'd2', 'd3']));
      if (n === null) return allX(segs);
      return writeBus({}, segs, numToBits(HEX_SEGMENTS[n], 7));
    },
  }),
];
