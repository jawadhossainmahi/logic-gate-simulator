import { useReactFlow } from '@xyflow/react';
import { ChevronDown, ChevronRight, Search, Trash2 } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import type { ComponentDef } from '../engine/types';
import { CATEGORY_ORDER, allDefs } from '../library';
import { useCircuit } from '../store/circuitStore';
import { DND_MIME } from './Canvas';
import { PartSymbol } from './symbols';

const noop = () => {};

const Preview = memo(function Preview({ def }: { def: ComponentDef }) {
  const { w, h } = def.size(def.defaultProps);
  const scale = Math.min(44 / w, 30 / h, 1);
  return (
    <div className="pointer-events-none flex h-[34px] w-[48px] shrink-0 items-center justify-center overflow-hidden">
      <div style={{ width: w, height: h, transform: `scale(${scale})`, flexShrink: 0 }}>
        <PartSymbol id="" def={def} props={def.defaultProps} display={undefined} w={w} h={h} setProps={noop} interact={noop} preview />
      </div>
    </div>
  );
});

export function Palette() {
  const [q, setQ] = useState('');
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const customDefs = useCircuit((s) => s.customDefs);
  const addPart = useCircuit((s) => s.addPart);
  const deleteSubcircuit = useCircuit((s) => s.deleteSubcircuit);
  const { screenToFlowPosition } = useReactFlow();

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = allDefs().filter(
      (d) => !needle || `${d.label} ${d.type} ${d.keywords ?? ''} ${d.category}`.toLowerCase().includes(needle),
    );
    return CATEGORY_ORDER.map((c) => ({ cat: c, items: list.filter((d) => d.category === c) })).filter((g) => g.items.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, customDefs]);

  const addAtCenter = (def: ComponentDef) => {
    const el = document.querySelector('.react-flow') as HTMLElement | null;
    const r = el?.getBoundingClientRect();
    const p = screenToFlowPosition({ x: (r?.left ?? 0) + (r?.width ?? 800) / 2, y: (r?.top ?? 0) + (r?.height ?? 600) / 2 });
    const { w, h } = def.size(def.defaultProps);
    addPart(def.type, { x: Math.round((p.x - w / 2) / 10) * 10 + Math.round(Math.random() * 4) * 10, y: Math.round((p.y - h / 2) / 10) * 10 });
  };

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-[color:var(--border)] bg-[color:var(--panel)]">
      <div className="p-2">
        <label className="flex items-center gap-2 rounded-md border border-[color:var(--border)] bg-[color:var(--input)] px-2 py-1.5">
          <Search size={14} className="opacity-60" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search parts…"
            className="w-full bg-transparent text-sm outline-none placeholder:opacity-50"
          />
        </label>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {groups.map(({ cat, items }) => {
          const isClosed = closed[cat] && !q;
          return (
            <div key={cat} className="mb-1">
              <button
                className="flex w-full items-center gap-1 rounded px-1 py-1 text-[11px] font-bold uppercase tracking-wider opacity-70 hover:opacity-100"
                onClick={() => setClosed((c) => ({ ...c, [cat]: !c[cat] }))}
              >
                {isClosed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                {cat}
                <span className="ml-auto font-normal opacity-60">{items.length}</span>
              </button>
              {!isClosed && (
                <div className="grid grid-cols-2 gap-1">
                  {items.map((def) => (
                    <div
                      key={def.type}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DND_MIME, def.type);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onDoubleClick={() => addAtCenter(def)}
                      title={`${def.label}\n${def.description ?? ''}\n\nDrag onto the canvas (or double-click).`}
                      className="group relative flex cursor-grab flex-col items-center gap-0.5 rounded-md border border-transparent bg-[color:var(--card)] px-1 py-1.5 text-center hover:border-sky-500/60 active:cursor-grabbing"
                    >
                      <Preview def={def} />
                      <span className="line-clamp-2 text-[10.5px] leading-tight">{def.label}</span>
                      {def.subcircuit && (
                        <button
                          className="absolute right-0.5 top-0.5 hidden rounded p-0.5 text-red-400 hover:bg-red-500/20 group-hover:block"
                          title="Delete this custom block"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm(`Delete custom block "${def.label}"? Placed copies will stop working.`)) deleteSubcircuit(def.subcircuit!.id);
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {!groups.length && <p className="p-3 text-center text-xs opacity-60">No parts match “{q}”.</p>}
      </div>
    </aside>
  );
}
