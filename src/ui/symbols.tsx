import { useEffect, useRef, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import type { ComponentDef, PinDef, Props } from '../engine/types';
import { LED_COLORS } from './colors';
import { si } from './format';

export interface SymbolProps {
  id: string;
  def: ComponentDef;
  props: Props;
  display: any;
  w: number;
  h: number;
  setProps(patch: Props, key?: string): void;
  interact(payload: any): void;
  preview?: boolean;
}

const S = 'var(--sym)';
const BODY = 'var(--sym-body)';
const MUTED = 'var(--sym-muted)';
const SW = 2;

function Svg({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} overflow="visible" className="block select-none">
      {children}
    </svg>
  );
}

const Txt = (p: { x: number; y: number; children: ReactNode; size?: number; anchor?: 'start' | 'middle' | 'end'; fill?: string; bold?: boolean }) => (
  <text
    x={p.x}
    y={p.y}
    fontSize={p.size ?? 9}
    textAnchor={p.anchor ?? 'middle'}
    dominantBaseline="central"
    fill={p.fill ?? S}
    fontWeight={p.bold ? 700 : 500}
    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
    style={{ pointerEvents: 'none' }}
  >
    {p.children}
  </text>
);

/** stub wires from the box edge to each pin */
function Stubs({ pins, w, h, inset = 10 }: { pins: PinDef[]; w: number; h: number; inset?: number }) {
  return (
    <>
      {pins.map((p) => {
        const [x2, y2] =
          p.side === 'left' ? [inset, p.y] : p.side === 'right' ? [w - inset, p.y] : p.side === 'top' ? [p.x, inset] : [p.x, h - inset];
        return <line key={p.id} x1={p.x} y1={p.y} x2={x2} y2={y2} stroke={S} strokeWidth={SW} />;
      })}
    </>
  );
}

// =============== Gates ===============
function Gate({ def, w, h, props }: SymbolProps) {
  const { shape, bubble, tri } = def.meta ?? {};
  const pins = def.pins(props).filter((p) => p.side === 'left');
  const m = h / 2;
  const t = shape === 'buf' ? Math.max(4, m - 16) : 4;
  const b = h - t;
  let body = '';
  let tip = 64;
  let x0 = 14;
  let backX = (_y: number) => 14;
  if (shape === 'and') body = `M14 ${t} H38 A26 ${(b - t) / 2} 0 0 1 38 ${b} H14 Z`;
  else if (shape === 'or' || shape === 'xor') {
    x0 = shape === 'xor' ? 20 : 14;
    body = `M${x0} ${t} Q${x0 + 24} ${t} 64 ${m} Q${x0 + 24} ${b} ${x0} ${b} Q${x0 + 12} ${m} ${x0} ${t} Z`;
    backX = (y) => {
      const s = (y - t) / (b - t);
      return x0 + 24 * s * (1 - s);
    };
  } else {
    body = `M14 ${t} L62 ${m} L14 ${b} Z`;
    tip = 62;
  }
  const outStart = bubble ? tip + 8 : tip;
  return (
    <Svg w={w} h={h}>
      {pins.map((p) => (
        <line key={p.id} x1={0} y1={p.y} x2={backX(p.y) + 1} y2={p.y} stroke={S} strokeWidth={SW} />
      ))}
      {shape === 'xor' && <path d={`M${x0 - 7} ${t} Q${x0 + 5} ${m} ${x0 - 7} ${b}`} fill="none" stroke={S} strokeWidth={SW} />}
      <path d={body} fill={BODY} stroke={S} strokeWidth={SW} strokeLinejoin="round" />
      {bubble && <circle cx={tip + 4} cy={m} r={4} fill={BODY} stroke={S} strokeWidth={SW} />}
      <line x1={outStart} y1={m} x2={w} y2={m} stroke={S} strokeWidth={SW} />
      {tri && <line x1={40} y1={h} x2={40} y2={b + ((m - b) * 26) / 48} stroke={S} strokeWidth={SW} />}
    </Svg>
  );
}

// =============== Chip (generic block) ===============
function Chip({ def, w, h, props, display }: SymbolProps) {
  const pins = def.pins(props);
  const title: string = def.meta?.titleFn?.(props) ?? def.title ?? def.label;
  const value = display?.value;
  return (
    <Svg w={w} h={h}>
      <Stubs pins={pins} w={w} h={h} />
      <rect x={10} y={10} width={w - 20} height={h - 20} rx={4} fill={BODY} stroke={S} strokeWidth={SW} />
      {pins.map((p) => {
        const label = p.label ?? '';
        let el: ReactNode = null;
        if (p.side === 'left') el = <Txt x={p.clock ? 20 : 14} y={p.y} anchor="start" size={8}>{p.clock ? '' : label}</Txt>;
        else if (p.side === 'right') el = <Txt x={w - 14} y={p.y} anchor="end" size={8}>{label}</Txt>;
        else if (p.side === 'top') el = <Txt x={p.x} y={17} size={7}>{label}</Txt>;
        else el = <Txt x={p.x} y={h - (p.clock ? 22 : 18)} size={7}>{p.clock ? '' : label}</Txt>;
        const clk =
          p.clock &&
          (p.side === 'left' ? (
            <polyline points={`10,${p.y - 5} 17,${p.y} 10,${p.y + 5}`} fill="none" stroke={S} strokeWidth={1.5} />
          ) : p.side === 'bottom' ? (
            <polyline points={`${p.x - 5},${h - 10} ${p.x},${h - 17} ${p.x + 5},${h - 10}`} fill="none" stroke={S} strokeWidth={1.5} />
          ) : null);
        return (
          <g key={p.id}>
            {el}
            {clk}
          </g>
        );
      })}
      <Txt x={w / 2} y={h / 2 - (typeof value === 'number' ? 6 : 0)} size={title.length > 9 ? 9 : 11} bold>
        {title}
      </Txt>
      {typeof value === 'number' && (
        <Txt x={w / 2} y={h / 2 + 8} size={9} fill="#22c55e">
          = {value}
        </Txt>
      )}
    </Svg>
  );
}

