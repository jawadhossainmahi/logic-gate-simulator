import type { Connection, Edge, EdgeChangeset, Node, NodeChangeset, XYPosition } from '@xyflow/react';
import { addEdge } from '@xyflow/react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CircuitDoc, Props, SubcircuitDef } from '../engine/types';
import { getDef, setCustomDefs, subcircuitType } from '../library';

export interface PartData extends Record<string, unknown> {
  ctype: string;
  props: Props;
  rot: number;
}
export type PartNode = Node<PartData, 'part'>;
export type WireEdge = Edge<Record<string, unknown>, 'wire'>;

interface Snapshot {
  nodes: PartNode[];
  edges: WireEdge[];
}

export interface SavedProject {
  name: string;
  doc: CircuitDoc;
  savedAt: number;
}

interface CircuitState {
  projectName: string;
  nodes: PartNode[];
  edges: WireEdge[];
  customDefs: SubcircuitDef[];
  projects: Record<string, SavedProject>;
  past: Snapshot[];
  future: Snapshot[];
  clipboard: Snapshot | null;

  onNodesChange(changes: NodeChangeset<PartNode>): void;
  onEdgesChange(changes: EdgeChangeset<WireEdge>): void;
  onConnect(c: Connection): void;
  addPart(ctype: string, position: XYPosition, props?: Props): string;
  updateProps(id: string, patch: Props, coalesceKey?: string): void;
  rotate(ids?: string[]): void;
  deleteSelected(): void;
  selectAll(): void;
  copy(): void;
  paste(): void;
  duplicate(): void;
  pushHistory(coalesceKey?: string): void;
  undo(): void;
  redo(): void;

  newProject(name?: string): void;
  loadDoc(doc: CircuitDoc, name?: string, customs?: SubcircuitDef[]): void;
  saveProject(name?: string): void;
  openProject(name: string): void;
  deleteProject(name: string): void;
  renameProject(name: string): void;

  createSubcircuit(name: string): string | null;
  deleteSubcircuit(id: string): void;
}

