import { VT, pnjlim, vcritOf } from '../engine/analog';
import type { AnalogEl, ComponentDef, PinDef, Stamper } from '../engine/types';
import { VCC } from '../engine/types';
import { twoTerminal, verticalSource } from './helpers';

const num = (v: any, def: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
};
const pos = (v: any, def: number, min = 1e-12) => Math.max(min, num(v, def));
const vab = (s: Stamper, el: AnalogEl, a = 'a', b = 'b') => s.v(el.n[a]) - s.v(el.n[b]);

const R_ON = 0.01; // closed switch resistance

// ======================= Sources =======================
const battery: ComponentDef = {
  type: 'battery',
  label: 'DC Voltage Source',
  category: 'Sources',
  description: 'Ideal battery / DC supply. + terminal on top.',
  keywords: 'battery dc voltage source supply cell',
  defaultProps: { voltage: 5 },
  propSchema: [{ key: 'voltage', label: 'Voltage', type: 'number', step: 0.5, unit: 'V' }],
  size: () => ({ w: 60, h: 80 }),
  pins: () => verticalSource(),
  symbol: 'battery',
  analog: {
    branches: () => 1,
    stamp: (s, el) => s.voltageSource(el.n.p, el.n.n, el.vs[0], num(el.props.voltage, 5)),
    commit: (s, el) => (el.state.i = -s.branch(el.vs[0])),
  },
  display: (ctx) => ({ i: ctx.state.i ?? 0 }),
};

const currentSource: ComponentDef = {
  type: 'isource',
  label: 'Current Source',
  category: 'Sources',
  description: 'Pushes a fixed current out of the + terminal (top).',
  keywords: 'current source constant',
  defaultProps: { current: 0.01 },
  propSchema: [{ key: 'current', label: 'Current', type: 'number', step: 0.001, unit: 'A' }],
  size: () => ({ w: 60, h: 80 }),
  pins: () => verticalSource(),
  symbol: 'isource',
  analog: {
    stamp: (s, el) => s.current(el.n.n, el.n.p, num(el.props.current, 0.01)),
    commit: (s, el) => (el.state.v = vab(s, el, 'p', 'n')),
  },
  display: (ctx) => ({ v: ctx.state.v ?? 0 }),
};

export function waveValue(p: any, t: number): number {
  const f = pos(p.freq, 50);
  const A = num(p.amplitude, 5);
  const off = num(p.offset, 0);
  const ph = ((t * f + num(p.phase, 0) / 360) % 1 + 1) % 1;
  switch (p.wave) {
    case 'square':
      return off + (ph < num(p.duty, 50) / 100 ? A : -A);
    case 'triangle':
      return off + A * (ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph);
    case 'sawtooth':
      return off + A * (2 * ph - 1);
    default:
      return off + A * Math.sin(2 * Math.PI * ph);
  }
}

const acSource: ComponentDef = {
  type: 'acsource',
  label: 'Function Generator',
  category: 'Sources',
  description: 'AC voltage source: sine, square, triangle or sawtooth. Value = offset + amplitude × wave.',
  keywords: 'ac sine square triangle sawtooth function generator signal oscillator',
  defaultProps: { wave: 'sine', freq: 1, amplitude: 5, offset: 0, phase: 0, duty: 50 },
  propSchema: [
    {
      key: 'wave',
      label: 'Waveform',
      type: 'select',
      options: ['sine', 'square', 'triangle', 'sawtooth'].map((w) => ({ value: w, label: w })),
    },
    { key: 'freq', label: 'Frequency', type: 'number', min: 0.001, step: 1, unit: 'Hz' },
    { key: 'amplitude', label: 'Amplitude', type: 'number', step: 0.5, unit: 'V' },
    { key: 'offset', label: 'DC offset', type: 'number', step: 0.5, unit: 'V' },
    { key: 'phase', label: 'Phase', type: 'number', step: 15, unit: '°' },
    { key: 'duty', label: 'Duty (square)', type: 'number', min: 1, max: 99, step: 1, unit: '%' },
  ],
  size: () => ({ w: 60, h: 80 }),
  pins: () => verticalSource(),
  symbol: 'acsource',
  maxFreq: (p) => pos(p.freq, 50),
  analog: {
    branches: () => 1,
    dynamic: true,
    stamp: (s, el) => s.voltageSource(el.n.p, el.n.n, el.vs[0], waveValue(el.props, s.time)),
    commit: (s, el) => {
      el.state.v = waveValue(el.props, s.time);
      el.state.i = -s.branch(el.vs[0]);
    },
  },
  display: (ctx) => ({ v: ctx.state.v ?? 0 }),
};