// =============== Inputs ===============
function Toggle({ props, setProps, preview, w, h }: SymbolProps) {
  const on = !!props.on;
  return (
    <Svg w={w} h={h}>
      <line x1={46} y1={20} x2={60} y2={20} stroke={S} strokeWidth={SW} />
      <g className="nodrag cursor-pointer" onClick={() => !preview && setProps({ on: !on })}>
        <rect x={4} y={6} width={42} height={28} rx={14} fill={on ? '#16a34a' : BODY} stroke={S} strokeWidth={SW} />
        <circle cx={on ? 32 : 18} cy={20} r={10} fill={on ? '#f0fdf4' : '#94a3b8'} style={{ transition: 'cx .12s' }} />
        <Txt x={on ? 32 : 18} y={20} size={10} bold fill="#0f172a">
          {on ? '1' : '0'}
        </Txt>
      </g>
    </Svg>
  );
}

function Button({ display, interact, preview, w, h }: SymbolProps) {
  const pressed = !!display?.pressed;
  const set = (v: boolean) => !preview && interact({ pressed: v });
  return (
    <Svg w={w} h={h}>
      <line x1={44} y1={20} x2={60} y2={20} stroke={S} strokeWidth={SW} />
      <rect x={4} y={4} width={40} height={32} rx={6} fill={BODY} stroke={S} strokeWidth={SW} />
      <circle
        className="nodrag cursor-pointer"
        cx={24}
        cy={20}
        r={11}
        fill={pressed ? '#16a34a' : '#ef4444'}
        stroke={S}
        strokeWidth={1.5}
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.target as Element).setPointerCapture?.(e.pointerId);
          set(true);
        }}
        onPointerUp={() => set(false)}
        onPointerCancel={() => set(false)}
      />
    </Svg>
  );
}

function Clock({ display, w, h, props }: SymbolProps) {
  const on = display?.level === 1;
  return (
    <Svg w={w} h={h}>
      <line x1={46} y1={20} x2={60} y2={20} stroke={S} strokeWidth={SW} />
      <rect x={4} y={4} width={42} height={32} rx={4} fill={on ? '#14532d' : BODY} stroke={S} strokeWidth={SW} />
      <polyline points="10,26 10,14 20,14 20,26 30,26 30,14 40,14" fill="none" stroke={on ? '#4ade80' : S} strokeWidth={1.8} />
      <Txt x={25} y={32} size={6}>
        {si(Number(props.freq), 'Hz', 2)}
      </Txt>
    </Svg>
  );
}

function Constant({ props, w, h }: SymbolProps) {
  const v = Number(props.value) ? 1 : 0;
  return (
    <Svg w={w} h={h}>
      <line x1={30} y1={20} x2={40} y2={20} stroke={S} strokeWidth={SW} />
      <rect x={4} y={8} width={26} height={24} rx={3} fill={v ? '#14532d' : BODY} stroke={S} strokeWidth={SW} />
      <Txt x={17} y={20} size={13} bold fill={v ? '#4ade80' : S}>
        {v}
      </Txt>
    </Svg>
  );
}

function Dip({ props, setProps, preview, w, h, def }: SymbolProps) {
  const pins = def.pins(props);
  const value = Number(props.value) || 0;
  return (
    <Svg w={w} h={h}>
      <rect x={4} y={6} width={40} height={h - 12} rx={3} fill="#1d4ed8" stroke={S} strokeWidth={SW} />
      {pins.map((p, i) => {
        const on = ((value >> i) & 1) === 1;
        return (
          <g key={p.id}>
            <line x1={44} y1={p.y} x2={60} y2={p.y} stroke={S} strokeWidth={SW} />
            <g className="nodrag cursor-pointer" onClick={() => !preview && setProps({ value: value ^ (1 << i) })}>
              <rect x={10} y={p.y - 6} width={28} height={12} rx={2} fill="#e2e8f0" />
              <rect x={on ? 24 : 10} y={p.y - 6} width={14} height={12} rx={2} fill={on ? '#16a34a' : '#475569'} />
            </g>
            <Txt x={52} y={p.y - 6} size={6} fill={MUTED}>
              {i}
            </Txt>
          </g>
        );
      })}
    </Svg>
  );
}

function Keypad({ props, setProps, preview, w, h }: SymbolProps) {
  const value = Number(props.value) || 0;
  const keys = [7, 8, 9, 15, 4, 5, 6, 14, 1, 2, 3, 13, 0, 10, 11, 12];
  return (
    <Svg w={w} h={h}>
      <rect x={2} y={2} width={100} height={116} rx={6} fill={BODY} stroke={S} strokeWidth={SW} />
      {[0, 1, 2, 3].map((i) => (
        <line key={i} x1={100} y1={30 + i * 20} x2={120} y2={30 + i * 20} stroke={S} strokeWidth={SW} />
      ))}
      {keys.map((k, i) => {
        const x = 8 + (i % 4) * 23;
        const y = 8 + Math.floor(i / 4) * 27;
        return (
          <g key={k} className="nodrag cursor-pointer" onClick={() => !preview && setProps({ value: k })}>
            <rect x={x} y={y} width={20} height={23} rx={3} fill={k === value ? '#16a34a' : '#334155'} />
            <Txt x={x + 10} y={y + 11.5} size={10} bold fill="#f8fafc">
              {k.toString(16).toUpperCase()}
            </Txt>
          </g>
        );
      })}
    </Svg>
  );
}

