import { luSolve } from './lu';
import type { AnalogEl, AnalogModel, Logic, Stamper } from './types';
import { VCC } from './types';

/** Output resistance of a logic gate when it drives an analog net. */
export const DRIVER_R = 25;
/** Tiny conductance from every node to ground keeps floating nodes solvable. */
const GMIN = 1e-9;
const MAX_ITER = 80;

export interface AnalogItem {
  model: AnalogModel;
  el: AnalogEl;
}

/**
 * Modified Nodal Analysis solver.
 * Unknown vector x = [node voltages (nNodes) ..., branch currents (nBranches) ...]
 */
export class AnalogSolver implements Stamper {
  readonly N: number;
  private A: Float64Array;
  private rhs: Float64Array;
  private perm: Int32Array;
  /** current guess / solution */
  x: Float64Array;
  /** last accepted solution */
  private xAcc: Float64Array;
  private limited = false;
  readonly nonlinearPresent: boolean;
  readonly dynamicPresent: boolean;
  time = 0;
  dt = 1e-5;
  error: string | null = null;
  warning: string | null = null;

  constructor(
    readonly nNodes: number,
    readonly nBranches: number,
    readonly items: AnalogItem[],
    /** analog node index of every digital output that drives an analog net */
    readonly driverNodes: number[],
  ) {
    this.N = nNodes + nBranches;
    this.A = new Float64Array(this.N * this.N);
    this.rhs = new Float64Array(this.N);
    this.perm = new Int32Array(this.N);
    this.x = new Float64Array(this.N);
    this.xAcc = new Float64Array(this.N);
    this.nonlinearPresent = items.some((i) => i.model.nonlinear);
    this.dynamicPresent = items.some((i) => i.model.dynamic);
  }

  // ---------- Stamper API ----------
  v(node: number): number {
    return node < 0 ? 0 : this.x[node];
  }
  branch(idx: number): number {
    return this.x[this.nNodes + idx];
  }
  conductance(a: number, b: number, g: number): void {
    const N = this.N;
    if (a >= 0) this.A[a * N + a] += g;
    if (b >= 0) this.A[b * N + b] += g;
    if (a >= 0 && b >= 0) {
      this.A[a * N + b] -= g;
      this.A[b * N + a] -= g;
    }
  }
  current(from: number, to: number, i: number): void {
    if (from >= 0) this.rhs[from] -= i;
    if (to >= 0) this.rhs[to] += i;
  }
  voltageSource(pos: number, neg: number, branchIdx: number, volts: number): void {
    const N = this.N;
    const k = this.nNodes + branchIdx;
    if (pos >= 0) {
      this.A[pos * N + k] += 1;
      this.A[k * N + pos] += 1;
    }
    if (neg >= 0) {
      this.A[neg * N + k] -= 1;
      this.A[k * N + neg] -= 1;
    }
    this.rhs[k] += volts;
  }
  nonlinear(terminals: number[], controls: [number, number][], i0: number[], g: number[][], v0: number[]): void {
    const N = this.N;
    for (let t = 0; t < terminals.length; t++) {
      const nt = terminals[t];
      if (nt < 0) continue;
      let r = -i0[t];
      const row = g[t];
      for (let k = 0; k < controls.length; k++) {
        const gk = row[k];
        if (gk === 0) continue;
        const [p, n] = controls[k];
        if (p >= 0) this.A[nt * N + p] += gk;
        if (n >= 0) this.A[nt * N + n] -= gk;
        r += gk * v0[k];
      }
      this.rhs[nt] += r;
    }
  }
  markLimited(): void {
    this.limited = true;
  }

  // ---------- Solve ----------
  private build(driverValues: Logic[]) {
    this.A.fill(0);
    this.rhs.fill(0);
    const N = this.N;
    for (let i = 0; i < this.nNodes; i++) this.A[i * N + i] += GMIN;
    for (const it of this.items) it.model.stamp(this, it.el);
    const gd = 1 / DRIVER_R;
    for (let d = 0; d < this.driverNodes.length; d++) {
      const node = this.driverNodes[d];
      if (node < 0) continue;
      const v = driverValues[d];
      if (v === 1) {
        this.A[node * N + node] += gd;
        this.rhs[node] += VCC * gd;
      } else if (v === 0) {
        this.A[node * N + node] += gd;
      }
    }
  }

