import { getDef } from '../library';
import { Engine } from './engine';
import type { CircuitDoc } from './types';

export interface TruthTableResult {
  inputs: { id: string; name: string }[];
  outputs: { id: string; name: string }[];
  rows: { in: number[]; out: number[] }[];
}

export const MAX_TT_INPUTS = 10;

/** Enumerate every combination of the toggle switches and read every logic LED. */
export function computeTruthTable(doc: CircuitDoc): TruthTableResult | { error: string } {
  const toggles = doc.nodes.filter((n) => n.type === 'toggle').sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
  const probes = doc.nodes.filter((n) => n.type === 'probe').sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
  if (!toggles.length) return { error: 'Add at least one Toggle Switch as an input.' };
  if (!probes.length) return { error: 'Add at least one Logic LED as an output.' };
  if (toggles.length > MAX_TT_INPUTS) return { error: `Too many inputs (${toggles.length}). The maximum is ${MAX_TT_INPUTS}.` };

  const name = (n: (typeof toggles)[number], i: number, p: string) => String(n.data.props.label || `${p}${i}`);
  const inputs = toggles.map((n, i) => ({ id: n.id, name: name(n, i, 'IN') }));
  const outputs = probes.map((n, i) => ({ id: n.id, name: name(n, i, 'OUT') }));
  const rows: TruthTableResult['rows'] = [];
  const k = toggles.length;
  for (let m = 0; m < 1 << k; m++) {
    const bits = toggles.map((_, i) => (m >> (k - 1 - i)) & 1); // first input = MSB
    const clone: CircuitDoc = {
      edges: doc.edges,
      nodes: doc.nodes.map((n) => {
        const ti = toggles.indexOf(n);
        return ti >= 0 ? { ...n, data: { ...n.data, props: { ...n.data.props, on: !!bits[ti] } } } : n;
      }),
    };
    const e = new Engine(getDef);
    e.load(clone);
    // let a few short steps pass so analog parts settle
    if (e.hasAnalog) for (let s = 0; s < 20; s++) e.step(1e-4);
    rows.push({ in: bits, out: probes.map((p) => e.pinLogic(p.id, 'in')) });
  }
  return { inputs, outputs, rows };
}

// -------- Quine–McCluskey minimisation (sum of products) --------
interface Implicant {
  value: number;
  mask: number; // bits that are "don't care"
  covers: number[];
}

export function minimize(nVars: number, minterms: number[], names: string[]): string {
  if (!minterms.length) return '0';
  if (minterms.length === 1 << nVars) return '1';
  let groups: Implicant[] = minterms.map((m) => ({ value: m, mask: 0, covers: [m] }));
  const primes: Implicant[] = [];
  while (groups.length) {
    const next = new Map<string, Implicant>();
    const used = new Set<number>();
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const a = groups[i],
          b = groups[j];
        if (a.mask !== b.mask) continue;
        const diff = a.value ^ b.value;
        if (diff && (diff & (diff - 1)) === 0) {
          used.add(i);
          used.add(j);
          const imp = { value: a.value & ~diff, mask: a.mask | diff, covers: [...new Set([...a.covers, ...b.covers])] };
          next.set(`${imp.value}/${imp.mask}`, imp);
        }
      }
    groups.forEach((g, i) => !used.has(i) && primes.push(g));
    groups = [...next.values()];
  }
  // greedy cover: essential primes first, then the largest remaining
  const remaining = new Set(minterms);
  const chosen: Implicant[] = [];
  for (const m of minterms) {
    const covering = primes.filter((p) => p.covers.includes(m));
    if (covering.length === 1 && !chosen.includes(covering[0])) {
      chosen.push(covering[0]);
      covering[0].covers.forEach((c) => remaining.delete(c));
    }
  }
  while (remaining.size) {
    let best = primes[0];
    let bestN = -1;
    for (const p of primes) {
      const n = p.covers.filter((c) => remaining.has(c)).length;
      if (n > bestN) {
        best = p;
        bestN = n;
      }
    }
    chosen.push(best);
    best.covers.forEach((c) => remaining.delete(c));
  }
  return chosen
    .map((p) => {
      const terms: string[] = [];
      for (let i = 0; i < nVars; i++) {
        const bit = 1 << (nVars - 1 - i);
        if (p.mask & bit) continue;
        terms.push(p.value & bit ? names[i] : `${names[i]}'`);
      }
      return terms.length ? terms.join('·') : '1';
    })
    .join(' + ');
}