const ground: ComponentDef = {
  type: 'ground',
  label: 'Ground',
  category: 'Sources',
  description: '0 V reference. Every analog circuit should have one.',
  keywords: 'ground gnd earth 0v reference',
  defaultProps: {},
  size: () => ({ w: 40, h: 40 }),
  pins: () => [{ id: 'g', x: 20, y: 0, side: 'top', kind: 'analog' }],
  symbol: 'ground',
  netRole: 'ground',
};

const vccRail: ComponentDef = {
  type: 'vcc',
  label: 'Supply Rail (VCC)',
  category: 'Sources',
  description: 'A voltage relative to ground (5 V by default).',
  keywords: 'vcc vdd supply rail power positive',
  defaultProps: { voltage: VCC },
  propSchema: [{ key: 'voltage', label: 'Voltage', type: 'number', step: 0.5, unit: 'V' }],
  size: () => ({ w: 40, h: 40 }),
  pins: () => [{ id: 'p', x: 20, y: 40, side: 'bottom', kind: 'analog' }],
  symbol: 'vcc',
  analog: {
    branches: () => 1,
    stamp: (s, el) => s.voltageSource(el.n.p, -1, el.vs[0], num(el.props.voltage, VCC)),
  },
};

// ======================= Passives =======================
const resistor: ComponentDef = {
  type: 'resistor',
  label: 'Resistor',
  category: 'Passives',
  description: 'Ohm’s law: I = V / R.',
  keywords: 'resistor ohm resistance',
  defaultProps: { resistance: 1000 },
  propSchema: [{ key: 'resistance', label: 'Resistance', type: 'number', min: 0.001, step: 100, unit: 'Ω' }],
  size: () => ({ w: 80, h: 40 }),
  pins: () => twoTerminal(),
  symbol: 'resistor',
  analog: {
    stamp: (s, el) => s.conductance(el.n.a, el.n.b, 1 / pos(el.props.resistance, 1000, 1e-6)),
    commit: (s, el) => {
      el.state.v = vab(s, el);
      el.state.i = el.state.v / pos(el.props.resistance, 1000, 1e-6);
    },
  },
  display: (ctx) => ({ v: ctx.state.v ?? 0, i: ctx.state.i ?? 0 }),
};

const potentiometer: ComponentDef = {
  type: 'pot',
  label: 'Potentiometer',
  category: 'Passives',
  description: 'Variable resistor. Drag the slider (on the part or in the properties panel) to move the wiper W.',
  keywords: 'potentiometer pot variable resistor rheostat wiper',
  defaultProps: { resistance: 10000, position: 50 },
  propSchema: [
    { key: 'resistance', label: 'Total resistance', type: 'number', min: 1, step: 1000, unit: 'Ω' },
    { key: 'position', label: 'Wiper position', type: 'slider', min: 0, max: 100, step: 1, unit: '%' },
  ],
  size: () => ({ w: 80, h: 60 }),
  pins: () => [
    { id: 'a', x: 0, y: 20, side: 'left', kind: 'analog' },
    { id: 'b', x: 80, y: 20, side: 'right', kind: 'analog' },
    { id: 'w', label: 'W', x: 40, y: 60, side: 'bottom', kind: 'analog' },
  ],
  symbol: 'pot',
  analog: {
    stamp: (s, el) => {
      const R = pos(el.props.resistance, 10000, 1e-3);
      const k = Math.min(1, Math.max(0, num(el.props.position, 50) / 100));
      s.conductance(el.n.a, el.n.w, 1 / Math.max(R * k, 1e-3));
      s.conductance(el.n.w, el.n.b, 1 / Math.max(R * (1 - k), 1e-3));
    },
  },
};