// =============== Outputs ===============
function Probe({ display, props, w, h }: SymbolProps) {
  const v = display?.level;
  const color = LED_COLORS[props.color] ?? LED_COLORS.red;
  const on = v === 1;
  return (
    <Svg w={w} h={h}>
      <line x1={0} y1={20} x2={10} y2={20} stroke={S} strokeWidth={SW} />
      {on && <circle cx={24} cy={20} r={17} fill={color} opacity={0.25} />}
      <circle cx={24} cy={20} r={12} fill={on ? color : '#1e293b'} stroke={v === 2 ? '#ef4444' : v === 3 ? '#3b82f6' : S} strokeWidth={SW} />
      {(v === 2 || v === 3) && (
        <Txt x={24} y={20} size={10} bold fill={v === 2 ? '#ef4444' : '#3b82f6'}>
          {v === 2 ? 'X' : 'Z'}
        </Txt>
      )}
    </Svg>
  );
}

function RgbLed({ display, w, h }: SymbolProps) {
  const r = display?.r ? 255 : 0,
    g = display?.g ? 255 : 0,
    b = display?.b ? 255 : 0;
  const on = r || g || b;
  const color = `rgb(${r},${g},${b})`;
  return (
    <Svg w={w} h={h}>
      {[20, 40, 60].map((y, i) => (
        <g key={y}>
          <line x1={0} y1={y} x2={14} y2={y} stroke={S} strokeWidth={SW} />
          <Txt x={9} y={y - 6} size={6} fill={['#f87171', '#4ade80', '#60a5fa'][i]}>
            {'RGB'[i]}
          </Txt>
        </g>
      ))}
      {on ? <circle cx={36} cy={40} r={22} fill={color} opacity={0.3} /> : null}
      <circle cx={36} cy={40} r={16} fill={on ? color : '#1e293b'} stroke={S} strokeWidth={SW} />
    </Svg>
  );
}

function SevenSeg({ display, props, w, h, def }: SymbolProps) {
  const seg: boolean[] = display?.seg ?? [];
  const pins = def.pins(props);
  const color = LED_COLORS[props.color] ?? LED_COLORS.red;
  const x0 = 38,
    y0 = 34,
    W = 44,
    H = 110,
    T = 7;
  const lines: [number, number, number, number][] = [
    [x0 + 6, y0, x0 + W - 6, y0], // a
    [x0 + W, y0 + 6, x0 + W, y0 + H / 2 - 6], // b
    [x0 + W, y0 + H / 2 + 6, x0 + W, y0 + H - 6], // c
    [x0 + 6, y0 + H, x0 + W - 6, y0 + H], // d
    [x0, y0 + H / 2 + 6, x0, y0 + H - 6], // e
    [x0, y0 + 6, x0, y0 + H / 2 - 6], // f
    [x0 + 6, y0 + H / 2, x0 + W - 6, y0 + H / 2], // g
  ];
  return (
    <Svg w={w} h={h}>
      {pins.map((p) => (
        <g key={p.id}>
          <line x1={0} y1={p.y} x2={22} y2={p.y} stroke={S} strokeWidth={SW} />
          <Txt x={12} y={p.y - 6} size={7} fill={MUTED}>
            {p.label}
          </Txt>
        </g>
      ))}
      <rect x={22} y={6} width={74} height={h - 12} rx={5} fill="#0b0f19" stroke={S} strokeWidth={SW} />
      <g transform={`skewX(-6) translate(14 0)`}>
        {lines.map((l, i) => (
          <line
            key={i}
            x1={l[0]}
            y1={l[1]}
            x2={l[2]}
            y2={l[3]}
            stroke={seg[i] ? color : '#262b36'}
            strokeWidth={T}
            strokeLinecap="round"
            style={seg[i] ? { filter: `drop-shadow(0 0 3px ${color})` } : undefined}
          />
        ))}
      </g>
      <circle cx={x0 + W + 12} cy={y0 + H + 2} r={4} fill={seg[7] ? color : '#262b36'} />
    </Svg>
  );
}

function Decimal({ display, def, props, w, h }: SymbolProps) {
  const pins = def.pins(props);
  const v = display?.value;
  return (
    <Svg w={w} h={h}>
      {pins.map((p) => (
        <g key={p.id}>
          <line x1={0} y1={p.y} x2={10} y2={p.y} stroke={S} strokeWidth={SW} />
          <Txt x={14} y={p.y} size={7} anchor="start" fill={MUTED}>
            {p.label}
          </Txt>
        </g>
      ))}
      <rect x={10} y={4} width={w - 14} height={h - 8} rx={4} fill={BODY} stroke={S} strokeWidth={SW} />
      <rect x={34} y={h / 2 - 16} width={w - 42} height={32} rx={3} fill="#0b0f19" />
      <Txt x={34 + (w - 42) / 2} y={h / 2} size={18} bold fill="#4ade80">
        {v === null || v === undefined ? '?' : v}
      </Txt>
    </Svg>
  );
}

function LedMatrix({ display, props, w, h }: SymbolProps) {
  const rows: boolean[] = display?.rows ?? [];
  const cols: boolean[] = display?.cols ?? [];
  const color = LED_COLORS[props.color] ?? LED_COLORS.red;
  return (
    <Svg w={w} h={h}>
      <rect x={8} y={8} width={184} height={184} rx={6} fill="#0b0f19" stroke={S} strokeWidth={SW} />
      {Array.from({ length: 64 }, (_, k) => {
        const r = Math.floor(k / 8),
          c = k % 8;
        const on = rows[r] && cols[c];
        return <circle key={k} cx={20 + c * 20} cy={20 + r * 20} r={7} fill={on ? color : '#262b36'} style={on ? { filter: `drop-shadow(0 0 3px ${color})` } : undefined} />;
      })}
    </Svg>
  );
}

