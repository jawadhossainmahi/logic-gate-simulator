import { AnalogSolver, DRIVER_R, type AnalogItem } from './analog';
import { buildCurrentGraph, solveWireCurrents, type CurrentGraph } from './currents';
import { buildNetlist, type FlatComp, type Netlist } from './netlist';
import type { CircuitDoc, ComponentDef, DigitalCtx, DisplayCtx, Logic, Props } from './types';
import { LX, LZ, VCC, V_THRESHOLD } from './types';

interface SimComp {
  fc: FlatComp;
  def: ComponentDef;
  props: Props;
  state: any;
  outPins: string[];
  outNets: number[];
  outVals: Logic[];
  ctx: DigitalCtx & DisplayCtx;
}

export interface EngineSnapshot {
  time: number;
  netLogic: Uint8Array;
  /** NaN for nets that are purely digital */
  netVolt: Float64Array;
  display: Record<string, any>;
  /** current through each top-level wire (doc edge order), source -> target positive */
  edgeCurrent: Float64Array;
  error: string | null;
  warning: string | null;
}

export interface EngineSettings {
  /** largest analog time step in seconds */
  maxDt: number;
}

const NOT_ANALOG = -2;
const MAX_WAVES = 2000;

export class Engine {
  nl!: Netlist;
  comps: SimComp[] = [];
  netLogic = new Uint8Array(0);
  netVolt = new Float64Array(0);
  private netDrivers: [number, number][][] = [];
  private netReaders: number[][] = [];
  /** net -> analog node (-1 ground, -2 not analog) */
  private netNode = new Int32Array(0);
  private analogNets: number[] = [];
  private solver: AnalogSolver | null = null;
  private driverList: [number, number][] = [];
  private driverValues: Logic[] = [];
  private dirty = new Set<number>();
  private tickers: number[] = [];
  private samplers: number[] = [];
  private byTopId = new Map<string, number>();
  private analogDirty = true;
  private currentGraph: CurrentGraph | null = null;
  private compItem = new Map<number, AnalogItem>();
  private currentsWanted = true;
  private driverI: number[] = [];
  /** id -> index into snapshot.edgeCurrent */
  edgeIndex: Record<string, number> = {};
  private maxFreq = 0;
  time = 0;
  oscillating = false;
  settings: EngineSettings = { maxDt: 1e-4 };

  constructor(private getDef: (type: string) => ComponentDef | undefined) {}

  /** (Re)build the simulation. States of parts with the same id/type survive. */
  load(doc: CircuitDoc) {
    const prev = new Map<string, SimComp>();
    for (const c of this.comps) prev.set(c.fc.id, c);

    const nl = buildNetlist(doc, this.getDef);
    this.nl = nl;
    const nNets = nl.netCount;
    this.netLogic = new Uint8Array(nNets).fill(LZ);
    this.netVolt = new Float64Array(nNets).fill(NaN);
    this.netDrivers = Array.from({ length: nNets }, () => []);
    this.netReaders = Array.from({ length: nNets }, () => []);
    this.netNode = new Int32Array(nNets).fill(NOT_ANALOG);
    this.dirty.clear();
    this.tickers = [];
    this.samplers = [];
    this.byTopId.clear();
    this.oscillating = false;
    this.maxFreq = 0;

    // analog node numbering
    let nNodes = 0;
    this.analogNets = [];
    for (let n = 0; n < nNets; n++) {
      if (!nl.netAnalog[n]) continue;
      this.analogNets.push(n);
      this.netNode[n] = n === nl.groundNet ? -1 : nNodes++;
    }

    const engine = this;
    this.comps = nl.comps.map((fc, idx) => {
      const def = fc.def;
      const old = prev.get(fc.id);
      const reuse = old && old.def.type === def.type;
      const outPins = fc.pins.filter((p) => p.kind === 'digital' && p.dir === 'out').map((p) => p.id);
      const state = reuse ? old!.state : (def.initState?.(fc.props) ?? {});
      const outVals: Logic[] = outPins.map((pid) => (reuse ? (old!.outVals[old!.outPins.indexOf(pid)] ?? LZ) : LZ));
      const pinNet = fc.pinNet;
      const comp: SimComp = {
        fc,
        def,
        props: fc.props,
        state,
        outPins,
        outNets: outPins.map((p) => pinNet[p]),
        outVals,
        ctx: {
          get: (pin: string) => {
            const n = pinNet[pin];
            return n === undefined ? LZ : (engine.netLogic[n] as Logic);
          },
          volt: (pin: string) => engine.netVoltage(pinNet[pin]),
          state,
          props: fc.props,
          time: 0,
        },
      };
      outPins.forEach((p, oi) => this.netDrivers[pinNet[p]].push([idx, oi]));
      for (const p of fc.pins) if (p.kind === 'digital' && p.dir === 'in') this.netReaders[pinNet[p.id]].push(idx);
      if (def.tick) this.tickers.push(idx);
      if (def.sample) this.samplers.push(idx);
      if (def.maxFreq) this.maxFreq = Math.max(this.maxFreq, def.maxFreq(fc.props));
      if (fc.id === fc.topId) this.byTopId.set(fc.id, idx);
      if (def.evaluate) this.dirty.add(idx);
      return comp;
    });
    // de-duplicate readers
    this.netReaders = this.netReaders.map((r) => [...new Set(r)]);

    // digital nets start from the restored outputs
    for (let n = 0; n < nNets; n++) if (this.netNode[n] === NOT_ANALOG) this.netLogic[n] = this.resolve(n);

    // analog elements
    const items: AnalogItem[] = [];
    this.compItem.clear();
    let nBranches = 0;
    this.comps.forEach((c, ci) => {
      const model = c.def.analog;
      if (!model) return;
      const n: Record<string, number> = {};
      for (const p of c.fc.pins) if (p.kind === 'analog') n[p.id] = this.netNode[c.fc.pinNet[p.id]];
      const nb = model.branches?.(c.props) ?? 0;
      const vs = Array.from({ length: nb }, () => nBranches++);
      const item = { model, el: { n, vs, props: c.props, state: c.state } };
      items.push(item);
      this.compItem.set(ci, item);
    });
    this.driverList = [];
    for (let n = 0; n < nNets; n++) {
      if (this.netNode[n] === NOT_ANALOG) continue;
      for (const d of this.netDrivers[n]) this.driverList.push(d);
    }
    const driverNodes = this.driverList.map(([ci, oi]) => this.netNode[this.comps[ci].outNets[oi]]);
    this.driverValues = new Array(driverNodes.length).fill(LZ);
    this.solver =
      nNodes + nBranches > 0 || items.length > 0 ? new AnalogSolver(nNodes, nBranches, items, driverNodes) : null;
    this.analogDirty = true;
    this.driverI = new Array(driverNodes.length).fill(0);
    this.currentGraph = this.solver ? buildCurrentGraph(doc, nl, this.getDef) : null;
    this.edgeIndex = Object.fromEntries(doc.edges.map((e, i) => [e.id, i]));
    this.currentsWanted = true;

    // settle once so the first frame shows a consistent state
    this.step(0);
  }