const capacitor: ComponentDef = {
  type: 'capacitor',
  label: 'Capacitor',
  category: 'Passives',
  description: 'Stores charge: I = C · dV/dt. Starts discharged.',
  keywords: 'capacitor capacitance farad electrolytic',
  defaultProps: { capacitance: 1e-4 },
  propSchema: [{ key: 'capacitance', label: 'Capacitance', type: 'number', min: 1e-12, step: 1e-6, unit: 'F' }],
  size: () => ({ w: 80, h: 40 }),
  pins: () => twoTerminal(),
  symbol: 'capacitor',
  analog: {
    dynamic: true,
    stamp: (s, el) => {
      const geq = pos(el.props.capacitance, 1e-4) / s.dt;
      s.conductance(el.n.a, el.n.b, geq);
      s.current(el.n.b, el.n.a, geq * (el.state.v ?? 0));
    },
    commit: (s, el) => {
      const v = vab(s, el);
      el.state.i = (pos(el.props.capacitance, 1e-4) / s.dt) * (v - (el.state.v ?? 0));
      el.state.v = v;
    },
  },
  display: (ctx) => ({ v: ctx.state.v ?? 0, i: ctx.state.i ?? 0 }),
};

const inductor: ComponentDef = {
  type: 'inductor',
  label: 'Inductor',
  category: 'Passives',
  description: 'Resists changes in current: V = L · dI/dt.',
  keywords: 'inductor coil henry choke',
  defaultProps: { inductance: 1 },
  propSchema: [{ key: 'inductance', label: 'Inductance', type: 'number', min: 1e-9, step: 0.1, unit: 'H' }],
  size: () => ({ w: 80, h: 40 }),
  pins: () => twoTerminal(),
  symbol: 'inductor',
  analog: {
    dynamic: true,
    stamp: (s, el) => {
      const geq = s.dt / pos(el.props.inductance, 1);
      s.conductance(el.n.a, el.n.b, geq);
      s.current(el.n.a, el.n.b, el.state.i ?? 0);
    },
    commit: (s, el) => {
      const v = vab(s, el);
      el.state.i = (el.state.i ?? 0) + (s.dt / pos(el.props.inductance, 1)) * v;
      el.state.v = v;
    },
  },
  display: (ctx) => ({ v: ctx.state.v ?? 0, i: ctx.state.i ?? 0 }),
};

const lamp: ComponentDef = {
  type: 'lamp',
  label: 'Light Bulb',
  category: 'Passives',
  description: 'A resistive lamp. Brightness follows the power it receives.',
  keywords: 'lamp bulb light incandescent',
  defaultProps: { resistance: 100, power: 0.25 },
  propSchema: [
    { key: 'resistance', label: 'Resistance', type: 'number', min: 0.1, step: 10, unit: 'Ω' },
    { key: 'power', label: 'Rated power', type: 'number', min: 0.001, step: 0.05, unit: 'W' },
  ],
  size: () => ({ w: 80, h: 60 }),
  pins: () => twoTerminal(80, 60),
  symbol: 'lamp',
  analog: {
    stamp: (s, el) => s.conductance(el.n.a, el.n.b, 1 / pos(el.props.resistance, 100, 1e-3)),
    commit: (s, el) => {
      const v = vab(s, el);
      el.state.v = v;
      el.state.p = (v * v) / pos(el.props.resistance, 100, 1e-3);
    },
  },
  display: (ctx) => ({ b: Math.min(1.2, (ctx.state.p ?? 0) / pos(ctx.props.power, 0.25)), p: ctx.state.p ?? 0 }),
};

// ======================= Semiconductors =======================
function diodeStamp(s: Stamper, el: AnalogEl, is: number, n: number, bv: number) {
  const nvt = n * VT;
  const vcrit = vcritOf(is, nvt);
  const a = el.n.a,
    k = el.n.b;
  const raw = s.v(a) - s.v(k);
  const st = el.state;
  const old = st.vd ?? 0;
  let vd: number;
  if (bv > 0 && raw < -bv * 0.5) {
    // reverse breakdown region: limit on the mirrored junction
    const vr = pnjlim(-raw - bv, -old - bv, nvt, vcrit);
    vd = -vr - bv;
  } else vd = pnjlim(raw, old, nvt, vcrit);
  if (Math.abs(vd - raw) > 1e-9) s.markLimited();
  st.vd = vd;
  const e = Math.exp(Math.min(vd / nvt, 700));
  let id = is * (e - 1);
  let gd = (is * e) / nvt + 1e-12;
  if (bv > 0) {
    const er = Math.exp(Math.min(-(vd + bv) / nvt, 700));
    id -= is * er;
    gd += (is * er) / nvt;
  }
  s.nonlinear([a, k], [[a, k]], [id, -id], [[gd], [-gd]], [vd]);
}
function diodeCurrent(vd: number, is: number, n: number, bv: number) {
  const nvt = n * VT;
  let id = is * (Math.exp(Math.min(vd / nvt, 700)) - 1);
  if (bv > 0) id -= is * Math.exp(Math.min(-(vd + bv) / nvt, 700));
  return id;
}