let audioCtx: AudioContext | null = null;
function useTone(on: boolean, freq: number) {
  useEffect(() => {
    if (!on) return;
    try {
      audioCtx ??= new AudioContext();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      gain.gain.value = 0.04;
      osc.type = 'square';
      osc.frequency.value = freq;
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      return () => {
        osc.stop();
        osc.disconnect();
      };
    } catch {
      return;
    }
  }, [on, freq]);
}

function Buzzer({ display, props, w, h, preview }: SymbolProps) {
  const on = !preview && !!display?.on;
  useTone(on, Number(props.freq) || 440);
  return (
    <Svg w={w} h={h}>
      <line x1={0} y1={20} x2={12} y2={20} stroke={S} strokeWidth={SW} />
      <path d="M12 13 H20 L32 4 V36 L20 27 H12 Z" fill={on ? '#f59e0b' : BODY} stroke={S} strokeWidth={SW} strokeLinejoin="round" />
      {on && (
        <g stroke="#f59e0b" strokeWidth={1.8} fill="none">
          <path d="M38 12 Q44 20 38 28" />
          <path d="M44 7 Q54 20 44 33" />
        </g>
      )}
    </Svg>
  );
}

// =============== Analog ===============
const zigzag = (x1: number, x2: number, y: number, amp = 7, n = 6) => {
  const step = (x2 - x1) / n;
  let d = `M${x1} ${y}`;
  for (let i = 0; i < n; i++) d += ` L${x1 + step * (i + 0.5)} ${y + (i % 2 ? amp : -amp)}`;
  return d + ` L${x2} ${y}`;
};

function Resistor({ props, w, h }: SymbolProps) {
  return (
    <Svg w={w} h={h}>
      <path d={`M0 20 H16 ${zigzag(16, 64, 20).slice(7)} H80`} fill="none" stroke={S} strokeWidth={SW} strokeLinejoin="round" />
      <Txt x={40} y={5} size={8}>
        {si(Number(props.resistance), 'Ω')}
      </Txt>
    </Svg>
  );
}

function svgLocal(svg: SVGSVGElement, e: { clientX: number; clientY: number }) {
  const pt = svg.createSVGPoint();
  pt.x = e.clientX;
  pt.y = e.clientY;
  const m = svg.getScreenCTM();
  return m ? pt.matrixTransform(m.inverse()) : pt;
}

function Pot({ props, setProps, preview, w, h }: SymbolProps) {
  const ref = useRef<SVGSVGElement>(null);
  const pos = Math.max(0, Math.min(100, Number(props.position) || 0));
  const wx = 16 + (48 * pos) / 100;
  const drag = (e: RPointerEvent) => {
    if (preview || !ref.current) return;
    const p = svgLocal(ref.current, e);
    const v = Math.round(Math.max(0, Math.min(100, ((p.x - 16) / 48) * 100)));
    setProps({ position: v }, 'pot-drag');
  };
  return (
    <svg ref={ref} width={w} height={h} viewBox={`0 0 ${w} ${h}`} overflow="visible" className="block select-none">
      <path d={`M0 20 H16 ${zigzag(16, 64, 20).slice(7)} H80`} fill="none" stroke={S} strokeWidth={SW} strokeLinejoin="round" />
      <polyline points={`40,60 40,48 ${wx},48 ${wx},31`} fill="none" stroke="#f59e0b" strokeWidth={SW} />
      <polygon points={`${wx - 4},33 ${wx + 4},33 ${wx},27`} fill="#f59e0b" />
      <rect
        className="nodrag cursor-ew-resize"
        x={10}
        y={8}
        width={60}
        height={44}
        fill="transparent"
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.target as Element).setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={(e) => e.buttons & 1 && drag(e)}
      />
      <Txt x={40} y={4} size={8}>
        {si(Number(props.resistance), 'Ω')} · {pos}%
      </Txt>
    </svg>
  );
}

function Capacitor({ props, w, h }: SymbolProps) {
  return (
    <Svg w={w} h={h}>
      <line x1={0} y1={20} x2={36} y2={20} stroke={S} strokeWidth={SW} />
      <line x1={44} y1={20} x2={80} y2={20} stroke={S} strokeWidth={SW} />
      <line x1={36} y1={8} x2={36} y2={32} stroke={S} strokeWidth={3} />
      <line x1={44} y1={8} x2={44} y2={32} stroke={S} strokeWidth={3} />
      <Txt x={22} y={10} size={7}>
        +
      </Txt>
      <Txt x={62} y={6} size={8}>
        {si(Number(props.capacitance), 'F')}
      </Txt>
    </Svg>
  );
}

function Inductor({ props, w, h }: SymbolProps) {
  let d = 'M0 20 H16';
  for (let i = 0; i < 4; i++) d += ` a6 6 0 0 1 12 0`;
  d += ' H80';
  return (
    <Svg w={w} h={h}>
      <path d={d} fill="none" stroke={S} strokeWidth={SW} />
      <Txt x={40} y={30} size={8}>
        {si(Number(props.inductance), 'H')}
      </Txt>
    </Svg>
  );
}

function Lamp({ display, w, h }: SymbolProps) {
  const b = Math.min(1, display?.b ?? 0);
  return (
    <Svg w={w} h={h}>
      <line x1={0} y1={30} x2={24} y2={30} stroke={S} strokeWidth={SW} />
      <line x1={56} y1={30} x2={80} y2={30} stroke={S} strokeWidth={SW} />
      {b > 0.02 && <circle cx={40} cy={30} r={16 + b * 10} fill="#fde047" opacity={0.25 * b} />}
      <circle cx={40} cy={30} r={16} fill={b > 0.02 ? `rgba(253,224,71,${0.2 + b * 0.8})` : BODY} stroke={S} strokeWidth={SW} />
      <path d="M29 19 L51 41 M51 19 L29 41" stroke={S} strokeWidth={1.5} />
    </Svg>
  );
}

