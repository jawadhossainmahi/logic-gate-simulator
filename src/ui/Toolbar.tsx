import { useReactFlow } from '@xyflow/react';
import { toPng } from 'html-to-image';
import LZString from 'lz-string';
import {
  BookOpen,
  Download,
  FilePlus2,
  FolderOpen,
  Image,
  Link2,
  Moon,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Save,
  SkipForward,
  Sun,
  Table2,
  Undo2,
  Upload,
  Zap,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { examples } from '../examples';
import { toDoc, useCircuit } from '../store/circuitStore';
import { sim, useSim } from '../store/simStore';
import { si } from './format';
import { ProjectsDialog } from './ProjectsDialog';

export const SPEEDS: { v: number; label: string }[] = [
  { v: 1e-6, label: '1 µs/s' },
  { v: 1e-5, label: '10 µs/s' },
  { v: 1e-4, label: '100 µs/s' },
  { v: 1e-3, label: '1 ms/s' },
  { v: 1e-2, label: '10 ms/s' },
  { v: 0.1, label: '0.1×' },
  { v: 0.25, label: '0.25×' },
  { v: 0.5, label: '0.5×' },
  { v: 1, label: '1× (real time)' },
  { v: 2, label: '2×' },
  { v: 5, label: '5×' },
  { v: 10, label: '10×' },
];

export function encodeShare(): string {
  const { nodes, edges, customDefs, projectName } = useCircuit.getState();
  const payload = { name: projectName, doc: toDoc(nodes, edges), customs: customDefs };
  return LZString.compressToEncodedURIComponent(JSON.stringify(payload));
}

function download(filename: string, href: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
}

export function Toolbar({ dark, setDark, showTable, setShowTable }: { dark: boolean; setDark(d: boolean): void; showTable: boolean; setShowTable(v: boolean): void }) {
  const projectName = useCircuit((s) => s.projectName);
  const renameProject = useCircuit((s) => s.renameProject);
  const canUndo = useCircuit((s) => s.past.length > 0);
  const canRedo = useCircuit((s) => s.future.length > 0);
  const { undo, redo, newProject, saveProject, loadDoc } = useCircuit.getState();
  const running = useSim((s) => s.running);
  const speed = useSim((s) => s.speed);
  const time = useSim((s) => s.time);
  const rate = useSim((s) => s.rate);
  const error = useSim((s) => s.error);
  const warning = useSim((s) => s.warning);
  const showCurrent = useSim((s) => s.showCurrent);
  const { fitView, getNodes } = useReactFlow();
  const fileRef = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<'examples' | null>(null);
  const [projects, setProjects] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2200);
  };

  const exportJson = () => {
    const { nodes, edges, customDefs } = useCircuit.getState();
    const blob = new Blob([JSON.stringify({ format: 'logic-sim', version: 1, name: projectName, doc: toDoc(nodes, edges), customs: customDefs }, null, 2)], {
      type: 'application/json',
    });
    download(`${projectName.replace(/[^\w-]+/g, '_')}.circuit.json`, URL.createObjectURL(blob));
  };

  const importJson = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      const doc = data.doc ?? data;
      if (!Array.isArray(doc.nodes) || !Array.isArray(doc.edges)) throw new Error('not a circuit file');
      loadDoc(doc, data.name ?? file.name.replace(/\.circuit\.json$|\.json$/, ''), data.customs);
      setTimeout(() => fitView({ padding: 0.3 }), 50);
      flash('Circuit imported');
    } catch (e) {
      alert(`Could not import this file: ${(e as Error).message}`);
    }
  };

  const exportPng = async () => {
    const el = document.querySelector('.react-flow__viewport') as HTMLElement | null;
    if (!el || !getNodes().length) return;
    await fitView({ padding: 0.15 });
    await new Promise((r) => setTimeout(r, 80));
    const flow = document.querySelector('.react-flow') as HTMLElement;
    const url = await toPng(flow, {
      backgroundColor: dark ? '#0b1120' : '#f8fafc',
      filter: (n) => !(n instanceof HTMLElement && (n.classList.contains('react-flow__minimap') || n.classList.contains('react-flow__controls'))),
      pixelRatio: 2,
    });
    download(`${projectName.replace(/[^\w-]+/g, '_')}.png`, url);
  };

  const share = async () => {
    const url = `${location.origin}${location.pathname}#c=${encodeShare()}`;
    try {
      await navigator.clipboard.writeText(url);
      flash('Share link copied to clipboard');
    } catch {
      prompt('Copy this link:', url);
    }
  };

  const status = error ?? warning;

  return (
    <header className="relative flex h-12 shrink-0 items-center gap-1 border-b border-[color:var(--border)] bg-[color:var(--panel)] px-2">
      <div className="mr-2 flex items-center gap-2">
        <img src="/favicon.svg" className="h-6 w-6" alt="" />
        <input
          value={projectName}
          onChange={(e) => renameProject(e.target.value)}
          className="w-44 rounded bg-transparent px-1 py-0.5 text-sm font-semibold outline-none hover:bg-[color:var(--input)] focus:bg-[color:var(--input)]"
          title="Project name"
        />
      </div>

      <button className="tb" title="New circuit" onClick={() => confirm('Start a new empty circuit? (Unsaved changes stay in undo history.)') && newProject()}>
        <FilePlus2 size={16} />
      </button>
      <button className="tb" title="My saved circuits" onClick={() => setProjects(true)}>
        <FolderOpen size={16} />
      </button>
      <button
        className="tb"
        title="Save to browser storage"
        onClick={() => {
          saveProject();
          flash(`Saved “${useCircuit.getState().projectName}”`);
        }}
      >
        <Save size={16} />
      </button>
      <div className="relative">
        <button className="tb" title="Example circuits" onClick={() => setMenu(menu ? null : 'examples')}>
          <BookOpen size={16} /> <span className="hidden text-xs lg:inline">Examples</span>
        </button>
        {menu === 'examples' && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
            <div className="absolute left-0 top-10 z-50 w-80 overflow-hidden rounded-lg border border-[color:var(--border)] bg-[color:var(--panel)] shadow-2xl">
              {examples.map((ex) => (
                <button
                  key={ex.name}
                  className="block w-full px-3 py-2 text-left hover:bg-sky-500/10"
                  onClick={() => {
                    setMenu(null);
                    loadDoc(ex.build(), ex.name);
                    sim.reset();
                    setTimeout(() => fitView({ padding: 0.3, maxZoom: 1.3 }), 60);
                  }}
                >
                  <div className="text-sm font-medium">{ex.name}</div>
                  <div className="text-xs opacity-60">{ex.description}</div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="mx-1 h-6 w-px bg-[color:var(--border)]" />
      <button className="tb" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
        <Undo2 size={16} />
      </button>
      <button className="tb" title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
        <Redo2 size={16} />
      </button>

      <div className="mx-1 h-6 w-px bg-[color:var(--border)]" />
      <button
        className={`tb ${running ? 'text-amber-400' : 'text-emerald-400'}`}
        title={running ? 'Pause simulation' : 'Run simulation'}
        onClick={() => useSim.getState().setRunning(!running)}
      >
        {running ? <Pause size={16} /> : <Play size={16} />}
      </button>
      <button className="tb" title="Single step (1/30 s of real time at the current speed)" disabled={running} onClick={() => sim.step()}>
        <SkipForward size={16} />
      </button>
      <button className="tb" title="Reset simulation (time = 0, clear memories and capacitors)" onClick={() => sim.reset()}>
        <RotateCcw size={16} />
      </button>
      <select
        className="ml-1 rounded border border-[color:var(--border)] bg-[color:var(--input)] px-1 py-1 text-xs outline-none"
        value={speed}
        title="Simulation speed (simulated time per real second)"
        onChange={(e) => useSim.getState().setSpeed(Number(e.target.value))}
      >
        {SPEEDS.map((s) => (
          <option key={s.v} value={s.v}>
            {s.label}
          </option>
        ))}
      </select>
      <span className="ml-2 hidden w-24 font-mono text-xs opacity-70 md:inline" title="Simulated time">
        t = {si(time, 's')}
      </span>
      {running && rate < 0.8 && (
        <span className="hidden text-xs text-amber-400 md:inline" title="The circuit is too heavy to simulate at this speed">
          {Math.round(rate * 100)}% speed
        </span>
      )}

      <div className="ml-auto flex items-center gap-1">
        {status && (
          <span className={`max-w-xs truncate rounded px-2 py-1 text-xs ${error ? 'bg-red-500/15 text-red-400' : 'bg-amber-500/15 text-amber-400'}`} title={status}>
            ⚠ {status}
          </span>
        )}
        <button
          className={`tb ${showCurrent ? 'bg-amber-500/20 text-amber-400' : ''}`}
          title={showCurrent ? 'Hide current flow animation' : 'Show current flow animation'}
          onClick={() => useSim.getState().setShowCurrent(!showCurrent)}
        >
          <Zap size={16} /> <span className="hidden text-xs lg:inline">Current</span>
        </button>
        <button className={`tb ${showTable ? 'bg-sky-500/20' : ''}`} title="Truth table" onClick={() => setShowTable(!showTable)}>
          <Table2 size={16} /> <span className="hidden text-xs lg:inline">Truth table</span>
        </button>
        <button className="tb" title="Export JSON file" onClick={exportJson}>
          <Download size={16} />
        </button>
        <button className="tb" title="Import JSON file" onClick={() => fileRef.current?.click()}>
          <Upload size={16} />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importJson(f);
            e.target.value = '';
          }}
        />
        <button className="tb" title="Export PNG image" onClick={exportPng}>
          <Image size={16} />
        </button>
        <button className="tb" title="Copy share link" onClick={share}>
          <Link2 size={16} />
        </button>
        <button className="tb" title="Toggle dark mode" onClick={() => setDark(!dark)}>
          {dark ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>

      {toast && <div className="absolute left-1/2 top-14 z-50 -translate-x-1/2 rounded-md bg-sky-600 px-3 py-1.5 text-sm text-white shadow-lg">{toast}</div>}
      {projects && <ProjectsDialog onClose={() => setProjects(false)} />}
    </header>
  );
}