const diodePins = (): PinDef[] => twoTerminal(80, 40, 'a', 'b', 'A', 'K');

const diode: ComponentDef = {
  type: 'diode',
  label: 'Diode',
  category: 'Semiconductors',
  description: 'Lets current flow from anode (A, left) to cathode (K, right). Silicon drop ≈ 0.7 V.',
  keywords: 'diode rectifier silicon 1n4148 1n4001',
  defaultProps: { is: 1e-14, n: 1 },
  propSchema: [
    { key: 'is', label: 'Saturation current', type: 'number', min: 1e-20, step: 1e-14, unit: 'A' },
    { key: 'n', label: 'Ideality factor', type: 'number', min: 0.5, max: 4, step: 0.1 },
  ],
  size: () => ({ w: 80, h: 40 }),
  pins: diodePins,
  symbol: 'diode',
  analog: {
    nonlinear: true,
    stamp: (s, el) => diodeStamp(s, el, pos(el.props.is, 1e-14, 1e-30), pos(el.props.n, 1, 0.1), 0),
    commit: (s, el) => {
      el.state.v = vab(s, el);
      el.state.i = diodeCurrent(el.state.v, pos(el.props.is, 1e-14, 1e-30), pos(el.props.n, 1, 0.1), 0);
    },
  },
  display: (ctx) => ({ v: ctx.state.v ?? 0, i: ctx.state.i ?? 0 }),
};

const zener: ComponentDef = {
  ...diode,
  type: 'zener',
  label: 'Zener Diode',
  description: 'Like a diode, but conducts backwards above its breakdown voltage. Used as a voltage regulator.',
  keywords: 'zener diode regulator breakdown',
  defaultProps: { is: 1e-14, n: 1, bv: 5.1 },
  propSchema: [{ key: 'bv', label: 'Breakdown voltage', type: 'number', min: 0.5, step: 0.1, unit: 'V' }],
  symbol: 'zener',
  analog: {
    nonlinear: true,
    stamp: (s, el) => diodeStamp(s, el, 1e-14, 1, pos(el.props.bv, 5.1, 0.1)),
    commit: (s, el) => {
      el.state.v = vab(s, el);
      el.state.i = diodeCurrent(el.state.v, 1e-14, 1, pos(el.props.bv, 5.1, 0.1));
    },
  },
};

export const LED_VF: Record<string, number> = { red: 1.8, orange: 1.9, yellow: 2.0, green: 2.1, blue: 3.0, white: 3.1 };
const LED_N = 2;
const ledIs = (color: string) => 0.01 / Math.exp((LED_VF[color] ?? 2) / (LED_N * VT));

const led: ComponentDef = {
  type: 'led',
  label: 'LED',
  category: 'Semiconductors',
  description: 'Light-emitting diode. Needs a series resistor! Full brightness at 20 mA, it burns out above ~100 mA.',
  keywords: 'led light emitting diode analog',
  defaultProps: { color: 'red' },
  propSchema: [
    {
      key: 'color',
      label: 'Color',
      type: 'select',
      options: Object.keys(LED_VF).map((c) => ({ value: c, label: `${c} (${LED_VF[c]} V)` })),
    },
  ],
  size: () => ({ w: 80, h: 40 }),
  pins: diodePins,
  symbol: 'led',
  analog: {
    nonlinear: true,
    stamp: (s, el) => {
      if (el.state.burnt) return;
      diodeStamp(s, el, ledIs(el.props.color), LED_N, 0);
    },
    commit: (s, el) => {
      el.state.v = vab(s, el);
      el.state.i = el.state.burnt ? 0 : diodeCurrent(el.state.v, ledIs(el.props.color), LED_N, 0);
      if (el.state.i > 0.1) el.state.burnt = true;
    },
  },
  interact: (s, payload) => {
    if (payload?.repair) s.burnt = false;
    return true;
  },
  display: (ctx) => ({ b: Math.max(0, Math.min(1.2, (ctx.state.i ?? 0) / 0.02)), i: ctx.state.i ?? 0, burnt: !!ctx.state.burnt }),
};