function Battery({ props, w, h }: SymbolProps) {
  return (
    <Svg w={w} h={h}>
      <line x1={30} y1={0} x2={30} y2={34} stroke={S} strokeWidth={SW} />
      <line x1={30} y1={46} x2={30} y2={80} stroke={S} strokeWidth={SW} />
      <line x1={14} y1={34} x2={46} y2={34} stroke={S} strokeWidth={SW} />
      <line x1={22} y1={46} x2={38} y2={46} stroke={S} strokeWidth={4} />
      <Txt x={10} y={24} size={10} bold fill="#ef4444">
        +
      </Txt>
      <Txt x={10} y={56} size={10} bold>
        −
      </Txt>
      <Txt x={52} y={40} size={8} anchor="start">
        {si(Number(props.voltage), 'V')}
      </Txt>
    </Svg>
  );
}

function ISource({ props, w, h }: SymbolProps) {
  return (
    <Svg w={w} h={h}>
      <line x1={30} y1={0} x2={30} y2={22} stroke={S} strokeWidth={SW} />
      <line x1={30} y1={58} x2={30} y2={80} stroke={S} strokeWidth={SW} />
      <circle cx={30} cy={40} r={18} fill={BODY} stroke={S} strokeWidth={SW} />
      <line x1={30} y1={52} x2={30} y2={30} stroke={S} strokeWidth={SW} />
      <polygon points="24,32 36,32 30,24" fill={S} />
      <Txt x={52} y={40} size={8} anchor="start">
        {si(Number(props.current), 'A')}
      </Txt>
    </Svg>
  );
}

function AcSource({ props, w, h }: SymbolProps) {
  const wave =
    props.wave === 'square'
      ? 'M20 44 V36 H30 V44 H40 V36'
      : props.wave === 'triangle'
        ? 'M19 44 L25 36 L35 44 L41 36'
        : props.wave === 'sawtooth'
          ? 'M19 44 L30 36 V44 L41 36 V44'
          : 'M19 40 Q24.5 30 30 40 T41 40';
  return (
    <Svg w={w} h={h}>
      <line x1={30} y1={0} x2={30} y2={22} stroke={S} strokeWidth={SW} />
      <line x1={30} y1={58} x2={30} y2={80} stroke={S} strokeWidth={SW} />
      <circle cx={30} cy={40} r={18} fill={BODY} stroke={S} strokeWidth={SW} />
      <path d={wave} fill="none" stroke="#38bdf8" strokeWidth={1.8} />
      <Txt x={36} y={14} size={8} anchor="start" fill="#ef4444">
        +
      </Txt>
      <Txt x={52} y={36} size={7} anchor="start">
        {si(Number(props.amplitude), 'V')}
      </Txt>
      <Txt x={52} y={46} size={7} anchor="start">
        {si(Number(props.freq), 'Hz')}
      </Txt>
    </Svg>
  );
}

function Ground({ w, h }: SymbolProps) {
  return (
    <Svg w={w} h={h}>
      <line x1={20} y1={0} x2={20} y2={18} stroke={S} strokeWidth={SW} />
      <line x1={6} y1={18} x2={34} y2={18} stroke={S} strokeWidth={SW} />
      <line x1={11} y1={24} x2={29} y2={24} stroke={S} strokeWidth={SW} />
      <line x1={16} y1={30} x2={24} y2={30} stroke={S} strokeWidth={SW} />
    </Svg>
  );
}

function Vcc({ props, w, h }: SymbolProps) {
  return (
    <Svg w={w} h={h}>
      <line x1={20} y1={40} x2={20} y2={16} stroke={S} strokeWidth={SW} />
      <line x1={8} y1={16} x2={32} y2={16} stroke={S} strokeWidth={SW} />
      <Txt x={20} y={7} size={9} bold fill="#ef4444">
        {si(Number(props.voltage), 'V')}
      </Txt>
    </Svg>
  );
}

function DiodeBase({ w, h, fill, zener, children }: { w: number; h: number; fill?: string; zener?: boolean; children?: ReactNode }) {
  return (
    <Svg w={w} h={h}>
      <line x1={0} y1={20} x2={28} y2={20} stroke={S} strokeWidth={SW} />
      <line x1={50} y1={20} x2={80} y2={20} stroke={S} strokeWidth={SW} />
      <polygon points="28,9 28,31 50,20" fill={fill ?? BODY} stroke={S} strokeWidth={SW} strokeLinejoin="round" />
      {zener ? (
        <polyline points="44,6 50,9 50,31 56,34" fill="none" stroke={S} strokeWidth={SW} />
      ) : (
        <line x1={50} y1={9} x2={50} y2={31} stroke={S} strokeWidth={SW} />
      )}
      {children}
    </Svg>
  );
}

const Diode = ({ w, h }: SymbolProps) => <DiodeBase w={w} h={h} />;
const Zener = ({ w, h, props }: SymbolProps) => (
  <DiodeBase w={w} h={h} zener>
    <Txt x={40} y={38} size={7}>
      {si(Number(props.bv), 'V')}
    </Txt>
  </DiodeBase>
);

