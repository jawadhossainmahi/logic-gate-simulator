// ---------- Logic values ----------
/** 0 = low, 1 = high, 2 = unknown (X), 3 = high impedance (Z) */
export type Logic = 0 | 1 | 2 | 3;
export const L0: Logic = 0;
export const L1: Logic = 1;
export const LX: Logic = 2;
export const LZ: Logic = 3;

export const VCC = 5;
export const V_THRESHOLD = 2.5;

// ---------- Pins ----------
export type Side = 'left' | 'right' | 'top' | 'bottom';
/**
 * digital: logic pin (dir in/out)
 * analog:  electrical terminal, forces its net into the analog solver
 * probe:   passive/observing pin, never changes how a net is simulated
 */
export type PinKind = 'digital' | 'analog' | 'probe';

export interface PinDef {
  id: string;
  label?: string;
  /** position inside the un-rotated component box, in px */
  x: number;
  y: number;
  side: Side;
  kind: PinKind;
  dir?: 'in' | 'out';
  /** draw a clock triangle next to this pin */
  clock?: boolean;
}

// ---------- Properties ----------
export type Props = Record<string, any>;

export type PropField =
  | { key: string; label: string; type: 'number'; min?: number; max?: number; step?: number; unit?: string }
  | { key: string; label: string; type: 'slider'; min: number; max: number; step: number; unit?: string }
  | { key: string; label: string; type: 'select'; options: { value: string | number; label: string }[] }
  | { key: string; label: string; type: 'boolean' }
  | { key: string; label: string; type: 'text' }
  | { key: string; label: string; type: 'textarea' }
  | { key: string; label: string; type: 'color' };

export type Category =
  | 'Inputs'
  | 'Outputs'
  | 'Gates'
  | 'Flip-Flops'
  | 'Combinational'
  | 'Sequential'
  | 'Sources'
  | 'Passives'
  | 'Semiconductors'
  | 'Switches'
  | 'Instruments'
  | 'Wiring'
  | 'Custom';

// ---------- Digital simulation ----------
export interface DigitalCtx {
  /** current logic value seen on an input pin */
  get(pinId: string): Logic;
  /** voltage on a pin (NaN when unknown) */
  volt(pinId: string): number;
  state: any;
  props: Props;
  time: number;
}

// ---------- Analog simulation ----------
export interface Stamper {
  /** current Newton guess of a node voltage (node -1 = ground) */
  v(node: number): number;
  /** current through a voltage-source branch from the last solve */
  branch(idx: number): number;
  conductance(a: number, b: number, g: number): void;
  /** current source pushing i amps out of `from` and into `to` (through the external circuit it flows to->from) */
  current(from: number, to: number, i: number): void;
  voltageSource(pos: number, neg: number, branchIdx: number, volts: number): void;
  /**
   * Linearised nonlinear device.
   * terminals: node of each terminal. controls: [pos,neg] node pairs of control voltages.
   * i0[t]: current INTO the device at terminal t evaluated at control voltages v0.
   * g[t][k]: d i[t] / d v[k]
   */
  nonlinear(terminals: number[], controls: [number, number][], i0: number[], g: number[][], v0: number[]): void;
  /** device signals that it limited its voltage this iteration (not converged yet) */
  markLimited(): void;
  readonly time: number;
  readonly dt: number;
}

export interface AnalogEl {
  /** analog node index for every analog/probe pin, keyed by pin id (-1 = ground) */
  n: Record<string, number>;
  /** indices of this element's voltage-source branches */
  vs: number[];
  props: Props;
  state: any;
  /** current flowing from the net INTO the element at each pin (filled on demand) */
  pinI?: Record<string, number>;
}

export interface AnalogModel {
  /** number of voltage-source branch variables the element needs */
  branches?(props: Props): number;
  nonlinear?: boolean;
  /** true if the element has time-dependent behaviour (needs stepping) */
  dynamic?: boolean;
  stamp(s: Stamper, el: AnalogEl): void;
  /** called once a time step is accepted, with the final solution */
  commit?(s: Stamper, el: AnalogEl): void;
}

// ---------- Component definition ----------
export interface DisplayCtx {
  state: any;
  props: Props;
  get(pinId: string): Logic;
  volt(pinId: string): number;
  time: number;
}

export interface ComponentDef {
  type: string;
  label: string;
  category: Category;
  description?: string;
  /** search keywords */
  keywords?: string;
  defaultProps: Props;
  propSchema?: PropField[];
  size(props: Props): { w: number; h: number };
  pins(props: Props): PinDef[];

  /** which renderer the UI uses (falls back to a generic chip) */
  symbol?: string;
  /** text shown on chip-style symbols */
  title?: string;
  /** extra hints for the renderer */
  meta?: Record<string, any>;
  /** subcircuit definition (custom blocks only) */
  subcircuit?: SubcircuitDef;

  /** special handling inside the netlist builder */
  netRole?: 'ground' | 'tunnel' | 'port';

  // digital behaviour
  initState?(props: Props): any;
  evaluate?(ctx: DigitalCtx): Record<string, Logic>;
  /** time-driven components (clocks). return true if outputs must be re-evaluated */
  tick?(state: any, props: Props, time: number, dt: number): boolean;
  /** highest frequency this component produces (used to choose a time step) */
  maxFreq?(props: Props): number;

  // analog behaviour
  analog?: AnalogModel;

  /** UI-visible state, sent every frame */
  display?(ctx: DisplayCtx): any;
  /** user interaction (press, release, ...). return true to re-evaluate */
  interact?(state: any, payload: any, props: Props): boolean;
  /** sample instruments every accepted step */
  sample?(ctx: DisplayCtx): void;
}

// ---------- Circuit document (what the editor stores) ----------
export interface NodeData {
  props: Props;
  rot: number; // 0 | 90 | 180 | 270
  [key: string]: unknown;
}

export interface DocNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: NodeData;
}

export interface DocEdge {
  id: string;
  source: string;
  sourceHandle?: string | null;
  target: string;
  targetHandle?: string | null;
}

export interface CircuitDoc {
  nodes: DocNode[];
  edges: DocEdge[];
}

export interface SubcircuitPort {
  nodeId: string;
  label: string;
  side: 'left' | 'right';
}

export interface SubcircuitDef {
  id: string;
  name: string;
  doc: CircuitDoc;
  ports: SubcircuitPort[];
}
