import { RefreshCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { computeTruthTable, minimize, type TruthTableResult } from '../engine/truthTable';
import { toDoc, useCircuit } from '../store/circuitStore';
import { logicName } from './format';

export function TruthTable({ onClose }: { onClose(): void }) {
  const [result, setResult] = useState<TruthTableResult | { error: string } | null>(null);
  const run = () => {
    const { nodes, edges } = useCircuit.getState();
    setResult(computeTruthTable(toDoc(nodes, edges)));
  };
  useEffect(run, []);

  return (
    <div className="flex h-72 shrink-0 flex-col border-t border-[color:var(--border)] bg-[color:var(--panel)]">
      <div className="flex items-center gap-2 border-b border-[color:var(--border)] px-3 py-1.5">
        <h3 className="text-sm font-semibold">Truth table</h3>
        <span className="text-xs opacity-60">Inputs = Toggle Switches · Outputs = Logic LEDs (sorted top to bottom)</span>
        <button className="btn ml-auto" onClick={run}>
          <RefreshCw size={13} /> Recompute
        </button>
        <button className="btn" onClick={onClose} title="Close">
          <X size={14} />
        </button>
      </div>
      <div className="flex flex-1 gap-6 overflow-auto p-3">
        {!result ? null : 'error' in result ? (
          <p className="text-sm text-amber-400">{result.error}</p>
        ) : (
          <>
            <table className="h-fit border-collapse font-mono text-xs">
              <thead className="sticky top-0 bg-[color:var(--panel)]">
                <tr>
                  {result.inputs.map((i) => (
                    <th key={i.id} className="border border-[color:var(--border)] px-2 py-1 text-sky-400">
                      {i.name}
                    </th>
                  ))}
                  {result.outputs.map((o) => (
                    <th key={o.id} className="border border-[color:var(--border)] px-2 py-1 text-emerald-400">
                      {o.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r, i) => (
                  <tr key={i} className="hover:bg-sky-500/10">
                    {r.in.map((v, j) => (
                      <td key={j} className="border border-[color:var(--border)] px-2 text-center">
                        {v}
                      </td>
                    ))}
                    {r.out.map((v, j) => (
                      <td key={j} className={`border border-[color:var(--border)] px-2 text-center font-bold ${v === 1 ? 'text-emerald-400' : v === 0 ? 'opacity-60' : 'text-red-400'}`}>
                        {logicName(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="min-w-64 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider opacity-60">Simplified expressions (SOP)</h4>
              {result.outputs.map((o, oi) => {
                const minterms = result.rows.map((r, i) => (r.out[oi] === 1 ? i : -1)).filter((i) => i >= 0);
                const unknown = result.rows.some((r) => r.out[oi] !== 0 && r.out[oi] !== 1);
                return (
                  <div key={o.id} className="text-sm">
                    <span className="font-mono text-emerald-400">{o.name}</span> ={' '}
                    <span className="font-mono">
                      {unknown ? 'contains X/Z' : minimize(result.inputs.length, minterms, result.inputs.map((i) => i.name))}
                    </span>
                    <div className="text-[11px] opacity-50">Σm({minterms.join(', ')})</div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