function Led({ display, props, w, h, interact, preview }: SymbolProps) {
  const color = LED_COLORS[props.color] ?? LED_COLORS.red;
  const b = Math.min(1, display?.b ?? 0);
  const burnt = !!display?.burnt;
  return (
    <div className="relative" style={{ width: w, height: h }}>
      {b > 0.02 && !burnt && (
        <div
          className="pointer-events-none absolute rounded-full"
          style={{ left: 18, top: -6, width: 44, height: 44, background: color, opacity: 0.15 + 0.45 * b, filter: 'blur(10px)' }}
        />
      )}
      <DiodeBase w={w} h={h} fill={burnt ? '#334155' : b > 0.02 ? color : BODY}>
        <g stroke={b > 0.02 ? color : S} strokeWidth={1.4} fill="none">
          <path d="M44 6 L52 -2 M48 -2 H52 V2" />
          <path d="M52 10 L60 2 M56 2 H60 V6" />
        </g>
        {burnt && (
          <g className="nodrag cursor-pointer" onClick={() => !preview && interact({ repair: true })}>
            <path d="M30 6 L50 34 M50 6 L30 34" stroke="#ef4444" strokeWidth={3} />
            <title>Burnt out! Too much current. Click to replace.</title>
          </g>
        )}
      </DiodeBase>
    </div>
  );
}

function Bjt({ def, w, h }: SymbolProps) {
  const pnp = def.type === 'pnp';
  return (
    <Svg w={w} h={h}>
      <circle cx={32} cy={40} r={22} fill={BODY} stroke={S} strokeWidth={1.5} />
      <line x1={0} y1={40} x2={22} y2={40} stroke={S} strokeWidth={SW} />
      <line x1={22} y1={27} x2={22} y2={53} stroke={S} strokeWidth={3} />
      <polyline points="22,33 40,22 40,0" fill="none" stroke={S} strokeWidth={SW} />
      <polyline points="22,47 40,58 40,80" fill="none" stroke={S} strokeWidth={SW} />
      {pnp ? <polygon points="24,48 32,47 28,54" fill={S} transform="rotate(0)" /> : <polygon points="40,58 31,57 35,50" fill={S} />}
      <Txt x={52} y={40} size={8} anchor="start" fill={MUTED}>
        {pnp ? 'PNP' : 'NPN'}
      </Txt>
    </Svg>
  );
}

function Mos({ def, w, h }: SymbolProps) {
  const p = def.type === 'pmos';
  return (
    <Svg w={w} h={h}>
      <line x1={0} y1={40} x2={16} y2={40} stroke={S} strokeWidth={SW} />
      <line x1={16} y1={24} x2={16} y2={56} stroke={S} strokeWidth={SW} />
      {[22, 35, 48].map((y) => (
        <line key={y} x1={23} y1={y} x2={23} y2={y + 10} stroke={S} strokeWidth={3} />
      ))}
      <polyline points="23,27 40,27 40,0" fill="none" stroke={S} strokeWidth={SW} />
      <polyline points="23,53 40,53 40,80" fill="none" stroke={S} strokeWidth={SW} />
      <polyline points="23,40 40,40 40,53" fill="none" stroke={S} strokeWidth={SW} />
      {p ? <polygon points="38,40 30,36 30,44" fill={S} /> : <polygon points="25,40 33,36 33,44" fill={S} />}
      {p && <circle cx={13} cy={40} r={3} fill={BODY} stroke={S} strokeWidth={1.5} />}
      <Txt x={50} y={40} size={7} anchor="start" fill={MUTED}>
        {p ? 'P' : 'N'}
      </Txt>
    </Svg>
  );
}

function Spst({ props, setProps, preview, w, h }: SymbolProps) {
  const closed = !!props.closed;
  return (
    <Svg w={w} h={h}>
      <line x1={0} y1={20} x2={16} y2={20} stroke={S} strokeWidth={SW} />
      <line x1={64} y1={20} x2={80} y2={20} stroke={S} strokeWidth={SW} />
      <circle cx={16} cy={20} r={3} fill={S} />
      <circle cx={64} cy={20} r={3} fill={S} />
      <line x1={16} y1={20} x2={closed ? 64 : 58} y2={closed ? 20 : 4} stroke={closed ? '#22c55e' : S} strokeWidth={SW + 0.5} strokeLinecap="round" />
      <rect className="nodrag cursor-pointer" x={10} y={0} width={60} height={34} fill="transparent" onClick={() => !preview && setProps({ closed: !closed })} />
    </Svg>
  );
}

function Spdt({ props, setProps, preview, w, h }: SymbolProps) {
  const b = props.pos === 'b';
  return (
    <Svg w={w} h={h}>
      <line x1={0} y1={30} x2={16} y2={30} stroke={S} strokeWidth={SW} />
      <line x1={64} y1={10} x2={80} y2={10} stroke={S} strokeWidth={SW} />
      <line x1={64} y1={50} x2={80} y2={50} stroke={S} strokeWidth={SW} />
      <circle cx={16} cy={30} r={3} fill={S} />
      <circle cx={64} cy={10} r={3} fill={S} />
      <circle cx={64} cy={50} r={3} fill={S} />
      <line x1={16} y1={30} x2={62} y2={b ? 49 : 11} stroke="#22c55e" strokeWidth={SW + 0.5} strokeLinecap="round" />
      <rect className="nodrag cursor-pointer" x={10} y={0} width={60} height={60} fill="transparent" onClick={() => !preview && setProps({ pos: b ? 'a' : 'b' })} />
    </Svg>
  );
}

