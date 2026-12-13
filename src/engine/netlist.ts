import type { CircuitDoc, ComponentDef, PinDef, Props } from './types';

export interface FlatComp {
  /** full id, subcircuit parts are prefixed `instanceId/` */
  id: string;
  /** id of the top-level node this part belongs to */
  topId: string;
  def: ComponentDef;
  props: Props;
  pins: PinDef[];
  pinNet: Record<string, number>;
}

export interface Netlist {
  comps: FlatComp[];
  netCount: number;
  netAnalog: boolean[];
  groundNet: number;
  /** top-level edge id -> net */
  edgeNet: Record<string, number>;
  /** top-level node id -> pin id -> net */
  pinNets: Record<string, Record<string, number>>;
}

class UnionFind {
  parent = new Map<string, string>();
  find(k: string): string {
    if (!this.parent.has(k)) {
      this.parent.set(k, k);
      return k;
    }
    let r = k;
    while (this.parent.get(r) !== r) r = this.parent.get(r)!;
    // path compression
    while (this.parent.get(k) !== r) {
      const next = this.parent.get(k)!;
      this.parent.set(k, r);
      k = next;
    }
    return r;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

const GND_KEY = '__GND__';

export function buildNetlist(doc: CircuitDoc, getDef: (type: string) => ComponentDef | undefined): Netlist {
  const uf = new UnionFind();
  const comps: Omit<FlatComp, 'pinNet'>[] = [];
  const topPins: { nodeId: string; pins: PinDef[] }[] = [];
  let hasGround = false;

  const flatten = (d: CircuitDoc, prefix: string, topId: string | null, depth: number) => {
    if (depth > 16) return; // recursion guard
    const tunnels = new Map<string, string>();
    for (const node of d.nodes) {
      const def = getDef(node.type);
      if (!def) continue;
      const props = { ...def.defaultProps, ...(node.data?.props ?? {}) };
      const fullId = prefix + node.id;
      const pins = def.pins(props);
      const myTop = topId ?? node.id;
      if (topId === null) topPins.push({ nodeId: node.id, pins });
      for (const p of pins) uf.find(`${fullId}:${p.id}`);

      if (node.type.startsWith('sub:')) {
        const sub = (def as any).subcircuit as import('./types').SubcircuitDef | undefined;
        if (!sub) continue;
        flatten(sub.doc, fullId + '/', myTop, depth + 1);
        for (const port of sub.ports) uf.union(`${fullId}:${port.nodeId}`, `${fullId}/${port.nodeId}:p`);
        continue;
      }
      if (def.netRole === 'ground') {
        hasGround = true;
        for (const p of pins) uf.union(`${fullId}:${p.id}`, GND_KEY);
      }
      if (def.netRole === 'tunnel') {
        const label = String(props.label ?? '');
        const key = `${fullId}:${pins[0].id}`;
        const prev = tunnels.get(label);
        if (prev) uf.union(prev, key);
        else tunnels.set(label, key);
      }
      comps.push({ id: fullId, topId: myTop, def, props, pins });
    }
    for (const e of d.edges) {
      if (!e.sourceHandle || !e.targetHandle) continue;
      uf.union(`${prefix}${e.source}:${e.sourceHandle}`, `${prefix}${e.target}:${e.targetHandle}`);
    }
  };

  flatten(doc, '', null, 0);

  // assign net indices
  const rootIndex = new Map<string, number>();
  const netOf = (key: string) => {
    const r = uf.find(key);
    let i = rootIndex.get(r);
    if (i === undefined) {
      i = rootIndex.size;
      rootIndex.set(r, i);
    }
    return i;
  };

  const groundNet = hasGround ? netOf(GND_KEY) : -1;
  const flat: FlatComp[] = comps.map((c) => {
    const pinNet: Record<string, number> = {};
    for (const p of c.pins) pinNet[p.id] = netOf(`${c.id}:${p.id}`);
    return { ...c, pinNet };
  });

  const pinNets: Record<string, Record<string, number>> = {};
  for (const tp of topPins) {
    const m: Record<string, number> = {};
    for (const p of tp.pins) m[p.id] = netOf(`${tp.nodeId}:${p.id}`);
    pinNets[tp.nodeId] = m;
  }

  const edgeNet: Record<string, number> = {};
  for (const e of doc.edges) {
    if (!e.sourceHandle) continue;
    const key = `${e.source}:${e.sourceHandle}`;
    if (uf.parent.has(key)) edgeNet[e.id] = netOf(key);
  }

  const netCount = rootIndex.size;
  const netAnalog = new Array<boolean>(netCount).fill(false);
  for (const c of flat) for (const p of c.pins) if (p.kind === 'analog') netAnalog[c.pinNet[p.id]] = true;
  if (groundNet >= 0) netAnalog[groundNet] = true;

  return { comps: flat, netCount, netAnalog, groundNet, edgeNet, pinNets };
}
