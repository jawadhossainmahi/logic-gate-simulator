import { ReactFlowProvider } from '@xyflow/react';
import LZString from 'lz-string';
import { useEffect, useState } from 'react';
import { examples } from '../examples';
import { allDefs } from '../library';
import { useCircuit } from '../store/circuitStore';
import { startSimulation, useSim } from '../store/simStore';
import { Canvas } from './Canvas';
import { Palette } from './Palette';
import { PropertiesPanel } from './PropertiesPanel';
import { Toolbar } from './Toolbar';
import { TruthTable } from './TruthTable';

// handy for debugging from the browser console (dev server only)
if (import.meta.env.DEV) (window as any).__lgs = { useCircuit, useSim, allDefs };

function loadFromHash() {
  const m = location.hash.match(/^#c=(.+)$/);
  if (!m) return false;
  try {
    const data = JSON.parse(LZString.decompressFromEncodedURIComponent(m[1]) ?? 'null');
    if (data?.doc?.nodes) {
      useCircuit.getState().loadDoc(data.doc, data.name ?? 'Shared circuit', data.customs);
      history.replaceState(null, '', location.pathname);
      return true;
    }
  } catch (e) {
    console.warn('Bad share link', e);
  }
  return false;
}

export function App() {
  const [dark, setDark] = useState(() => localStorage.getItem('lgs-theme') !== 'light');
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('lgs-theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    const loaded = loadFromHash();
    // first visit: show an example instead of an empty canvas
    if (!loaded && !useCircuit.getState().nodes.length && !localStorage.getItem('lgs-visited')) {
      useCircuit.getState().loadDoc(examples[0].build(), examples[0].name);
    }
    localStorage.setItem('lgs-visited', '1');
    startSimulation();
  }, []);

  return (
    <ReactFlowProvider>
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--text)]">
        <Toolbar dark={dark} setDark={setDark} showTable={showTable} setShowTable={setShowTable} />
        <div className="flex min-h-0 flex-1">
          <Palette />
          <main className="flex min-w-0 flex-1 flex-col">
            <div className="min-h-0 flex-1">
              <Canvas dark={dark} />
            </div>
            {showTable && <TruthTable onClose={() => setShowTable(false)} />}
          </main>
          <PropertiesPanel />
        </div>
      </div>
    </ReactFlowProvider>
  );
}
