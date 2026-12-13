import type { CircuitDoc, ComponentDef } from './types';
import type { Netlist } from './netlist';

/**
 * Wires have zero resistance, so their currents are not unknowns of the MNA system.
 * We recover them with Kirchhoff's current law: inside one net, the wires form a graph
 * whose vertices are pins. For a spanning tree of that graph, the current through a tree
 * wire equals the sum of the currents drawn by all pins on the far side of it.
 * (Wires that close a loop inside a net carry an undetermined share; we show 0 for them.)
 */
export interface CurrentGraph {
  /** pin keys "nodeId:pinId" in BFS order, per connected component */
  components: string[][];
  /** for every non-root pin: [parent pin, edge index or -1 for virtual links, sign] */
  parent: Map<string, [string, number, number]>;
  edgeCount: number;
}

export function buildCurrentGraph(doc: CircuitDoc, nl: Netlist, getDef: (t: string) => ComponentDef | undefined): CurrentGraph {
  const adj = new Map<string, [string, number][]>();
  const link = (a: string, b: string, idx: number) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a)!.push([b, idx]);
    adj.get(b)!.push([a, idx]);
  };
  const analogEdge = (e: CircuitDoc['edges'][number]) => {
    const n = nl.edgeNet[e.id];
    return n !== undefined && nl.netAnalog[n];
  };
  const edgeEnds: [string, string][] = [];
  doc.edges.forEach((e, idx) => {
    const a = `${e.source}:${e.sourceHandle}`;
    const b = `${e.target}:${e.targetHandle}`;
    edgeEnds[idx] = [a, b];
    if (analogEdge(e) && a !== b) link(a, b, idx);
  });

  // virtual links: tunnels with the same label, and all ground symbols
  const groups = new Map<string, string[]>();
  for (const node of doc.nodes) {
    const def = getDef(node.type);
    if (!def) continue;
    let key: string | null = null;
    if (def.netRole === 'ground') key = 'gnd';
    else if (def.netRole === 'tunnel') key = `t:${String(node.data?.props?.label ?? def.defaultProps.label ?? '')}`;
    if (!key) continue;
    const pin = def.pins({ ...def.defaultProps, ...node.data.props })[0];
    if (!pin) continue;
    const list = groups.get(key) ?? [];
    list.push(`${node.id}:${pin.id}`);
    groups.set(key, list);
  }
  for (const list of groups.values()) for (let i = 1; i < list.length; i++) link(list[0], list[i], -1);

  const parent = new Map<string, [string, number, number]>();
  const seen = new Set<string>();
  const components: string[][] = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const order = [start];
    seen.add(start);
    for (let q = 0; q < order.length; q++) {
      const u = order[q];
      for (const [v, idx] of adj.get(u)!) {
        if (seen.has(v)) continue;
        seen.add(v);
        // +1 when the wire is drawn from u (source) to v (target)
        const sign = idx >= 0 && edgeEnds[idx][0] === u ? 1 : -1;
        parent.set(v, [u, idx, sign]);
        order.push(v);
      }
    }
    components.push(order);
  }
  return { components, parent, edgeCount: doc.edges.length };
}

/**
 * pinCurrent(key) returns the current flowing from the net into the part at that pin,
 * or undefined when it is unknown (e.g. the pin of a sub-circuit block).
 * Returns the current through each wire, positive in the source -> target direction.
 */
export function solveWireCurrents(g: CurrentGraph, pinCurrent: (key: string) => number | undefined): Float64Array {
  const out = new Float64Array(g.edgeCount);
  const sub = new Map<string, number>();
  for (const comp of g.components) {
    let known = 0;
    const unknown: string[] = [];
    for (const k of comp) {
      const i = pinCurrent(k);
      if (i === undefined) unknown.push(k);
      else {
        sub.set(k, i);
        known += i;
      }
    }
    // KCL: everything in one net sums to zero, so the remainder must leave through the
    // unknown pins (ground symbols, sub-circuit pins). Ground symbols are linked to each other
    // invisibly, so which of them takes the remainder does not change any drawn wire.
    unknown.forEach((k, i) => sub.set(k, i === 0 ? -known : 0));
    for (let j = comp.length - 1; j > 0; j--) {
      const k = comp[j];
      const [p, idx, sign] = g.parent.get(k)!;
      const s = sub.get(k)!;
      if (idx >= 0) out[idx] = sign * s;
      sub.set(p, sub.get(p)! + s);
    }
  }
  return out;
}