  get hasAnalog() {
    return this.solver !== null;
  }

  netVoltage(n: number | undefined): number {
    if (n === undefined) return NaN;
    if (this.netNode[n] !== NOT_ANALOG) return this.netVolt[n];
    const l = this.netLogic[n];
    return l === 1 ? VCC : l === 0 ? 0 : NaN;
  }

  private resolve(net: number): Logic {
    let v: Logic = LZ;
    for (const [ci, oi] of this.netDrivers[net]) {
      const dv = this.comps[ci].outVals[oi];
      if (dv === LZ) continue;
      if (v === LZ) v = dv;
      else if (v !== dv) return LX;
    }
    return v;
  }

  private settleDigital() {
    let waves = 0;
    const touched = new Set<number>();
    while (this.dirty.size > 0) {
      if (++waves > MAX_WAVES) {
        this.oscillating = true;
        this.dirty.clear();
        break;
      }
      const batch = [...this.dirty];
      this.dirty.clear();
      const changes: [number, number, Logic][] = [];
      for (const ci of batch) {
        const c = this.comps[ci];
        if (!c.def.evaluate) continue;
        c.ctx.time = this.time;
        const out = c.def.evaluate(c.ctx);
        for (let oi = 0; oi < c.outPins.length; oi++) {
          const v = out[c.outPins[oi]];
          if (v !== undefined && v !== c.outVals[oi]) changes.push([ci, oi, v]);
        }
      }
      touched.clear();
      for (const [ci, oi, v] of changes) {
        const c = this.comps[ci];
        c.outVals[oi] = v;
        const net = c.outNets[oi];
        if (this.netNode[net] !== NOT_ANALOG) this.analogDirty = true;
        else touched.add(net);
      }
      for (const net of touched) {
        const nv = this.resolve(net);
        if (nv !== this.netLogic[net]) {
          this.netLogic[net] = nv;
          for (const r of this.netReaders[net]) this.dirty.add(r);
        }
      }
    }
  }

  /** read analog solution into nets; returns true if any logic level changed */
  private applyAnalog(): boolean {
    const s = this.solver!;
    let changed = false;
    for (const n of this.analogNets) {
      const node = this.netNode[n];
      const v = s.v(node);
      this.netVolt[n] = v;
      const l: Logic = v > V_THRESHOLD ? 1 : 0;
      if (l !== this.netLogic[n]) {
        this.netLogic[n] = l;
        for (const r of this.netReaders[n]) this.dirty.add(r);
        changed = true;
      }
    }
    return changed;
  }

