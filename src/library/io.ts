import type { ComponentDef, Logic, PinDef } from '../engine/types';
import { G, bitsToNum, edge, intProp, numToBits, range } from './helpers';

const outPin = (x: number, y: number, id = 'out', label?: string): PinDef => ({ id, label, x, y, side: 'right', kind: 'digital', dir: 'out' });
const inPin = (x: number, y: number, id = 'in', label?: string): PinDef => ({ id, label, x, y, side: 'left', kind: 'digital', dir: 'in' });

const labelField = { key: 'label', label: 'Label', type: 'text' as const };

// ---------------- Inputs ----------------
const toggle: ComponentDef = {
  type: 'toggle',
  label: 'Toggle Switch',
  category: 'Inputs',
  description: 'Click to switch between 0 and 1.',
  keywords: 'input switch toggle bit',
  defaultProps: { on: false, label: '' },
  propSchema: [labelField, { key: 'on', label: 'On', type: 'boolean' }],
  size: () => ({ w: 60, h: 40 }),
  pins: () => [outPin(60, 20)],
  symbol: 'toggle',
  evaluate: (ctx) => ({ out: ctx.props.on ? 1 : 0 }),
};

const button: ComponentDef = {
  type: 'button',
  label: 'Push Button',
  category: 'Inputs',
  description: 'Outputs 1 only while held down.',
  keywords: 'input push button momentary',
  defaultProps: { label: '' },
  propSchema: [labelField],
  size: () => ({ w: 60, h: 40 }),
  pins: () => [outPin(60, 20)],
  symbol: 'button',
  initState: () => ({ pressed: false }),
  interact: (s, payload) => {
    s.pressed = !!payload.pressed;
    return true;
  },
  evaluate: (ctx) => ({ out: ctx.state.pressed ? 1 : 0 }),
  display: (ctx) => ({ pressed: ctx.state.pressed }),
};

const clock: ComponentDef = {
  type: 'clock',
  label: 'Clock',
  category: 'Inputs',
  description: 'Square wave generator. Frequency is in simulated Hz.',
  keywords: 'clock oscillator pulse timer',
  defaultProps: { freq: 1, label: '' },
  propSchema: [labelField, { key: 'freq', label: 'Frequency', type: 'number', min: 0.01, max: 1e6, step: 0.5, unit: 'Hz' }],
  size: () => ({ w: 60, h: 40 }),
  pins: () => [outPin(60, 20)],
  symbol: 'clock',
  initState: () => ({ v: 0 }),
  maxFreq: (p) => Math.max(0.01, Number(p.freq) || 1),
  tick: (s, p, t) => {
    const f = Math.max(0.01, Number(p.freq) || 1);
    const v = Math.floor(t * f * 2) % 2;
    if (v !== s.v) {
      s.v = v;
      return true;
    }
    return false;
  },
  evaluate: (ctx) => ({ out: ctx.state.v ? 1 : 0 }),
  display: (ctx) => ({ level: ctx.state.v }),
};

const constant: ComponentDef = {
  type: 'constant',
  label: 'Constant',
  category: 'Inputs',
  description: 'A fixed logic 0 or 1.',
  keywords: 'constant high low vcc gnd tie',
  defaultProps: { value: 1 },
  propSchema: [{ key: 'value', label: 'Value', type: 'select', options: [{ value: 0, label: '0' }, { value: 1, label: '1' }] }],
  size: () => ({ w: 40, h: 40 }),
  pins: () => [outPin(40, 20)],
  symbol: 'constant',
  evaluate: (ctx) => ({ out: Number(ctx.props.value) ? 1 : 0 }),
};

