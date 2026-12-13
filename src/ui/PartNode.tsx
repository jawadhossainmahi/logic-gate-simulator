import { Handle, Position, useUpdateNodeInternals, type NodeProps } from '@xyflow/react';
import { memo, useCallback, useEffect } from 'react';
import type { PinDef, Props, Side } from '../engine/types';
import { getDef } from '../library';
import { useCircuit, type PartNode as PartNodeT } from '../store/circuitStore';
import { sim, useSim } from '../store/simStore';
import { netColor } from './colors';
import { PartSymbol } from './symbols';

const ROT_SIDE: Side[] = ['left', 'top', 'right', 'bottom'];
const SIDE_POS: Record<Side, Position> = { left: Position.Left, right: Position.Right, top: Position.Top, bottom: Position.Bottom };

/** rotate a pin clockwise in 90° steps */
export function rotatePin(pin: PinDef, w: number, h: number, rot: number) {
  let { x, y, side } = pin;
  let cw = w,
    ch = h;
  const steps = (((rot / 90) % 4) + 4) % 4;
  for (let i = 0; i < steps; i++) {
    [x, y] = [ch - y, x];
    [cw, ch] = [ch, cw];
    side = ROT_SIDE[(ROT_SIDE.indexOf(side) + 1) % 4];
  }
  return { x, y, side };
}

function PartNodeImpl({ id, data, selected }: NodeProps<PartNodeT>) {
  const def = getDef(data.ctype);
  const updateNodeInternals = useUpdateNodeInternals();
  const props: Props = def ? { ...def.defaultProps, ...data.props } : data.props;
  const rot = data.rot ?? 0;
  const pins = def ? def.pins(props) : [];
  const pinSig = pins.map((p) => `${p.id}:${p.x}:${p.y}`).join('|');

  useEffect(() => {
    updateNodeInternals(id);
  }, [id, rot, pinSig, updateNodeInternals]);

  const display = useSim((s) => s.display[id]);
  // one string with all pin colours => re-render only when a colour changes
  const pinColors = useSim((s) => {
    const nets = s.pinNets[id];
    if (!nets) return '';
    return pins.map((p) => netColor(s.netLogic[nets[p.id]], s.netVolt[nets[p.id]])).join('|');
  });
  const colors = pinColors.split('|');

  const updateProps = useCircuit((s) => s.updateProps);
  const setProps = useCallback((patch: Props, key?: string) => updateProps(id, patch, key), [id, updateProps]);
  const interact = useCallback((payload: any) => sim.interact(id, payload), [id]);

  if (!def)
    return (
      <div className="rounded border border-red-500 bg-red-950 p-2 text-xs text-red-200">
        Unknown part
        <br />
        {data.ctype}
      </div>
    );

  const { w, h } = def.size(props);
  const swap = rot === 90 || rot === 270;
  const W = swap ? h : w;
  const H = swap ? w : h;
  const label = typeof props.label === 'string' && def.type !== 'tunnel' && def.type !== 'port' ? props.label : '';

  return (
    <div
      className={`relative ${selected ? 'part-selected' : ''}`}
      style={{ width: W, height: H }}
      title={def.label}
    >
      <div
        className="absolute"
        style={{ width: w, height: h, left: (W - w) / 2, top: (H - h) / 2, transform: rot ? `rotate(${rot}deg)` : undefined }}
      >
        <PartSymbol id={id} def={def} props={props} display={display} w={w} h={h} setProps={setProps} interact={interact} />
      </div>
      {label && (
        <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold text-sky-300" style={{ top: -15 }}>
          {label}
        </div>
      )}
      {pins.map((p, i) => {
        const r = rotatePin(p, w, h, rot);
        return (
          <Handle
            key={p.id}
            id={p.id}
            type="source"
            position={SIDE_POS[r.side]}
            className="pin-handle"
            style={{ left: r.x, top: r.y, right: 'auto', bottom: 'auto', background: colors[i] || undefined }}
            title={p.label ?? p.id}
          />
        );
      })}
    </div>
  );
}

export const PartNode = memo(PartNodeImpl);