  /** advance by dt seconds (dt = 0 just settles) */
  step(dt: number) {
    const t = this.time + dt;
    this.time = t;
    if (dt > 0)
      for (const ti of this.tickers) {
        const c = this.comps[ti];
        if (c.def.tick!(c.state, c.props, t, dt)) this.dirty.add(ti);
      }
    const s = this.solver;
    for (let outer = 0; outer < 50; outer++) {
      this.settleDigital();
      if (!s) break;
      if (!this.analogDirty && !s.dynamicPresent && outer === 0 && dt > 0) break;
      for (let d = 0; d < this.driverList.length; d++) {
        const [ci, oi] = this.driverList[d];
        this.driverValues[d] = this.comps[ci].outVals[oi];
      }
      s.solve(t, dt > 0 ? dt : this.settings.maxDt, this.driverValues);
      this.analogDirty = false;
      if (!this.applyAnalog()) break;
    }
    if (s && dt > 0) {
      if (this.currentsWanted) {
        this.recordCurrents();
        this.currentsWanted = false;
      }
      s.commit();
    }
    if (dt > 0)
      for (const si of this.samplers) {
        const c = this.comps[si];
        c.ctx.time = t;
        c.def.sample!(c.ctx);
      }
  }

  private recordCurrents() {
    const s = this.solver!;
    s.recordTerminalCurrents();
    for (let d = 0; d < this.driverList.length; d++) {
      const node = s.driverNodes[d];
      const v = this.driverValues[d];
      // current flowing from the net into the logic output
      this.driverI[d] = v === 1 ? (s.v(node) - VCC) / DRIVER_R : v === 0 ? s.v(node) / DRIVER_R : 0;
    }
  }

  /** current into a top-level pin; undefined if it cannot be known (sub-circuit pins) */
  private pinCurrent = (key: string): number | undefined => {
    const sep = key.lastIndexOf(':');
    const nodeId = key.slice(0, sep);
    const pin = key.slice(sep + 1);
    const ci = this.byTopId.get(nodeId);
    if (ci === undefined) return undefined; // sub-circuit instance
    if (this.comps[ci].def.netRole === 'ground') return undefined; // return path of every grounded source
    const item = this.compItem.get(ci);
    if (item?.el.pinI && pin in item.el.pinI) return item.el.pinI[pin];
    const c = this.comps[ci];
    const oi = c.outPins.indexOf(pin);
    if (oi >= 0) {
      const d = this.driverList.findIndex(([dc, doi]) => dc === ci && doi === oi);
      if (d >= 0) return this.driverI[d];
    }
    return 0;
  };

  /** choose a step size for advancing `simSeconds` in roughly `minSteps` or more steps */
  chooseDt(simSeconds: number): number {
    let dt = this.solver ? this.settings.maxDt : 1e-3;
    if (this.maxFreq > 0) dt = Math.min(dt, 1 / (this.solver ? 40 : 4) / this.maxFreq);
    dt = Math.min(dt, simSeconds / 2);
    return Math.max(dt, 1e-9);
  }

  /** run for simSeconds, but stop after budgetMs of wall time. returns simulated seconds */
  run(simSeconds: number, budgetMs: number): number {
    if (simSeconds <= 0) return 0;
    const dt = this.chooseDt(simSeconds);
    const start = performance.now();
    let done = 0;
    let i = 0;
    while (done + dt * 0.5 < simSeconds) {
      this.step(dt);
      done += dt;
      if ((++i & 15) === 0 && performance.now() - start > budgetMs) break;
    }
    return done;
  }

  interact(nodeId: string, payload: any) {
    const ci = this.byTopId.get(nodeId);
    if (ci === undefined) return;
    const c = this.comps[ci];
    if (c.def.interact?.(c.state, payload, c.props)) {
      this.dirty.add(ci);
      this.analogDirty = true;
      this.step(0);
    }
  }

  snapshot(): EngineSnapshot {
    const display: Record<string, any> = {};
    for (const c of this.comps) {
      if (!c.def.display || c.fc.id !== c.fc.topId) continue;
      c.ctx.time = this.time;
      display[c.fc.id] = c.def.display(c.ctx);
    }
    const edgeCurrent = this.currentGraph
      ? solveWireCurrents(this.currentGraph, this.pinCurrent)
      : new Float64Array(Object.keys(this.edgeIndex).length);
    this.currentsWanted = true;
    return {
      time: this.time,
      edgeCurrent,
      netLogic: this.netLogic.slice(),
      netVolt: this.netVolt.slice(),
      display,
      error: this.solver?.error ?? null,
      warning: this.oscillating ? 'Oscillation detected: a feedback loop never settles.' : (this.solver?.warning ?? null),
    };
  }

  /** read the logic level of a top-level pin */
  pinLogic(nodeId: string, pinId: string): Logic {
    const n = this.nl.pinNets[nodeId]?.[pinId];
    return n === undefined ? LZ : (this.netLogic[n] as Logic);
  }

  setProps(nodeId: string, props: Props) {
    const ci = this.byTopId.get(nodeId);
    if (ci === undefined) return;
    const c = this.comps[ci];
    Object.assign(c.props, props);
    this.dirty.add(ci);
    this.analogDirty = true;
    this.step(0);
  }
}