const dip: ComponentDef = {
  type: 'dip',
  label: 'DIP Switch',
  category: 'Inputs',
  description: 'A row of switches. Click each one to toggle. Q0 is the least significant bit.',
  keywords: 'dip switch bank multi bit input number',
  defaultProps: { bits: 4, value: 0 },
  propSchema: [{ key: 'bits', label: 'Bits', type: 'number', min: 1, max: 8, step: 1 }],
  size: (p) => ({ w: 60, h: (intProp(p, 'bits', 1, 8, 4) + 1) * G }),
  pins: (p) => range(intProp(p, 'bits', 1, 8, 4), 'q').map((id, i) => outPin(60, (i + 1) * G, id, `Q${i}`)),
  symbol: 'dip',
  evaluate: (ctx) => {
    const n = intProp(ctx.props, 'bits', 1, 8, 4);
    const v = Number(ctx.props.value) || 0;
    const o: Record<string, Logic> = {};
    for (let i = 0; i < n; i++) o[`q${i}`] = ((v >> i) & 1) as Logic;
    return o;
  },
};

const keypad: ComponentDef = {
  type: 'keypad',
  label: 'Hex Keypad',
  category: 'Inputs',
  description: 'Click a key (0-F) to output its 4-bit binary code.',
  keywords: 'keypad hex number input keyboard',
  defaultProps: { value: 0 },
  size: () => ({ w: 120, h: 120 }),
  pins: () => [0, 1, 2, 3].map((i) => outPin(120, 20 + i * 20 + 10, `q${i}`, `Q${i}`)),
  symbol: 'keypad',
  evaluate: (ctx) => {
    const bits = numToBits(Number(ctx.props.value) || 0, 4);
    return { q0: bits[0], q1: bits[1], q2: bits[2], q3: bits[3] };
  },
};

const random: ComponentDef = {
  type: 'random',
  label: 'Random Bit',
  category: 'Inputs',
  description: 'Outputs a new random bit on every rising clock edge.',
  keywords: 'random noise generator',
  defaultProps: {},
  size: () => ({ w: 60, h: 40 }),
  pins: () => [{ ...inPin(0, 20, 'clk', 'CLK'), clock: true }, outPin(60, 20)],
  symbol: 'chip',
  title: 'RND',
  initState: () => ({ v: 0 }),
  evaluate: (ctx) => {
    if (edge(ctx.state, ctx.get('clk'))) ctx.state.v = Math.random() < 0.5 ? 0 : 1;
    return { out: ctx.state.v as Logic };
  },
};

// ---------------- Outputs ----------------
const colorField = {
  key: 'color',
  label: 'Color',
  type: 'select' as const,
  options: ['red', 'green', 'blue', 'yellow', 'white', 'orange'].map((c) => ({ value: c, label: c })),
};

const probe: ComponentDef = {
  type: 'probe',
  label: 'Logic LED',
  category: 'Outputs',
  description: 'Lights up when its input is 1. Red X = unknown, blue = floating.',
  keywords: 'led light output probe indicator lamp',
  defaultProps: { color: 'red', label: '' },
  propSchema: [labelField, colorField],
  size: () => ({ w: 40, h: 40 }),
  pins: () => [inPin(0, 20)],
  symbol: 'probe',
  display: (ctx) => ({ level: ctx.get('in') }),
};

const rgb: ComponentDef = {
  type: 'rgbled',
  label: 'RGB LED',
  category: 'Outputs',
  description: 'Mixes red, green and blue channels.',
  keywords: 'rgb led color output',
  defaultProps: {},
  size: () => ({ w: 60, h: 80 }),
  pins: () => [inPin(0, 20, 'r', 'R'), inPin(0, 40, 'g', 'G'), inPin(0, 60, 'b', 'B')],
  symbol: 'rgbled',
  display: (ctx) => ({ r: ctx.get('r') === 1, g: ctx.get('g') === 1, b: ctx.get('b') === 1 }),
};

const SEG = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'];
const sevenSeg: ComponentDef = {
  type: 'sevenseg',
  label: '7-Segment Display',
  category: 'Outputs',
  description: 'Each input lights one segment (a-g, dp).',
  keywords: 'seven segment display digit',
  defaultProps: { color: 'red' },
  propSchema: [colorField],
  size: () => ({ w: 100, h: 180 }),
  pins: () => SEG.map((s, i) => inPin(0, (i + 1) * G, s, s)),
  symbol: 'sevenseg',
  display: (ctx) => ({ seg: SEG.map((s) => ctx.get(s) === 1) }),
};