function bjtStamp(s: Stamper, el: AnalogEl, sign: 1 | -1) {
  const is = 1e-14;
  const bf = pos(el.props.beta, 100, 1);
  const br = 1;
  const vcrit = vcritOf(is, VT);
  const { c, b, e } = el.n;
  const st = el.state;
  const rawBe = sign * (s.v(b) - s.v(e));
  const rawBc = sign * (s.v(b) - s.v(c));
  const vbe = pnjlim(rawBe, st.vbe ?? 0, VT, vcrit);
  const vbc = pnjlim(rawBc, st.vbc ?? 0, VT, vcrit);
  if (Math.abs(vbe - rawBe) > 1e-9 || Math.abs(vbc - rawBc) > 1e-9) s.markLimited();
  st.vbe = vbe;
  st.vbc = vbc;
  const ebe = Math.exp(Math.min(vbe / VT, 700));
  const ebc = Math.exp(Math.min(vbc / VT, 700));
  const gf = (is * ebe) / VT;
  const gr = (is * ebc) / VT;
  const Ic = is * (ebe - ebc) - (is / br) * (ebc - 1);
  const Ib = (is / bf) * (ebe - 1) + (is / br) * (ebc - 1);
  const dIc_be = gf;
  const dIc_bc = -gr - gr / br;
  const dIb_be = gf / bf + 1e-12;
  const dIb_bc = gr / br + 1e-12;
  st.ic = sign * Ic;
  st.ib = sign * Ib;
  s.nonlinear(
    [c, b, e],
    [
      [b, e],
      [b, c],
    ],
    [sign * Ic, sign * Ib, -sign * (Ic + Ib)],
    [
      [dIc_be, dIc_bc],
      [dIb_be, dIb_bc],
      [-(dIc_be + dIb_be), -(dIc_bc + dIb_bc)],
    ],
    [sign * vbe, sign * vbc],
  );
  s.conductance(c, e, 1e-12);
}

const bjtPins = (): PinDef[] => [
  { id: 'c', label: 'C', x: 40, y: 0, side: 'top', kind: 'analog' },
  { id: 'b', label: 'B', x: 0, y: 40, side: 'left', kind: 'analog' },
  { id: 'e', label: 'E', x: 40, y: 80, side: 'bottom', kind: 'analog' },
];

const npn: ComponentDef = {
  type: 'npn',
  label: 'NPN Transistor',
  category: 'Semiconductors',
  description: 'Bipolar transistor (Ebers–Moll model). A small base current lets a β times larger collector current flow.',
  keywords: 'npn bjt transistor bipolar 2n2222 bc547 amplifier switch',
  defaultProps: { beta: 100 },
  propSchema: [{ key: 'beta', label: 'β (current gain)', type: 'number', min: 1, max: 1000, step: 10 }],
  size: () => ({ w: 60, h: 80 }),
  pins: bjtPins,
  symbol: 'npn',
  analog: { nonlinear: true, stamp: (s, el) => bjtStamp(s, el, 1) },
  display: (ctx) => ({ ic: ctx.state.ic ?? 0, ib: ctx.state.ib ?? 0 }),
};
const pnp: ComponentDef = {
  ...npn,
  type: 'pnp',
  label: 'PNP Transistor',
  description: 'Bipolar transistor with reversed polarity: turns on when the base is pulled below the emitter.',
  keywords: 'pnp bjt transistor bipolar 2n2907 bc557',
  symbol: 'pnp',
  analog: { nonlinear: true, stamp: (s, el) => bjtStamp(s, el, -1) },
};