function PushSwitch({ display, interact, preview, w, h, props }: SymbolProps) {
  const pressed = !!display?.pressed;
  const closed = pressed !== !!props.nc;
  const set = (v: boolean) => !preview && interact({ pressed: v });
  const y = closed ? 18 : 8;
  return (
    <Svg w={w} h={h}>
      <line x1={0} y1={20} x2={20} y2={20} stroke={S} strokeWidth={SW} />
      <line x1={60} y1={20} x2={80} y2={20} stroke={S} strokeWidth={SW} />
      <circle cx={20} cy={20} r={3} fill={S} />
      <circle cx={60} cy={20} r={3} fill={S} />
      <line x1={16} y1={y} x2={64} y2={y} stroke={closed ? '#22c55e' : S} strokeWidth={SW + 0.5} />
      <line x1={40} y1={y} x2={40} y2={y - 6} stroke={S} strokeWidth={SW} />
      <rect
        className="nodrag cursor-pointer"
        x={28}
        y={-6}
        width={24}
        height={8}
        rx={2}
        fill={pressed ? '#16a34a' : '#ef4444'}
        transform={`translate(0 ${closed ? 10 : 0})`}
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.target as Element).setPointerCapture?.(e.pointerId);
          set(true);
        }}
        onPointerUp={() => set(false)}
        onPointerCancel={() => set(false)}
      />
    </Svg>
  );
}

function Relay({ display, w, h }: SymbolProps) {
  const on = !!display?.on;
  return (
    <Svg w={w} h={h}>
      <rect x={4} y={4} width={w - 8} height={h - 8} rx={4} fill={BODY} stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />
      <line x1={0} y1={20} x2={20} y2={20} stroke={S} strokeWidth={SW} />
      <line x1={0} y1={60} x2={20} y2={60} stroke={S} strokeWidth={SW} />
      <rect x={14} y={26} width={14} height={28} fill={on ? '#b45309' : BODY} stroke={S} strokeWidth={SW} />
      <line x1={20} y1={20} x2={20} y2={26} stroke={S} strokeWidth={SW} />
      <line x1={20} y1={54} x2={20} y2={60} stroke={S} strokeWidth={SW} />
      <line x1={30} y1={40} x2={80} y2={40 + (on ? -6 : 6)} stroke={MUTED} strokeWidth={1} strokeDasharray="3 2" />
      <line x1={88} y1={20} x2={100} y2={20} stroke={S} strokeWidth={SW} />
      <line x1={88} y1={60} x2={100} y2={60} stroke={S} strokeWidth={SW} />
      <line x1={70} y1={40} x2={100} y2={40} stroke={S} strokeWidth={SW} />
      <circle cx={88} cy={20} r={2.5} fill={S} />
      <circle cx={88} cy={60} r={2.5} fill={S} />
      <circle cx={70} cy={40} r={2.5} fill={S} />
      <line x1={70} y1={40} x2={87} y2={on ? 22 : 58} stroke="#22c55e" strokeWidth={SW + 0.5} strokeLinecap="round" />
      <Txt x={88} y={11} size={6} fill={MUTED}>
        NO
      </Txt>
      <Txt x={88} y={69} size={6} fill={MUTED}>
        NC
      </Txt>
    </Svg>
  );
}

// =============== Instruments ===============
function Meter({ def, display, w, h }: SymbolProps) {
  const unit: string = def.meta?.unit ?? '';
  const color = unit === 'V' ? '#facc15' : unit === 'A' ? '#38bdf8' : '#c084fc';
  return (
    <Svg w={w} h={h}>
      <line x1={0} y1={30} x2={8} y2={30} stroke={S} strokeWidth={SW} />
      <line x1={92} y1={30} x2={100} y2={30} stroke={S} strokeWidth={SW} />
      <rect x={8} y={4} width={84} height={52} rx={8} fill={BODY} stroke={color} strokeWidth={SW} />
      <rect x={14} y={10} width={72} height={26} rx={3} fill="#0b0f19" />
      <Txt x={50} y={23} size={12} bold fill={color}>
        {si(display?.value, unit)}
      </Txt>
      <Txt x={16} y={46} size={8} anchor="start" fill="#ef4444">
        +
      </Txt>
      <Txt x={50} y={46} size={8} fill={MUTED}>
        {def.label}
      </Txt>
      <Txt x={84} y={46} size={8} anchor="end">
        −
      </Txt>
    </Svg>
  );
}

function Scope({ display, props, w, h }: SymbolProps) {
  const x0 = 34,
    y0 = 10,
    sw = 236,
    sh = 140;
  const n: number = display?.n ?? 240;
  const vdiv = Math.max(1e-6, Number(props.voltsDiv) || 1);
  const off = Number(props.offset) || 0;
  const toPts = (arr: number[] | undefined) => {
    if (!arr || !arr.length) return '';
    const pts: string[] = [];
    arr.forEach((v, i) => {
      if (Number.isNaN(v)) return;
      const x = x0 + (i / n) * sw;
      const y = y0 + sh / 2 - ((v + off) / vdiv) * (sh / 8);
      pts.push(`${x.toFixed(1)},${Math.max(y0, Math.min(y0 + sh, y)).toFixed(1)}`);
    });
    return pts.join(' ');
  };
  return (
    <Svg w={w} h={h}>
      <rect x={4} y={2} width={w - 6} height={h - 4} rx={8} fill={BODY} stroke={S} strokeWidth={SW} />
      <line x1={0} y1={60} x2={x0} y2={60} stroke="#4ade80" strokeWidth={SW} />
      <line x1={0} y1={120} x2={x0} y2={120} stroke="#facc15" strokeWidth={SW} />
      <Txt x={14} y={52} size={7} fill="#4ade80">
        CH1
      </Txt>
      <Txt x={14} y={112} size={7} fill="#facc15">
        CH2
      </Txt>
      <rect x={x0} y={y0} width={sw} height={sh} fill="#04120a" stroke="#14532d" />
      {Array.from({ length: 9 }, (_, i) => (
        <line key={'v' + i} x1={x0 + (i * sw) / 10 + sw / 10} y1={y0} x2={x0 + (i * sw) / 10 + sw / 10} y2={y0 + sh} stroke="#14532d" strokeWidth={0.6} />
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <line key={'h' + i} x1={x0} y1={y0 + ((i + 1) * sh) / 8} x2={x0 + sw} y2={y0 + ((i + 1) * sh) / 8} stroke={i === 3 ? '#166534' : '#14532d'} strokeWidth={i === 3 ? 1 : 0.6} />
      ))}
      <polyline points={toPts(display?.ch2)} fill="none" stroke="#facc15" strokeWidth={1.5} />
      <polyline points={toPts(display?.ch1)} fill="none" stroke="#4ade80" strokeWidth={1.5} />
      <Txt x={x0 + 2} y={y0 + sh + 10} size={7} anchor="start" fill="#4ade80">
        CH1 {si(display?.v1, 'V')}
      </Txt>
      <Txt x={x0 + 90} y={y0 + sh + 10} size={7} anchor="start" fill="#facc15">
        CH2 {si(display?.v2, 'V')}
      </Txt>
      <Txt x={x0 + sw} y={y0 + sh + 10} size={7} anchor="end" fill={MUTED}>
        {si(Number(props.timeDiv), 's')}/div · {si(vdiv, 'V')}/div
      </Txt>
    </Svg>
  );
}