  /** Solve one time point. Does not commit reactive element state. */
  solve(time: number, dt: number, driverValues: Logic[]): boolean {
    this.time = time;
    this.dt = dt;
    this.error = null;
    if (this.N === 0) return true;
    this.x.set(this.xAcc);
    const sol = new Float64Array(this.N);
    const iters = this.nonlinearPresent ? MAX_ITER : 1;
    for (let it = 0; it < iters; it++) {
      this.limited = false;
      this.build(driverValues);
      sol.set(this.rhs);
      if (!luSolve(this.A, sol, this.N, this.perm)) {
        this.error = 'Singular circuit: check for loops of voltage sources / ammeters or shorted sources.';
        this.x.set(this.xAcc);
        return false;
      }
      let converged = !this.limited;
      if (converged) {
        for (let i = 0; i < this.nNodes; i++) {
          const d = Math.abs(sol[i] - this.x[i]);
          if (d > 1e-6 + 1e-4 * Math.max(Math.abs(sol[i]), Math.abs(this.x[i]))) {
            converged = false;
            break;
          }
        }
      }
      this.x.set(sol);
      if (converged && it > 0) break;
      if (!this.nonlinearPresent) break;
      if (it === iters - 1) this.warning = 'Analog solver did not fully converge at t=' + time.toExponential(2);
    }
    return true;
  }

  /**
   * Work out, for every element, the current flowing into each of its pins.
   * Re-runs every stamp against a recorder that evaluates I = A·x − b for that element only.
   * Must be called after solve() and before commit().
   */
  recordTerminalCurrents() {
    const x = this.x;
    const nNodes = this.nNodes;
    let acc = new Map<number, number>();
    const add = (node: number, i: number) => acc.set(node, (acc.get(node) ?? 0) + i);
    const v = (n: number) => (n < 0 ? 0 : x[n]);
    const rec: Stamper = {
      v,
      branch: (k) => x[nNodes + k],
      conductance: (a, b, g) => {
        const i = g * (v(a) - v(b));
        add(a, i);
        add(b, -i);
      },
      current: (from, to, i) => {
        add(from, i);
        add(to, -i);
      },
      voltageSource: (pos, neg, k) => {
        const i = x[nNodes + k];
        add(pos, i);
        add(neg, -i);
      },
      nonlinear: (terminals, controls, i0, g, v0) => {
        for (let t = 0; t < terminals.length; t++) {
          let i = i0[t];
          for (let k = 0; k < controls.length; k++) {
            const [p, n] = controls[k];
            i += g[t][k] * (v(p) - v(n) - v0[k]);
          }
          add(terminals[t], i);
        }
      },
      markLimited: () => {},
      time: this.time,
      dt: this.dt,
    };
    for (const it of this.items) {
      acc = new Map();
      it.model.stamp(rec, it.el);
      const pinI: Record<string, number> = {};
      const used = new Set<number>();
      for (const pin in it.el.n) {
        const node = it.el.n[pin];
        if (used.has(node)) {
          pinI[pin] = 0; // two pins of one part on the same net: give it all to the first
          continue;
        }
        used.add(node);
        pinI[pin] = acc.get(node) ?? 0;
      }
      it.el.pinI = pinI;
    }
  }

  commit() {
    for (const it of this.items) it.model.commit?.(this, it.el);
    this.xAcc.set(this.x);
  }

  nodeVoltage(node: number): number {
    return node < 0 ? 0 : this.xAcc[node];
  }
}

// ---------- Device helpers ----------
export const VT = 0.025852; // thermal voltage at 300K

/** SPICE junction voltage limiting */
export function pnjlim(vnew: number, vold: number, vt: number, vcrit: number): number {
  if (vnew > vcrit && Math.abs(vnew - vold) > 2 * vt) {
    if (vold > 0) {
      const arg = 1 + (vnew - vold) / vt;
      vnew = arg > 0 ? vold + vt * Math.log(arg) : vcrit;
    } else {
      vnew = vt * Math.log(vnew / vt);
    }
  }
  return vnew;
}

export function vcritOf(is: number, nvt: number) {
  return nvt * Math.log(nvt / (Math.SQRT2 * is));
}
