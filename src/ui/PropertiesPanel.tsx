import { Boxes, Copy, RotateCw, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { PropField, Props } from '../engine/types';
import { getDef } from '../library';
import { useCircuit } from '../store/circuitStore';
import { useSim } from '../store/simStore';
import { netColor } from './colors';
import { logicName, si } from './format';

const inputCls =
  'w-full rounded border border-[color:var(--border)] bg-[color:var(--input)] px-2 py-1 text-sm outline-none focus:border-sky-500';

function Field({ field, value, onChange }: { field: PropField; value: any; onChange: (v: any) => void }) {
  switch (field.type) {
    case 'boolean':
      return (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="accent-sky-500" />
          {field.label}
        </label>
      );
    case 'select':
      return (
        <select className={inputCls} value={String(value)} onChange={(e) => {
          const opt = field.options.find((o) => String(o.value) === e.target.value);
          onChange(opt ? opt.value : e.target.value);
        }}>
          {field.options.map((o) => (
            <option key={String(o.value)} value={String(o.value)}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case 'slider':
      return (
        <div className="flex items-center gap-2">
          <input type="range" min={field.min} max={field.max} step={field.step} value={Number(value)} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-sky-500" />
          <span className="w-12 text-right font-mono text-xs">
            {value}
            {field.unit}
          </span>
        </div>
      );
    case 'textarea':
      return <textarea className={`${inputCls} min-h-20 font-mono text-xs`} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />;
    case 'text':
      return <input className={inputCls} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} />;
    case 'color':
      return <input type="color" value={String(value)} onChange={(e) => onChange(e.target.value)} />;
    default:
      return <NumberField field={field} value={value} onChange={onChange} />;
  }
}

/** number input that accepts SI suffixes like 4.7k, 100n, 2M */
function NumberField({ field, value, onChange }: { field: Extract<PropField, { type: 'number' }>; value: any; onChange: (v: any) => void }) {
  const [text, setText] = useState<string | null>(null);
  const commit = (s: string) => {
    const m = s.trim().match(/^(-?[\d.]+(?:e-?\d+)?)\s*([pnuµmkKMG]?)/);
    if (!m) return setText(null);
    const mult: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, '': 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9 };
    let v = parseFloat(m[1]) * mult[m[2]];
    if (field.min !== undefined) v = Math.max(field.min, v);
    if (field.max !== undefined) v = Math.min(field.max, v);
    if (Number.isFinite(v)) onChange(field.step && field.step >= 1 && Number.isInteger(field.step) && field.max !== undefined && field.max <= 1024 ? Math.round(v) : v);
    setText(null);
  };
  return (
    <div className="flex items-center gap-1">
      <input
        className={`${inputCls} font-mono`}
        value={text ?? String(value ?? '')}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const step = field.step ?? 1;
            let v = Number(value) + (e.key === 'ArrowUp' ? step : -step);
            if (field.min !== undefined) v = Math.max(field.min, v);
            if (field.max !== undefined) v = Math.min(field.max, v);
            onChange(parseFloat(v.toPrecision(10)));
          }
        }}
      />
      {field.unit && <span className="w-8 text-xs opacity-70">{field.unit}</span>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-b border-[color:var(--border)] px-3 py-3">
      <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider opacity-60">{title}</h3>
      {children}
    </div>
  );
}

function Readings({ display }: { display: any }) {
  if (!display) return null;
  const rows: [string, string][] = [];
  const add = (k: string, label: string, unit: string) => typeof display[k] === 'number' && rows.push([label, si(display[k], unit)]);
  add('v', 'Voltage', 'V');
  add('i', 'Current', 'A');
  add('p', 'Power', 'W');
  add('ic', 'Collector current', 'A');
  add('ib', 'Base current', 'A');
  add('id', 'Drain current', 'A');
  if (typeof display.value === 'number') rows.push(['Value', String(si(display.value, ''))]);
  if (display.burnt) rows.push(['Status', 'BURNT OUT (click it to replace)']);
  if (!rows.length) return null;
  return (
    <Section title="Live readings">
      <table className="w-full text-xs">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td className="py-0.5 opacity-70">{k}</td>
              <td className="py-0.5 text-right font-mono">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function PinTable({ nodeId, pins }: { nodeId: string; pins: { id: string; label?: string }[] }) {
  const values = useSim((s) => {
    const nets = s.pinNets[nodeId];
    if (!nets) return '';
    return pins
      .map((p) => {
        const n = nets[p.id];
        const v = s.netVolt[n];
        return `${logicName(s.netLogic[n])}|${Number.isNaN(v) || v === undefined ? '' : v.toFixed(4)}`;
      })
      .join(';');
  });
  const list = values ? values.split(';') : [];
  if (!pins.length) return null;
  return (
    <Section title="Pins">
      <table className="w-full text-xs">
        <tbody>
          {pins.map((p, i) => {
            const [l, v] = (list[i] ?? '—|').split('|');
            const volt = v ? parseFloat(v) : undefined;
            return (
              <tr key={p.id}>
                <td className="py-0.5">
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: netColor(l === '0' ? 0 : l === '1' ? 1 : l === 'X' ? 2 : l === 'Z' ? 3 : undefined, volt) }} />
                  {p.label ?? p.id}
                </td>
                <td className="py-0.5 text-right font-mono">{volt !== undefined ? si(volt, 'V') : l}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Section>
  );
}

export function PropertiesPanel() {
  const nodes = useCircuit((s) => s.nodes);
  const edges = useCircuit((s) => s.edges);
  const updateProps = useCircuit((s) => s.updateProps);
  const rotate = useCircuit((s) => s.rotate);
  const deleteSelected = useCircuit((s) => s.deleteSelected);
  const duplicate = useCircuit((s) => s.duplicate);
  const createSubcircuit = useCircuit((s) => s.createSubcircuit);
  const selected = nodes.filter((n) => n.selected);
  const selEdges = edges.filter((e) => e.selected);
  const node = selected.length === 1 ? selected[0] : null;
  const display = useSim((s) => (node ? s.display[node.id] : undefined));
  const edgeNetInfo = useSim((s) => {
    if (selEdges.length !== 1) return '';
    const n = s.edgeNet[selEdges[0].id];
    if (n === undefined) return '';
    const v = s.netVolt[n];
    if (Number.isNaN(v)) return `Logic ${logicName(s.netLogic[n])}`;
    const i = s.edgeCurrent[s.edgeIndex[selEdges[0].id]] ?? 0;
    return `${si(v, 'V')} (reads as logic ${logicName(s.netLogic[n])})\nCurrent ${si(Math.abs(i), 'A')}`;
  });

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col overflow-y-auto border-l border-[color:var(--border)] bg-[color:var(--panel)]">
      {node ? (
        <NodeProps
          key={node.id}
          id={node.id}
          ctype={node.data.ctype}
          props={node.data.props}
          rot={node.data.rot}
          display={display}
          onChange={(patch) => updateProps(node.id, patch)}
          onRotate={() => rotate([node.id])}
          onDelete={deleteSelected}
          onDuplicate={duplicate}
        />
      ) : selected.length > 1 ? (
        <Section title={`${selected.length} parts selected`}>
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={() => rotate()}>
              <RotateCw size={14} /> Rotate
            </button>
            <button className="btn" onClick={duplicate}>
              <Copy size={14} /> Duplicate
            </button>
            <button className="btn btn-danger" onClick={deleteSelected}>
              <Trash2 size={14} /> Delete
            </button>
          </div>
          <div className="mt-4 rounded-md border border-sky-500/30 bg-sky-500/5 p-2 text-xs">
            <div className="mb-1 flex items-center gap-1 font-semibold">
              <Boxes size={14} /> Make a reusable block
            </div>
            <p className="mb-2 opacity-80">
              Add <b>Sub-circuit Pin</b> parts (Wiring) to mark the block’s inputs/outputs, select everything, then:
            </p>
            <button
              className="btn btn-primary w-full justify-center"
              onClick={() => {
                if (!selected.some((n) => n.data.ctype === 'port')) {
                  alert('The selection needs at least one "Sub-circuit Pin" part (category Wiring) to become a block.');
                  return;
                }
                const name = prompt('Name of the new block:', 'My Block');
                if (!name) return;
                const t = createSubcircuit(name);
                if (t) alert(`"${name}" was added to the palette under "Custom".`);
              }}
            >
              Create sub-circuit
            </button>
          </div>
        </Section>
      ) : selEdges.length ? (
        <Section title={selEdges.length === 1 ? 'Wire' : `${selEdges.length} wires`}>
          {edgeNetInfo && <p className="mb-2 whitespace-pre-line font-mono text-sm">{edgeNetInfo}</p>}
          <button className="btn btn-danger" onClick={deleteSelected}>
            <Trash2 size={14} /> Delete
          </button>
        </Section>
      ) : (
        <Help />
      )}
    </aside>
  );
}

function NodeProps(p: {
  id: string;
  ctype: string;
  props: Props;
  rot: number;
  display: any;
  onChange(patch: Props): void;
  onRotate(): void;
  onDelete(): void;
  onDuplicate(): void;
}) {
  const def = getDef(p.ctype);
  if (!def) return <Section title="Unknown part">{p.ctype}</Section>;
  const props = { ...def.defaultProps, ...p.props };
  return (
    <>
      <Section title={def.category}>
        <h2 className="text-base font-semibold">{def.label}</h2>
        {def.description && <p className="mt-1 text-xs leading-relaxed opacity-75">{def.description}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn" onClick={p.onRotate} title="Rotate (R)">
            <RotateCw size={14} /> {p.rot}°
          </button>
          <button className="btn" onClick={p.onDuplicate} title="Duplicate (Ctrl+D)">
            <Copy size={14} />
          </button>
          <button className="btn btn-danger" onClick={p.onDelete} title="Delete (Del)">
            <Trash2 size={14} />
          </button>
        </div>
      </Section>
      {def.propSchema && def.propSchema.length > 0 && (
        <Section title="Properties">
          <div className="space-y-3">
            {def.propSchema.map((f) => (
              <div key={f.key}>
                {f.type !== 'boolean' && <div className="mb-1 text-xs opacity-75">{f.label}</div>}
                <Field field={f} value={props[f.key]} onChange={(v) => p.onChange({ [f.key]: v })} />
              </div>
            ))}
          </div>
        </Section>
      )}
      <Readings display={p.display} />
      <PinTable nodeId={p.id} pins={def.pins(props)} />
    </>
  );
}

function Help() {
  const time = useSim((s) => s.time);
  return (
    <>
      <Section title="Getting started">
        <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed opacity-85">
          <li>Drag parts from the left palette onto the canvas (or double-click them).</li>
          <li>Drag from one pin (small dot) to another pin to draw a wire.</li>
          <li>Click switches, buttons and keypads to interact. Drag a potentiometer’s wiper.</li>
          <li>Select a part to edit its values here. Numbers accept 4.7k, 100n, 2M …</li>
          <li>Analog circuits need a <b>Ground</b>. Logic outputs drive analog parts as 5 V / 0 V sources.</li>
        </ol>
      </Section>
      <Section title="Wire colours">
        <ul className="space-y-1 text-xs">
          {[
            ['#22c55e', 'Logic 1'],
            ['#3f5a4a', 'Logic 0'],
            ['#ef4444', 'Unknown (X) / conflict'],
            ['#3b82f6', 'Floating (Z)'],
            ['rgb(250,204,21)', 'Analog: + voltage (brighter = higher)'],
            ['rgb(217,70,239)', 'Analog: − voltage'],
            ['#fef3c7', 'Moving dots: current (+ → −), faster = more'],
          ].map(([c, l]) => (
            <li key={l} className="flex items-center gap-2">
              <span className="inline-block h-1 w-6 rounded" style={{ background: c }} />
              {l}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Shortcuts">
        <table className="w-full text-xs">
          <tbody>
            {[
              ['R', 'Rotate selection'],
              ['Del / Backspace', 'Delete'],
              ['Ctrl+C / Ctrl+V', 'Copy / paste'],
              ['Ctrl+D', 'Duplicate'],
              ['Ctrl+Z / Ctrl+Y', 'Undo / redo'],
              ['Ctrl+A', 'Select all'],
              ['Shift + drag', 'Box select'],
            ].map(([k, v]) => (
              <tr key={k}>
                <td className="py-0.5 font-mono opacity-80">{k}</td>
                <td className="py-0.5 text-right opacity-70">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <div className="px-3 py-2 text-[11px] opacity-50">Simulated time: {si(time, 's')}</div>
    </>
  );
}