function Analyzer({ display, props, def, w, h }: SymbolProps) {
  const pins = def.pins(props);
  const ch: number[][] = display?.ch ?? [];
  const n: number = display?.n ?? 240;
  const x0 = 40,
    sw = w - 50;
  return (
    <Svg w={w} h={h}>
      <rect x={4} y={4} width={w - 8} height={h - 8} rx={6} fill={BODY} stroke={S} strokeWidth={SW} />
      <rect x={x0} y={10} width={sw} height={h - 20} fill="#04120a" />
      <Txt x={x0 + sw - 2} y={16} size={6} anchor="end" fill={MUTED}>
        {si(Number(props.timeDiv), 's')}/div
      </Txt>
      {pins.map((p, c) => {
        const top = p.y - 7,
          bot = p.y + 7;
        const data = ch[c] ?? [];
        let d = '';
        data.forEach((v, i) => {
          const x = x0 + (i / n) * sw;
          const y = v === 1 ? top : v === 0 ? bot : p.y;
          d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y + ' ';
          if (i < data.length - 1 && data[i + 1] !== v) d += `L${(x0 + ((i + 1) / n) * sw).toFixed(1)} ${y} `;
        });
        return (
          <g key={p.id}>
            <line x1={0} y1={p.y} x2={x0} y2={p.y} stroke={S} strokeWidth={SW} />
            <Txt x={22} y={p.y - 6} size={7} fill={MUTED}>
              {p.label}
            </Txt>
            <path d={d} fill="none" stroke="#4ade80" strokeWidth={1.4} />
          </g>
        );
      })}
    </Svg>
  );
}

// =============== Wiring ===============
const Junction = ({ w, h }: SymbolProps) => (
  <Svg w={w} h={h}>
    <circle cx={10} cy={10} r={4.5} fill={S} />
  </Svg>
);

function Tunnel({ props, w, h }: SymbolProps) {
  return (
    <Svg w={w} h={h}>
      <polygon points="0,20 14,6 76,6 76,34 14,34" fill={BODY} stroke="#a78bfa" strokeWidth={SW} strokeLinejoin="round" />
      <Txt x={45} y={20} size={11} bold fill="#c4b5fd">
        {String(props.label ?? '')}
      </Txt>
    </Svg>
  );
}

function Port({ props, w, h }: SymbolProps) {
  const right = props.side === 'right';
  const pts = right ? '0,20 14,6 78,6 78,34 14,34' : '2,6 66,6 80,20 66,34 2,34';
  return (
    <Svg w={w} h={h}>
      <polygon points={pts} fill={BODY} stroke="#38bdf8" strokeWidth={SW} strokeLinejoin="round" />
      <Txt x={right ? 46 : 34} y={20} size={10} bold fill="#7dd3fc">
        {String(props.label ?? '')}
      </Txt>
    </Svg>
  );
}

function TextNote({ props, w, h }: SymbolProps) {
  return (
    <div
      className="whitespace-pre-wrap rounded px-1 text-[color:var(--sym)]"
      style={{ minWidth: w, minHeight: h, fontSize: Number(props.size) || 16, lineHeight: 1.25 }}
    >
      {String(props.text ?? '')}
    </div>
  );
}

const SYMBOLS: Record<string, (p: SymbolProps) => ReactNode> = {
  gate: Gate,
  chip: Chip,
  toggle: Toggle,
  button: Button,
  clock: Clock,
  constant: Constant,
  dip: Dip,
  keypad: Keypad,
  probe: Probe,
  rgbled: RgbLed,
  sevenseg: SevenSeg,
  decimal: Decimal,
  ledmatrix: LedMatrix,
  buzzer: Buzzer,
  resistor: Resistor,
  pot: Pot,
  capacitor: Capacitor,
  inductor: Inductor,
  lamp: Lamp,
  battery: Battery,
  isource: ISource,
  acsource: AcSource,
  ground: Ground,
  vcc: Vcc,
  diode: Diode,
  zener: Zener,
  led: Led,
  npn: Bjt,
  pnp: Bjt,
  nmos: Mos,
  pmos: Mos,
  spst: Spst,
  spdt: Spdt,
  pushswitch: PushSwitch,
  relay: Relay,
  meter: Meter,
  scope: Scope,
  analyzer: Analyzer,
  junction: Junction,
  tunnel: Tunnel,
  port: Port,
  text: TextNote,
};

export function PartSymbol(p: SymbolProps) {
  const Comp = SYMBOLS[p.def.symbol ?? 'chip'] ?? Chip;
  return <Comp {...p} />;
}
