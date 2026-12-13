import type { CircuitDoc, Props } from './types';

/** tiny builder for circuits in code (tests + example circuits) */
export class CircuitBuilder {
  doc: CircuitDoc = { nodes: [], edges: [] };
  private n = 0;
  add(type: string, props: Props = {}, x = 0, y = 0, rot = 0): string {
    const id = `${type}_${++this.n}`;
    this.doc.nodes.push({ id, type, position: { x, y }, data: { props, rot } });
    return id;
  }
  wire(a: string, pa: string, b: string, pb: string) {
    this.doc.edges.push({ id: `e${this.doc.edges.length + 1}_${a}_${b}`, source: a, sourceHandle: pa, target: b, targetHandle: pb });
    return this;
  }
}
