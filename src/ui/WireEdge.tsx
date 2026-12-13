import { BaseEdge, getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import { memo } from 'react';
import type { WireEdge as WireEdgeT } from '../store/circuitStore';
import { useSim } from '../store/simStore';
import { netColor } from './colors';

/** below this a wire shows no moving dots */
export const MIN_VISIBLE_CURRENT = 1e-6;
const DOT_SPACING = 18; // must match the dash pattern in index.css

/**
 * Dot speed grows with the logarithm of the current so that both µA and A are visible:
 * 1 µA ≈ 20 px/s, 1 mA ≈ 80 px/s, 1 A ≈ 140 px/s.
 * Returned as a quantised string "direction|seconds per dot" so the edge only re-renders when it changes.
 */
export function flowKey(i: number | undefined): string {
  if (i === undefined || !Number.isFinite(i) || Math.abs(i) < MIN_VISIBLE_CURRENT) return '';
  const speed = 20 * (Math.log10(Math.abs(i) / MIN_VISIBLE_CURRENT) + 1);
  const period = Math.round((DOT_SPACING / speed) * 50) / 50;
  return `${i > 0 ? 'f' : 'r'}|${Math.max(0.06, period)}`;
}

function WireEdgeImpl({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected }: EdgeProps<WireEdgeT>) {
  const color = useSim((s) => {
    const n = s.edgeNet[id];
    if (n === undefined) return netColor(undefined, undefined);
    return netColor(s.netLogic[n], s.netVolt[n]);
  });
  const flow = useSim((s) => (s.showCurrent ? flowKey(s.edgeCurrent[s.edgeIndex[id]]) : ''));
  const running = useSim((s) => s.running);
  const [path] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 4, offset: 14 });
  const [dir, period] = flow ? flow.split('|') : [];
  return (
    <>
      {selected && <BaseEdge path={path} style={{ stroke: '#38bdf8', strokeWidth: 7, opacity: 0.35 }} />}
      <BaseEdge id={id} path={path} interactionWidth={14} style={{ stroke: color, strokeWidth: selected ? 3 : 2.5, strokeLinecap: 'round' }} />
      {flow && (
        <path
          d={path}
          className="current-dots"
          style={{
            animationDuration: `${period}s`,
            animationDirection: dir === 'f' ? 'normal' : 'reverse',
            animationPlayState: running ? 'running' : 'paused',
          }}
        />
      )}
    </>
  );
}

export const WireEdge = memo(WireEdgeImpl);
