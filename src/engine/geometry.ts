import type { ComponentDef, DocNode, PinDef, Side } from './types';

const ROT_SIDE: Side[] = ['left', 'top', 'right', 'bottom'];

/** rotate a pin clockwise in 90° steps inside a w×h box (coordinates of the rotated box) */
export function rotatePin(pin: Pick<PinDef, 'x' | 'y' | 'side'>, w: number, h: number, rot: number) {
  let { x, y, side } = pin;
  let cw = w,
    ch = h;
  const steps = (((Math.round(rot / 90)) % 4) + 4) % 4;
  for (let i = 0; i < steps; i++) {
    [x, y] = [ch - y, x];
    [cw, ch] = [ch, cw];
    side = ROT_SIDE[(ROT_SIDE.indexOf(side) + 1) % 4];
  }
  return { x, y, side };
}

/** absolute canvas position of every pin of a placed part */
export function pinPositions(node: DocNode, def: ComponentDef): Record<string, { x: number; y: number }> {
  const props = { ...def.defaultProps, ...(node.data?.props ?? {}) };
  const { w, h } = def.size(props);
  const rot = node.data?.rot ?? 0;
  const out: Record<string, { x: number; y: number }> = {};
  for (const p of def.pins(props)) {
    const r = rotatePin(p, w, h, rot);
    out[p.id] = { x: node.position.x + r.x, y: node.position.y + r.y };
  }
  return out;
}