let idCounter = Date.now() % 100000;
export const newId = (prefix = 'n') => `${prefix}${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function toDoc(nodes: PartNode[], edges: WireEdge[]): CircuitDoc {
  return {
    nodes: nodes.map((n) => ({ id: n.id, type: n.data.ctype, position: { ...n.position }, data: { props: n.data.props, rot: n.data.rot } })),
    edges: edges.map((e) => ({ id: e.id, source: e.source, sourceHandle: e.sourceHandle, target: e.target, targetHandle: e.targetHandle })),
  };
}

export function fromDoc(doc: CircuitDoc): Snapshot {
  return {
    nodes: doc.nodes.map((n) => ({
      id: n.id,
      type: 'part' as const,
      position: { ...n.position },
      data: { ctype: n.type, props: { ...(n.data?.props ?? {}) }, rot: n.data?.rot ?? 0 },
    })),
    edges: doc.edges.map((e) => ({
      id: e.id,
      type: 'wire' as const,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? null,
      targetHandle: e.targetHandle ?? null,
    })),
  };
}

const HISTORY_MAX = 100;
let lastPush = { key: '', time: 0 };

export const useCircuit = create<CircuitState>()(
  persist(
    (set, get) => ({
      projectName: 'Untitled circuit',
      nodes: [],
      edges: [],
      customDefs: [],
      projects: {},
      past: [],
      future: [],
      clipboard: null,

      pushHistory(coalesceKey) {
        const now = Date.now();
        if (coalesceKey && lastPush.key === coalesceKey && now - lastPush.time < 800) {
          lastPush.time = now;
          return;
        }
        lastPush = { key: coalesceKey ?? '', time: now };
        const { nodes, edges, past } = get();
        set({ past: [...past.slice(-HISTORY_MAX + 1), { nodes, edges }], future: [] });
      },
      undo() {
        const { past, future, nodes, edges } = get();
        const prev = past[past.length - 1];
        if (!prev) return;
        set({ past: past.slice(0, -1), future: [{ nodes, edges }, ...future], nodes: prev.nodes, edges: prev.edges });
      },
      redo() {
        const { past, future, nodes, edges } = get();
        const next = future[0];
        if (!next) return;
        set({ future: future.slice(1), past: [...past, { nodes, edges }], nodes: next.nodes, edges: next.edges });
      },

      onNodesChange(changes) {
        const removing = changes.getByType('remove').length > 0;
        if (removing) get().pushHistory();
        set({ nodes: changes.applyTo(get().nodes) });
        // remove dangling wires
        if (removing) {
          const ids = new Set(get().nodes.map((n) => n.id));
          set({ edges: get().edges.filter((e) => ids.has(e.source) && ids.has(e.target)) });
        }
      },
      onEdgesChange(changes) {
        if (changes.getByType('remove').length > 0) get().pushHistory();
        set({ edges: changes.applyTo(get().edges) });
      },
      onConnect(c) {
        if (!c.sourceHandle || !c.targetHandle) return;
        if (c.source === c.target && c.sourceHandle === c.targetHandle) return;
        get().pushHistory();
        set({ edges: addEdge({ ...c, id: newId('w'), type: 'wire' }, get().edges) as WireEdge[] });
      },
      addPart(ctype, position, props) {
        const def = getDef(ctype);
        if (!def) return '';
        get().pushHistory();
        const id = newId(ctype.replace(/[^a-z0-9]/gi, '').slice(0, 6) + '_');
        const node: PartNode = {
          id,
          type: 'part',
          position,
          data: { ctype, props: { ...def.defaultProps, ...(props ?? {}) }, rot: 0 },
          selected: true,
        };
        set({ nodes: [...get().nodes.map((n) => (n.selected ? { ...n, selected: false } : n)), node] });
        return id;
      },
      updateProps(id, patch, coalesceKey) {
        get().pushHistory(coalesceKey ?? `props:${id}:${Object.keys(patch).join(',')}`);
        set({
          nodes: get().nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, props: { ...n.data.props, ...patch } } } : n)),
        });
      },
      rotate(ids) {
        const sel = new Set(ids ?? get().nodes.filter((n) => n.selected).map((n) => n.id));
        if (!sel.size) return;
        get().pushHistory();
        set({ nodes: get().nodes.map((n) => (sel.has(n.id) ? { ...n, data: { ...n.data, rot: ((n.data.rot ?? 0) + 90) % 360 } } : n)) });
      },
      deleteSelected() {
        const { nodes, edges } = get();
        const del = new Set(nodes.filter((n) => n.selected).map((n) => n.id));
        const delEdges = edges.filter((e) => e.selected).length;
        if (!del.size && !delEdges) return;
        get().pushHistory();
        set({
          nodes: nodes.filter((n) => !del.has(n.id)),
          edges: edges.filter((e) => !e.selected && !del.has(e.source) && !del.has(e.target)),
        });
      },
      selectAll() {
        set({ nodes: get().nodes.map((n) => ({ ...n, selected: true })), edges: get().edges.map((e) => ({ ...e, selected: true })) });
      },
      copy() {
        const { nodes, edges } = get();
        const sel = nodes.filter((n) => n.selected);
        const ids = new Set(sel.map((n) => n.id));
        set({ clipboard: { nodes: sel, edges: edges.filter((e) => ids.has(e.source) && ids.has(e.target)) } });
      },
      paste() {
        const clip = get().clipboard;
        if (!clip || !clip.nodes.length) return;
        get().pushHistory();
        const map = new Map<string, string>();
        const nodes = clip.nodes.map((n) => {
          const id = newId(n.data.ctype.replace(/[^a-z0-9]/gi, '').slice(0, 6) + '_');
          map.set(n.id, id);
          return { ...n, id, selected: true, position: { x: n.position.x + 40, y: n.position.y + 40 }, data: structuredClone(n.data) };
        });
        const edges = clip.edges.map((e) => ({ ...e, id: newId('w'), source: map.get(e.source)!, target: map.get(e.target)!, selected: false }));
        set({
          nodes: [...get().nodes.map((n) => ({ ...n, selected: false })), ...nodes],
          edges: [...get().edges.map((e) => ({ ...e, selected: false })), ...edges],
          clipboard: { nodes: nodes.map((n) => ({ ...n, selected: false })), edges },
        });
      },
      duplicate() {
        get().copy();
        get().paste();
      },

      newProject(name = 'Untitled circuit') {
        get().pushHistory();
        set({ nodes: [], edges: [], projectName: name });
      },
      loadDoc(doc, name, customs) {
        get().pushHistory();
        const snap = fromDoc(doc);
        let customDefs = get().customDefs;
        if (customs?.length) {
          const byId = new Map(customDefs.map((c) => [c.id, c]));
          for (const c of customs) byId.set(c.id, c);
          customDefs = [...byId.values()];
          setCustomDefs(customDefs);
        }
        set({ nodes: snap.nodes, edges: snap.edges, projectName: name ?? get().projectName, customDefs });
      },
      saveProject(name) {
        const n = (name ?? get().projectName).trim() || 'Untitled circuit';
        set({
          projectName: n,
          projects: { ...get().projects, [n]: { name: n, doc: toDoc(get().nodes, get().edges), savedAt: Date.now() } },
        });
      },
      openProject(name) {
        const p = get().projects[name];
        if (p) get().loadDoc(p.doc, p.name);
      },
      deleteProject(name) {
        const projects = { ...get().projects };
        delete projects[name];
        set({ projects });
      },
      renameProject(name) {
        set({ projectName: name });
      },

      createSubcircuit(name) {
        const { nodes, edges } = get();
        const sel = nodes.filter((n) => n.selected);
        if (!sel.length) return null;
        const ports = sel.filter((n) => n.data.ctype === 'port');
        if (!ports.length) return null;
        const ids = new Set(sel.map((n) => n.id));
        const innerEdges = edges.filter((e) => ids.has(e.source) && ids.has(e.target));
        const sortY = (a: PartNode, b: PartNode) => a.position.y - b.position.y;
        const def: SubcircuitDef = {
          id: newId('sc'),
          name: name.trim() || 'Block',
          doc: toDoc(sel, innerEdges),
          ports: [...ports].sort(sortY).map((p) => ({
            nodeId: p.id,
            label: String(p.data.props.label ?? 'P'),
            side: p.data.props.side === 'right' ? 'right' : 'left',
          })),
        };
        const customDefs = [...get().customDefs, def];
        setCustomDefs(customDefs);
        set({ customDefs });
        return subcircuitType(def.id);
      },
      deleteSubcircuit(id) {
        const customDefs = get().customDefs.filter((c) => c.id !== id);
        setCustomDefs(customDefs);
        set({ customDefs });
      },
    }),
    {
      name: 'lgs-circuit-v1',
      partialize: (s) => ({
        projectName: s.projectName,
        nodes: s.nodes.map((n) => ({ ...n, selected: false })),
        edges: s.edges.map((e) => ({ ...e, selected: false })),
        customDefs: s.customDefs,
        projects: s.projects,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) setCustomDefs(state.customDefs ?? []);
      },
    },
  ),
);