export const HEX_SEGMENTS: number[] = [
  0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f, 0x77, 0x7c, 0x39, 0x5e, 0x79, 0x71,
];

const hexDisplay: ComponentDef = {
  type: 'hexdisplay',
  label: 'Hex Display',
  category: 'Outputs',
  description: 'Shows the 4-bit input (D0 = LSB) as a hex digit 0-F.',
  keywords: 'hex display digit number seven segment decoder',
  defaultProps: { color: 'red' },
  propSchema: [colorField],
  size: () => ({ w: 100, h: 180 }),
  pins: () => [0, 1, 2, 3].map((i) => inPin(0, 50 + i * 20, `d${i}`, `D${i}`)),
  symbol: 'sevenseg',
  display: (ctx) => {
    const n = bitsToNum([0, 1, 2, 3].map((i) => ctx.get(`d${i}`)));
    const mask = n === null ? 0x40 : HEX_SEGMENTS[n];
    return { seg: [0, 1, 2, 3, 4, 5, 6].map((b) => ((mask >> b) & 1) === 1).concat(false), unknown: n === null };
  },
};

const decimal: ComponentDef = {
  type: 'decimal',
  label: 'Number Display',
  category: 'Outputs',
  description: 'Shows a binary bus (D0 = LSB) as a decimal number.',
  keywords: 'number decimal display binary value',
  defaultProps: { bits: 4, signed: false },
  propSchema: [
    { key: 'bits', label: 'Bits', type: 'number', min: 1, max: 16, step: 1 },
    { key: 'signed', label: "Signed (two's complement)", type: 'boolean' },
  ],
  size: (p) => ({ w: 100, h: (intProp(p, 'bits', 1, 16, 4) + 1) * G }),
  pins: (p) => range(intProp(p, 'bits', 1, 16, 4), 'd').map((id, i) => inPin(0, (i + 1) * G, id, `D${i}`)),
  symbol: 'decimal',
  display: (ctx) => {
    const n = intProp(ctx.props, 'bits', 1, 16, 4);
    let v = bitsToNum(range(n, 'd').map((id) => ctx.get(id)));
    if (v !== null && ctx.props.signed && v & (1 << (n - 1))) v -= 1 << n;
    return { value: v };
  },
};

const matrix: ComponentDef = {
  type: 'ledmatrix',
  label: 'LED Matrix 8×8',
  category: 'Outputs',
  description: 'An LED lights when its row (left) AND column (bottom) are both 1.',
  keywords: 'led matrix dot display grid',
  defaultProps: { color: 'red' },
  propSchema: [colorField],
  size: () => ({ w: 200, h: 200 }),
  pins: () => [
    ...range(8, 'r').map((id, i) => inPin(0, 20 + i * 20, id, `R${i}`)),
    ...range(8, 'c').map((id, i): PinDef => ({ id, label: `C${i}`, x: 20 + i * 20, y: 200, side: 'bottom', kind: 'digital', dir: 'in' })),
  ],
  symbol: 'ledmatrix',
  display: (ctx) => {
    const rows = range(8, 'r').map((id) => ctx.get(id) === 1);
    const cols = range(8, 'c').map((id) => ctx.get(id) === 1);
    return { rows, cols };
  },
};

const buzzer: ComponentDef = {
  type: 'buzzer',
  label: 'Buzzer',
  category: 'Outputs',
  description: 'Beeps (through your speakers) while its input is 1.',
  keywords: 'buzzer speaker sound beep audio',
  defaultProps: { freq: 440 },
  propSchema: [{ key: 'freq', label: 'Tone', type: 'number', min: 50, max: 5000, step: 10, unit: 'Hz' }],
  size: () => ({ w: 60, h: 40 }),
  pins: () => [inPin(0, 20)],
  symbol: 'buzzer',
  display: (ctx) => ({ on: ctx.get('in') === 1 }),
};

export const io: ComponentDef[] = [toggle, button, clock, constant, dip, keypad, random, probe, rgb, sevenSeg, hexDisplay, decimal, matrix, buzzer];