function mosStamp(s: Stamper, el: AnalogEl, sign: 1 | -1) {
  const vth = pos(el.props.vth, 1.5, 0);
  const K = pos(el.props.k, 0.02);
  const lambda = 0.01;
  const { d, g, s: src } = el.n;
  const st = el.state;
  let vgs = sign * (s.v(g) - s.v(src));
  let vds = sign * (s.v(d) - s.v(src));
  // simple step limiting
  const lim = (v: number, old: number | undefined, m: number) => (old === undefined ? v : Math.max(old - m, Math.min(old + m, v)));
  const lgs = lim(vgs, st.vgs, 1);
  const lds = lim(vds, st.vds, 2);
  if (Math.abs(lgs - vgs) > 1e-9 || Math.abs(lds - vds) > 1e-9) s.markLimited();
  vgs = lgs;
  vds = lds;
  st.vgs = vgs;
  st.vds = vds;

  const evalF = (vgs: number, vds: number) => {
    const vov = vgs - vth;
    if (vov <= 0) return { id: 0, gm: 0, gds: 0 };
    const cl = 1 + lambda * vds;
    if (vds < vov) {
      const base = vov * vds - (vds * vds) / 2;
      return { id: K * base * cl, gm: K * vds * cl, gds: K * (vov - vds) * cl + K * base * lambda };
    }
    return { id: (K / 2) * vov * vov * cl, gm: K * vov * cl, gds: (K / 2) * vov * vov * lambda };
  };
  let Id: number, dId_gs: number, dId_ds: number;
  if (vds >= 0) {
    const r = evalF(vgs, vds);
    Id = r.id;
    dId_gs = r.gm;
    dId_ds = r.gds;
  } else {
    const r = evalF(vgs - vds, -vds);
    Id = -r.id;
    dId_gs = -r.gm;
    dId_ds = r.gm + r.gds;
  }
  st.id = sign * Id;
  s.nonlinear(
    [d, src],
    [
      [g, src],
      [d, src],
    ],
    [sign * Id, -sign * Id],
    [
      [dId_gs, dId_ds],
      [-dId_gs, -dId_ds],
    ],
    [sign * vgs, sign * vds],
  );
  s.conductance(d, src, 1e-9);
}

const mosPins = (): PinDef[] => [
  { id: 'd', label: 'D', x: 40, y: 0, side: 'top', kind: 'analog' },
  { id: 'g', label: 'G', x: 0, y: 40, side: 'left', kind: 'analog' },
  { id: 's', label: 'S', x: 40, y: 80, side: 'bottom', kind: 'analog' },
];

const nmos: ComponentDef = {
  type: 'nmos',
  label: 'N-MOSFET',
  category: 'Semiconductors',
  description: 'Enhancement N-channel MOSFET (square-law model). Conducts D→S when V_GS > V_th.',
  keywords: 'nmos mosfet fet transistor n-channel 2n7000 irf540',
  defaultProps: { vth: 1.5, k: 0.02 },
  propSchema: [
    { key: 'vth', label: 'Threshold V_th', type: 'number', min: 0, step: 0.1, unit: 'V' },
    { key: 'k', label: 'K (transconductance)', type: 'number', min: 1e-6, step: 0.01, unit: 'A/V²' },
  ],
  size: () => ({ w: 60, h: 80 }),
  pins: mosPins,
  symbol: 'nmos',
  analog: { nonlinear: true, stamp: (s, el) => mosStamp(s, el, 1) },
  display: (ctx) => ({ id: ctx.state.id ?? 0 }),
};
const pmos: ComponentDef = {
  ...nmos,
  type: 'pmos',
  label: 'P-MOSFET',
  description: 'Enhancement P-channel MOSFET. Conducts S→D when the gate is V_th below the source.',
  keywords: 'pmos mosfet fet transistor p-channel',
  symbol: 'pmos',
  analog: { nonlinear: true, stamp: (s, el) => mosStamp(s, el, -1) },
};

// ======================= Switches =======================
const spst: ComponentDef = {
  type: 'spst',
  label: 'Switch (SPST)',
  category: 'Switches',
  description: 'Click to open / close. Closed ≈ 0.01 Ω.',
  keywords: 'switch spst on off toggle analog',
  defaultProps: { closed: false },
  propSchema: [{ key: 'closed', label: 'Closed', type: 'boolean' }],
  size: () => ({ w: 80, h: 40 }),
  pins: () => twoTerminal(),
  symbol: 'spst',
  analog: {
    stamp: (s, el) => {
      if (el.props.closed) s.conductance(el.n.a, el.n.b, 1 / R_ON);
    },
  },
};

