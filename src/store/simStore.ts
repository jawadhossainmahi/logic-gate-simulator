import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { FromWorker, ToWorker } from '../engine/worker';
import { toDoc, useCircuit, type PartNode, type WireEdge } from './circuitStore';
import EngineWorker from '../engine/worker?worker';

interface SimState {
  running: boolean;
  /** simulated seconds per real second */
  speed: number;
  maxDt: number;
  time: number;
  rate: number;
  error: string | null;
  warning: string | null;
  netLogic: Uint8Array;
  netVolt: Float64Array;
  edgeNet: Record<string, number>;
  pinNets: Record<string, Record<string, number>>;
  edgeIndex: Record<string, number>;
  edgeCurrent: Float64Array;
  /** animate current flow on wires */
  showCurrent: boolean;
  display: Record<string, any>;
  setShowCurrent(v: boolean): void;
  setRunning(r: boolean): void;
  setSpeed(s: number): void;
  setMaxDt(dt: number): void;
}

export const useSim = create<SimState>()(
  persist(
    (set) => ({
      running: true,
      speed: 1,
      maxDt: 1e-4,
      time: 0,
      rate: 1,
      error: null,
      warning: null,
      netLogic: new Uint8Array(0),
      netVolt: new Float64Array(0),
      edgeNet: {},
      pinNets: {},
      edgeIndex: {},
      edgeCurrent: new Float64Array(0),
      showCurrent: true,
      display: {},
      setShowCurrent(showCurrent) {
        set({ showCurrent });
      },
      setRunning(running) {
        set({ running });
        sendControl();
      },
      setSpeed(speed) {
        set({ speed });
        sendControl();
      },
      setMaxDt(maxDt) {
        set({ maxDt: Math.max(1e-8, maxDt) });
        sendControl();
      },
    }),
    { name: 'lgs-sim-v1', partialize: (s) => ({ speed: s.speed, maxDt: s.maxDt, showCurrent: s.showCurrent }) },
  ),
);

// ---------------- worker bridge ----------------
let worker: Worker | null = null;
const displayCache = new Map<string, string>();

function send(msg: ToWorker) {
  worker?.postMessage(msg);
}

function sendControl() {
  const s = useSim.getState();
  send({ type: 'control', running: s.running, speed: s.speed, maxDt: s.maxDt });
}

export const sim = {
  interact(id: string, payload: any) {
    send({ type: 'interact', id, payload });
  },
  step(seconds?: number) {
    const s = useSim.getState();
    send({ type: 'step', seconds: seconds ?? Math.max(s.speed / 30, 1e-9) });
  },
  reset() {
    displayCache.clear();
    send({ type: 'reset' });
  },
};

function onMessage(ev: MessageEvent<FromWorker>) {
  const m = ev.data;
  if (m.type === 'netmap') {
    useSim.setState({ edgeNet: m.edgeNet, pinNets: m.pinNets, edgeIndex: m.edgeIndex });
    return;
  }
  // keep object identity for unchanged displays => fewer re-renders
  const prev = useSim.getState().display;
  const display: Record<string, any> = {};
  for (const id in m.display) {
    const json = JSON.stringify(m.display[id]);
    if (displayCache.get(id) === json && prev[id] !== undefined) display[id] = prev[id];
    else {
      displayCache.set(id, json);
      display[id] = m.display[id];
    }
  }
  useSim.setState({
    time: m.time,
    rate: m.rate,
    error: m.error,
    warning: m.warning,
    netLogic: m.netLogic,
    netVolt: m.netVolt,
    edgeCurrent: m.edgeCurrent,
    display,
  });
}

// ---------------- sync circuit -> worker ----------------
let lastNodes: PartNode[] = [];
let lastEdgeSig = '';
let lastCustoms: unknown = null;
let scheduled = false;

function structuralChange(nodes: PartNode[], edges: WireEdge[], customs: unknown) {
  let changed = customs !== lastCustoms || nodes.length !== lastNodes.length;
  if (!changed)
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].id !== lastNodes[i].id || nodes[i].data !== lastNodes[i].data) {
        changed = true;
        break;
      }
    }
  const sig = edges.map((e) => `${e.id}|${e.source}|${e.sourceHandle}|${e.target}|${e.targetHandle}`).join(';');
  if (sig !== lastEdgeSig) changed = true;
  if (changed) {
    lastNodes = nodes;
    lastEdgeSig = sig;
    lastCustoms = customs;
  }
  return changed;
}

function pushCircuit() {
  scheduled = false;
  const { nodes, edges, customDefs } = useCircuit.getState();
  send({ type: 'load', doc: toDoc(nodes, edges), customs: customDefs });
}

export function startSimulation() {
  if (worker) return;
  worker = new EngineWorker();
  worker.onmessage = onMessage;
  sendControl();
  const check = () => {
    const { nodes, edges, customDefs } = useCircuit.getState();
    if (structuralChange(nodes, edges, customDefs) && !scheduled) {
      scheduled = true;
      queueMicrotask(pushCircuit);
    }
  };
  useCircuit.subscribe(check);
  lastNodes = [];
  lastEdgeSig = '-';
  check();
}
