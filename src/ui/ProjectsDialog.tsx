import { useReactFlow } from '@xyflow/react';
import { FolderOpen, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useCircuit } from '../store/circuitStore';
import { sim } from '../store/simStore';

export function ProjectsDialog({ onClose }: { onClose(): void }) {
  const projects = useCircuit((s) => s.projects);
  const current = useCircuit((s) => s.projectName);
  const { openProject, deleteProject, saveProject } = useCircuit.getState();
  const [name, setName] = useState(current);
  const { fitView } = useReactFlow();
  const list = Object.values(projects).sort((a, b) => b.savedAt - a.savedAt);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="w-[28rem] rounded-xl border border-[color:var(--border)] bg-[color:var(--panel)] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center border-b border-[color:var(--border)] px-4 py-3">
          <h2 className="font-semibold">My circuits</h2>
          <span className="ml-2 text-xs opacity-50">stored in this browser</span>
          <button className="tb ml-auto" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="flex gap-2 border-b border-[color:var(--border)] p-4">
          <input
            className="flex-1 rounded border border-[color:var(--border)] bg-[color:var(--input)] px-2 py-1 text-sm outline-none focus:border-sky-500"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Circuit name"
          />
          <button
            className="btn btn-primary"
            onClick={() => {
              if (projects[name.trim()] && name.trim() !== current && !confirm(`Overwrite “${name}”?`)) return;
              saveProject(name);
            }}
          >
            Save current as
          </button>
        </div>
        <ul className="max-h-80 overflow-y-auto p-2">
          {!list.length && <li className="p-4 text-center text-sm opacity-60">No saved circuits yet.</li>}
          {list.map((p) => (
            <li key={p.name} className="group flex items-center gap-2 rounded-md px-2 py-2 hover:bg-sky-500/10">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{p.name}</div>
                <div className="text-xs opacity-50">
                  {p.doc.nodes.length} parts · {new Date(p.savedAt).toLocaleString()}
                </div>
              </div>
              <button
                className="btn"
                onClick={() => {
                  openProject(p.name);
                  sim.reset();
                  onClose();
                  setTimeout(() => fitView({ padding: 0.3 }), 60);
                }}
              >
                <FolderOpen size={14} /> Open
              </button>
              <button className="btn btn-danger" onClick={() => confirm(`Delete “${p.name}”?`) && deleteProject(p.name)}>
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
