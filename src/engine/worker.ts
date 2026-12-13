/// <reference lib="webworker" />
import { getDef, setCustomDefs } from '../library';
import { Engine } from './engine';
import type { CircuitDoc, SubcircuitDef } from './types';

export type ToWorker =
  | { type: 'load'; doc: CircuitDoc; customs: SubcircuitDef[] }
  | { type: 'interact'; id: string; payload: any }
  | { type: 'control'; running: boolean; speed: number; maxDt: number }
  | { type: 'step'; seconds: number }
  | { type: 'reset' };

export type FromWorker =
  | {
      type: 'netmap';
      edgeNet: Record<string, number>;
      pinNets: Record<string, Record<string, number>>;
      edgeIndex: Record<string, number>;
    }
  | {
      type: 'snap';
      time: number;
      netLogic: Uint8Array;
      netVolt: Float64Array;
      display: Record<string, any>;
      edgeCurrent: Float64Array;
      error: string | null;
      warning: string | null;
      rate: number;
    };

let engine = new Engine(getDef);
let lastDoc: CircuitDoc = { nodes: [], edges: [] };
let running = true;
let speed = 1;
let rate = 1;
let lastTick = performance.now();
let lastPost = 0;

const post = (msg: FromWorker, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer);

function postNetmap() {
  post({ type: 'netmap', edgeNet: engine.nl.edgeNet, pinNets: engine.nl.pinNets, edgeIndex: engine.edgeIndex });
}

function postSnap() {
  const s = engine.snapshot();
  post({ type: 'snap', ...s, rate }, [s.netLogic.buffer, s.netVolt.buffer, s.edgeCurrent.buffer]);
  lastPost = performance.now();
}

function load(doc: CircuitDoc) {
  lastDoc = doc;
  try {
    engine.load(doc);
  } catch (err) {
    console.error('Simulation load failed', err);
  }
  postNetmap();
  postSnap();
}

self.onmessage = (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  switch (m.type) {
    case 'load':
      setCustomDefs(m.customs);
      load(m.doc);
      break;
    case 'interact':
      engine.interact(m.id, m.payload);
      postSnap();
      break;
    case 'control':
      running = m.running;
      speed = m.speed;
      engine.settings.maxDt = m.maxDt;
      lastTick = performance.now();
      break;
    case 'step':
      engine.run(m.seconds, 200);
      postSnap();
      break;
    case 'reset': {
      const settings = engine.settings;
      engine = new Engine(getDef);
      engine.settings = settings;
      load(lastDoc);
      break;
    }
  }
};

function loop() {
  const now = performance.now();
  const elapsed = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;
  if (running && elapsed > 0) {
    const want = elapsed * speed;
    try {
      const done = engine.run(want, 12);
      rate = rate * 0.9 + (done / want) * 0.1;
    } catch (err) {
      console.error('Simulation step failed', err);
      running = false;
    }
  }
  if (now - lastPost > 33) postSnap();
}

setInterval(loop, 16);
