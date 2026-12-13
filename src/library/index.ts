import type { Category, ComponentDef, PinDef, SubcircuitDef } from '../engine/types';
import { passives, semis, sources, switches } from './analogParts';
import { combinational } from './combinational';
import { flipflops } from './flipflops';
import { gates } from './gates';
import { G } from './helpers';
import { instruments, wiring } from './instruments';
import { io } from './io';
import { sequential } from './sequential';

export const builtinDefs: ComponentDef[] = [
  ...io,
  ...gates,
  ...flipflops,
  ...combinational,
  ...sequential,
  ...sources,
  ...passives,
  ...semis,
  ...switches,
  ...instruments,
  ...wiring,
];

export const CATEGORY_ORDER: Category[] = [
  'Inputs',
  'Outputs',
  'Gates',
  'Flip-Flops',
  'Combinational',
  'Sequential',
  'Sources',
  'Passives',
  'Semiconductors',
  'Switches',
  'Instruments',
  'Wiring',
  'Custom',
];

const builtinMap = new Map(builtinDefs.map((d) => [d.type, d]));
const customMap = new Map<string, ComponentDef>();

export function getDef(type: string): ComponentDef | undefined {
  return builtinMap.get(type) ?? customMap.get(type);
}

export function subcircuitType(id: string) {
  return `sub:${id}`;
}

export function makeSubcircuitDef(sub: SubcircuitDef): ComponentDef {
  const left = sub.ports.filter((p) => p.side === 'left');
  const right = sub.ports.filter((p) => p.side === 'right');
  const rows = Math.max(left.length, right.length, 1);
  const w = 120;
  const h = (rows + 1) * G;
  const pins: PinDef[] = [
    ...left.map((p, i): PinDef => ({ id: p.nodeId, label: p.label, x: 0, y: (i + 1) * G, side: 'left', kind: 'probe' })),
    ...right.map((p, i): PinDef => ({ id: p.nodeId, label: p.label, x: w, y: (i + 1) * G, side: 'right', kind: 'probe' })),
  ];
  return {
    type: subcircuitType(sub.id),
    label: sub.name,
    category: 'Custom',
    description: `Custom sub-circuit with ${sub.doc.nodes.length} parts.`,
    keywords: 'custom subcircuit block',
    defaultProps: {},
    size: () => ({ w, h }),
    pins: () => pins,
    symbol: 'chip',
    title: sub.name,
    subcircuit: sub,
  };
}

/** replace all custom definitions */
export function setCustomDefs(subs: SubcircuitDef[]) {
  customMap.clear();
  for (const s of subs) customMap.set(subcircuitType(s.id), makeSubcircuitDef(s));
}

export function allDefs(): ComponentDef[] {
  return [...builtinDefs, ...customMap.values()];
}
