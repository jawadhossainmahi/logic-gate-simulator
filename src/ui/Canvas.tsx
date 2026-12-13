import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import { useCallback, useEffect, type DragEvent } from 'react';
import { getDef } from '../library';
import { useCircuit } from '../store/circuitStore';
import { PartNode } from './PartNode';
import { WireEdge } from './WireEdge';

const nodeTypes: NodeTypes = { part: PartNode as any };
const edgeTypes: EdgeTypes = { wire: WireEdge as any };
export const DND_MIME = 'application/x-logic-part';
const snap = (v: number) => Math.round(v / 10) * 10;

export function Canvas({ dark }: { dark: boolean }) {
  const nodes = useCircuit((s) => s.nodes);
  const edges = useCircuit((s) => s.edges);
  const onNodesChange = useCircuit((s) => s.onNodesChange);
  const onEdgesChange = useCircuit((s) => s.onEdgesChange);
  const onConnect = useCircuit((s) => s.onConnect);
  const addPart = useCircuit((s) => s.addPart);
  const pushHistory = useCircuit((s) => s.pushHistory);
  const { screenToFlowPosition } = useReactFlow();

  const onDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const onDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      const ctype = e.dataTransfer.getData(DND_MIME);
      const def = getDef(ctype);
      if (!def) return;
      const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const { w, h } = def.size(def.defaultProps);
      addPart(ctype, { x: snap(p.x - w / 2), y: snap(p.y - h / 2) });
    },
    [screenToFlowPosition, addPart],
  );

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      const st = useCircuit.getState();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) {
        e.preventDefault();
        st.undo();
      } else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) {
        e.preventDefault();
        st.redo();
      } else if (mod && k === 'c') st.copy();
      else if (mod && k === 'v') st.paste();
      else if (mod && k === 'd') {
        e.preventDefault();
        st.duplicate();
      } else if (mod && k === 'a') {
        e.preventDefault();
        st.selectAll();
      } else if (!mod && k === 'r') st.rotate();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="h-full w-full" onDragOver={onDragOver} onDrop={onDrop}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStart={() => pushHistory()}
        onSelectionDragStart={() => pushHistory()}
        connectionMode={ConnectionMode.Loose}
        connectionLineType={ConnectionLineType.Step}
        connectionLineStyle={{ stroke: '#38bdf8', strokeWidth: 2 }}
        connectionRadius={18}
        defaultEdgeOptions={{ type: 'wire' }}
        snapToGrid
        snapGrid={[10, 10]}
        deleteKeyCode={['Delete', 'Backspace']}
        multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
        selectionKeyCode="Shift"
        forceColorMode={dark ? 'dark' : 'light'}
        minZoom={0.15}
        maxZoom={4}
        fitView
        fitViewOptions={{ padding: 0.3, maxZoom: 1.2 }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.4} color={dark ? '#334155' : '#cbd5e1'} />
        <Controls showInteractive={false} />
        <MiniMap pannable zoomable nodeStrokeWidth={2} maskColor={dark ? 'rgba(2,6,23,0.6)' : 'rgba(241,245,249,0.6)'} />
      </ReactFlow>
    </div>
  );
}
