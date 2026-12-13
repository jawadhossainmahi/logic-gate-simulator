import type { ComponentDef, DigitalCtx, Logic } from '../engine/types';
import { LX } from '../engine/types';
import { notL } from './gates';
import { active, chip, edge } from './helpers';

const edgeField = {
  key: 'edge',
  label: 'Trigger',
  type: 'select' as const,
  options: [
    { value: 'rising', label: 'Rising edge' },
    { value: 'falling', label: 'Falling edge' },
  ],
};

const qOut = (q: Logic) => ({ q, nq: notL(q) });
const labels = { q: 'Q', nq: 'Q̄', clk: 'CLK', pre: 'PRE', clr: 'CLR', d: 'D', j: 'J', k: 'K', t: 'T', s: 'S', r: 'R', en: 'EN' };
const known = (v: Logic): Logic => (v === 0 || v === 1 ? v : LX);

/** handles async preset/clear and the clock edge; returns true when a clocked update should happen */
function clocked(ctx: DigitalCtx): boolean | 'async' {
  const s = ctx.state;
  if (s.q === undefined) s.q = 0;
  const e = edge(s, ctx.get('clk'), ctx.props.edge === 'falling');
  if (active(ctx.get('clr'))) {
    s.q = 0;
    return 'async';
  }
  if (active(ctx.get('pre'))) {
    s.q = 1;
    return 'async';
  }
  return e;
}

export const flipflops: ComponentDef[] = [
  chip({
    type: 'srlatch',
    label: 'SR Latch',
    category: 'Flip-Flops',
    title: 'SR',
    description: 'S = 1 sets Q, R = 1 resets Q, both 0 holds. S = R = 1 is invalid (both outputs 0).',
    keywords: 'sr latch set reset memory nor',
    inputs: () => ['s', 'r'],
    outputs: () => ['q', 'nq'],
    labels,
    initState: () => ({ q: 0, nq: 1 }),
    evaluate: (ctx) => {
      const s = ctx.state;
      const S = ctx.get('s'),
        R = ctx.get('r');
      if (S === 1 && R === 1) {
        s.q = 0;
        s.nq = 0;
      } else if (S === 1) {
        s.q = 1;
        s.nq = 0;
      } else if (R === 1) {
        s.q = 0;
        s.nq = 1;
      } else if (s.q === 0 && s.nq === 0) {
        s.q = LX;
        s.nq = LX;
      }
      return { q: s.q, nq: s.nq };
    },
  }),
  chip({
    type: 'dlatch',
    label: 'Gated D Latch',
    category: 'Flip-Flops',
    title: 'D LATCH',
    description: 'Transparent while EN = 1 (Q follows D); holds when EN = 0.',
    keywords: 'd latch gated transparent memory',
    inputs: () => ['d', 'en'],
    outputs: () => ['q', 'nq'],
    labels,
    initState: () => ({ q: 0 }),
    evaluate: (ctx) => {
      if (ctx.get('en') === 1) ctx.state.q = known(ctx.get('d'));
      return qOut(ctx.state.q);
    },
  }),
  chip({
    type: 'dff',
    label: 'D Flip-Flop',
    category: 'Flip-Flops',
    title: 'D FF',
    description: 'Q takes the value of D on the clock edge. PRE / CLR force Q to 1 / 0 (active high).',
    keywords: 'd flip flop dff register edge triggered',
    defaultProps: { edge: 'rising' },
    propSchema: [edgeField],
    inputs: () => ['d', 'clk'],
    outputs: () => ['q', 'nq'],
    top: () => ['pre'],
    bottom: () => ['clr'],
    clocks: ['clk'],
    labels,
    initState: () => ({ q: 0 }),
    evaluate: (ctx) => {
      if (clocked(ctx) === true) ctx.state.q = known(ctx.get('d'));
      return qOut(ctx.state.q);
    },
  }),
  chip({
    type: 'jkff',
    label: 'JK Flip-Flop',
    category: 'Flip-Flops',
    title: 'JK FF',
    description: 'On the clock edge: J=K=0 hold, J=1 set, K=1 reset, J=K=1 toggle.',
    keywords: 'jk flip flop toggle',
    defaultProps: { edge: 'rising' },
    propSchema: [edgeField],
    inputs: () => ['j', 'clk', 'k'],
    outputs: () => ['q', 'nq'],
    top: () => ['pre'],
    bottom: () => ['clr'],
    clocks: ['clk'],
    labels,
    initState: () => ({ q: 0 }),
    evaluate: (ctx) => {
      if (clocked(ctx) === true) {
        const J = ctx.get('j'),
          K = ctx.get('k'),
          q = ctx.state.q;
        if (J === 0 && K === 0) ctx.state.q = q;
        else if (J === 1 && K === 0) ctx.state.q = 1;
        else if (J === 0 && K === 1) ctx.state.q = 0;
        else if (J === 1 && K === 1) ctx.state.q = notL(q);
        else ctx.state.q = LX;
      }
      return qOut(ctx.state.q);
    },
  }),
  chip({
    type: 'tff',
    label: 'T Flip-Flop',
    category: 'Flip-Flops',
    title: 'T FF',
    description: 'Toggles Q on every clock edge while T = 1.',
    keywords: 't flip flop toggle divider',
    defaultProps: { edge: 'rising' },
    propSchema: [edgeField],
    inputs: () => ['t', 'clk'],
    outputs: () => ['q', 'nq'],
    top: () => ['pre'],
    bottom: () => ['clr'],
    clocks: ['clk'],
    labels,
    initState: () => ({ q: 0 }),
    evaluate: (ctx) => {
      if (clocked(ctx) === true) {
        const T = ctx.get('t');
        if (T === 1) ctx.state.q = notL(ctx.state.q);
        else if (T !== 0) ctx.state.q = LX;
      }
      return qOut(ctx.state.q);
    },
  }),
];
