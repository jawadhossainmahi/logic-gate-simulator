import { pinPositions } from './geometry';
import { luSolve } from './lu';
import type { Netlist } from './netlist';
import type { CircuitDoc, ComponentDef } from './types';

/**
 * Wire currents.
 *
 * The circuit solver treats a net as one ideal node, so it knows how much current every pin
 * draws from the net but not how that current travels along the individual wires.
 * We recover it by giving every wire a small resistance proportional to its routed length
 * (like real copper) and solving Kirchhoff's laws inside each net:
 *
 *   - If the wires of a net form a tree, the answer does not depend on the resistances: the current
 *     in a wire is the sum of the currents drawn on its far side (computed directly).
 *   - If the wires form loops (e.g. two parallel wires between the same pins), the current divides
 *     like in a resistor network: shorter paths carry more. We solve the nodal equations L·φ = −I.
 *
 * Tunnels with the same label and all ground symbols are joined by invisible, near-ideal links.
 */

/** conductance of the invisible links (tunnels, ground plane) relative to wires */
const LINK_G = 1e6;

interface GraphEdge {
  a: number; // local vertex indices
  b: number;
  edge: number; // doc edge index, −1 for invisible links
  g: number;
}

interface Component {
  keys: string[];
  edges: GraphEdge[];
  /** tree components: BFS parent info [parent vertex, doc edge index, sign] for every non-root vertex */
  parent: ([number, number, number] | null)[];
  cyclic: boolean;
}

export interface CurrentGraph {
  components: Component[];
  edgeCount: number;
}

export function buildCurrentGraph(doc: CircuitDoc, nl: Netlist, getDef: (t: string) => ComponentDef | undefined): CurrentGraph {
  // absolute pin positions, for wire lengths
  const pos = new Map<string, { x: number; y: number }>();
  for (const node of doc.nodes) {
    const def = getDef(node.type);
    if (!def) continue;
    const pp = pinPositions(node, def);
    for (const id in pp) pos.set(`${node.id}:${id}`, pp[id]);
  }
  const wireG = (a: string, b: string) => {
    const pa = pos.get(a),
      pb = pos.get(b);
    // orthogonal routing: Manhattan length; +10 px for the stubs leaving each pin
    const len = pa && pb ? Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y) + 10 : 100;
    return 1 / len;
  };

  const links: { a: string; b: string; edge: number; g: number }[] = [];
  doc.edges.forEach((e, idx) => {
    const n = nl.edgeNet[e.id];
    if (n === undefined || !nl.netAnalog[n]) return;
    const a = `${e.source}:${e.sourceHandle}`;
    const b = `${e.target}:${e.targetHandle}`;
    if (a !== b) links.push({ a, b, edge: idx, g: wireG(a, b) });
  });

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
  for (const list of groups.values()) for (let i = 1; i < list.length; i++) links.push({ a: list[0], b: list[i], edge: -1, g: LINK_G });

  // adjacency over pin keys
  const adj = new Map<string, number[]>();
  links.forEach((l, li) => {
    if (!adj.has(l.a)) adj.set(l.a, []);
    if (!adj.has(l.b)) adj.set(l.b, []);
    adj.get(l.a)!.push(li);
    adj.get(l.b)!.push(li);
  });

  const seen = new Set<string>();
  const components: Component[] = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const keys = [start];
    const local = new Map([[start, 0]]);
    const parent: Component['parent'] = [null];
    const usedLinks = new Set<number>();
    seen.add(start);
    for (let q = 0; q < keys.length; q++) {
      const u = keys[q];
      for (const li of adj.get(u)!) {
        usedLinks.add(li);
        const l = links[li];
        const v = l.a === u ? l.b : l.a;
        if (seen.has(v)) continue;
        seen.add(v);
        local.set(v, keys.length);
        keys.push(v);
        // +1 when the wire is drawn from u (source) to v (target)
        parent.push([q, l.edge, l.a === u ? 1 : -1]);
      }
    }
    const edges: GraphEdge[] = [...usedLinks].map((li) => {
      const l = links[li];
      return { a: local.get(l.a)!, b: local.get(l.b)!, edge: l.edge, g: l.g };
    });
    components.push({ keys, edges, parent, cyclic: edges.length > keys.length - 1 });
  }
  return { components, edgeCount: doc.edges.length };
}

/**
 * pinCurrent(key) returns the current flowing from the net into the part at that pin,
 * or undefined when it is unknown (ground symbols, pins of sub-circuit blocks).
 * Returns the current through each wire, positive in the source -> target direction.
 */
export function solveWireCurrents(g: CurrentGraph, pinCurrent: (key: string) => number | undefined): Float64Array {
  const out = new Float64Array(g.edgeCount);
  for (const comp of g.components) {
    const n = comp.keys.length;
    const I = new Float64Array(n);
    let known = 0;
    let firstUnknown = -1;
    comp.keys.forEach((k, i) => {
      const c = pinCurrent(k);
      if (c === undefined) {
        if (firstUnknown < 0) firstUnknown = i;
      } else {
        I[i] = c;
        known += c;
      }
    });
    // KCL: the currents drawn from one net sum to zero, so the remainder leaves through the
    // unknown pins. Unknown pins of one net are ground symbols (joined by the invisible ground
    // plane) or sub-circuit pins; giving the remainder to the first one is exact for a single
    // unknown and only affects invisible links for several ground symbols.
    if (firstUnknown >= 0) I[firstUnknown] = -known;

    if (!comp.cyclic) {
      const sub = Float64Array.from(I);
      for (let j = n - 1; j > 0; j--) {
        const [p, edge, sign] = comp.parent[j]!;
        if (edge >= 0) out[edge] = sign * sub[j];
        sub[p] += sub[j];
      }
      continue;
    }

    // loops: nodal analysis of the wire network, vertex 0 is the reference (φ0 = 0)
    const m = n - 1;
    const L = new Float64Array(m * m);
    const rhs = new Float64Array(m);
    for (const e of comp.edges) {
      const a = e.a - 1,
        b = e.b - 1;
      if (a >= 0) L[a * m + a] += e.g;
      if (b >= 0) L[b * m + b] += e.g;
      if (a >= 0 && b >= 0) {
        L[a * m + b] -= e.g;
        L[b * m + a] -= e.g;
      }
    }
    // net injection into the wire network at a pin is −(current drawn by the part)
    for (let i = 1; i < n; i++) rhs[i - 1] = -I[i];
    if (!luSolve(L, rhs, m, new Int32Array(m))) continue;
    const phi = (i: number) => (i === 0 ? 0 : rhs[i - 1]);
    for (const e of comp.edges) {
      if (e.edge < 0) continue;
      // e.a is the wire's source pin, e.b its target pin
      out[e.edge] = e.g * (phi(e.a) - phi(e.b));
    }
  }
  return out;
}