const spdt: ComponentDef = {
  type: 'spdt',
  label: 'Switch (SPDT)',
  category: 'Switches',
  description: 'Click to connect COM to either A or B.',
  keywords: 'switch spdt changeover selector analog',
  defaultProps: { pos: 'a' },
  propSchema: [
    {
      key: 'pos',
      label: 'Position',
      type: 'select',
      options: [
        { value: 'a', label: 'A (top)' },
        { value: 'b', label: 'B (bottom)' },
      ],
    },
  ],
  size: () => ({ w: 80, h: 60 }),
  pins: () => [
    { id: 'com', label: 'COM', x: 0, y: 30, side: 'left', kind: 'analog' },
    { id: 'a', label: 'A', x: 80, y: 10, side: 'right', kind: 'analog' },
    { id: 'b', label: 'B', x: 80, y: 50, side: 'right', kind: 'analog' },
  ],
  symbol: 'spdt',
  analog: {
    stamp: (s, el) => s.conductance(el.n.com, el.props.pos === 'b' ? el.n.b : el.n.a, 1 / R_ON),
  },
};

const pushSwitch: ComponentDef = {
  type: 'pushswitch',
  label: 'Push Switch',
  category: 'Switches',
  description: 'Momentary analog switch: conducts only while held down (or the opposite when Normally Closed).',
  keywords: 'push button momentary switch tactile analog',
  defaultProps: { nc: false },
  propSchema: [{ key: 'nc', label: 'Normally closed', type: 'boolean' }],
  size: () => ({ w: 80, h: 40 }),
  pins: () => twoTerminal(),
  symbol: 'pushswitch',
  initState: () => ({ pressed: false }),
  interact: (s, payload) => {
    s.pressed = !!payload.pressed;
    return true;
  },
  analog: {
    stamp: (s, el) => {
      if (!!el.state.pressed !== !!el.props.nc) s.conductance(el.n.a, el.n.b, 1 / R_ON);
    },
  },
  display: (ctx) => ({ pressed: !!ctx.state.pressed }),
};

const relay: ComponentDef = {
  type: 'relay',
  label: 'Relay',
  category: 'Switches',
  description: 'When enough current flows through the coil, COM switches from NC to NO.',
  keywords: 'relay coil electromagnet contact',
  defaultProps: { coilR: 100, onCurrent: 0.02 },
  propSchema: [
    { key: 'coilR', label: 'Coil resistance', type: 'number', min: 1, step: 10, unit: 'Ω' },
    { key: 'onCurrent', label: 'Pull-in current', type: 'number', min: 1e-5, step: 0.005, unit: 'A' },
  ],
  size: () => ({ w: 100, h: 80 }),
  pins: () => [
    { id: 'c1', label: 'L1', x: 0, y: 20, side: 'left', kind: 'analog' },
    { id: 'c2', label: 'L2', x: 0, y: 60, side: 'left', kind: 'analog' },
    { id: 'no', label: 'NO', x: 100, y: 20, side: 'right', kind: 'analog' },
    { id: 'com', label: 'COM', x: 100, y: 40, side: 'right', kind: 'analog' },
    { id: 'nc', label: 'NC', x: 100, y: 60, side: 'right', kind: 'analog' },
  ],
  symbol: 'relay',
  analog: {
    dynamic: true,
    stamp: (s, el) => {
      s.conductance(el.n.c1, el.n.c2, 1 / pos(el.props.coilR, 100, 1e-3));
      s.conductance(el.n.com, el.state.on ? el.n.no : el.n.nc, 1 / R_ON);
    },
    commit: (s, el) => {
      const i = Math.abs(vab(s, el, 'c1', 'c2')) / pos(el.props.coilR, 100, 1e-3);
      const on = pos(el.props.onCurrent, 0.02);
      if (!el.state.on && i >= on) el.state.on = true;
      else if (el.state.on && i < on * 0.6) el.state.on = false;
    },
  },
  display: (ctx) => ({ on: !!ctx.state.on }),
};

export const sources = [battery, currentSource, acSource, ground, vccRail];
export const passives = [resistor, potentiometer, capacitor, inductor, lamp];
export const semis = [diode, zener, led, npn, pnp, nmos, pmos];
export const switches = [spst, spdt, pushSwitch, relay];
