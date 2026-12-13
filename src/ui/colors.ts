export const LOGIC_COLORS = {
  high: '#22c55e',
  low: '#3f5a4a',
  x: '#ef4444',
  z: '#3b82f6',
  none: '#64748b',
};

const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
function mix(c1: [number, number, number], c2: [number, number, number], t: number) {
  t = Math.max(0, Math.min(1, t));
  return `rgb(${lerp(c1[0], c2[0], t)},${lerp(c1[1], c2[1], t)},${lerp(c1[2], c2[2], t)})`;
}

const GREY: [number, number, number] = [100, 116, 139];
const POS: [number, number, number] = [250, 204, 21]; // amber for positive voltage
const NEG: [number, number, number] = [217, 70, 239]; // magenta for negative voltage

/** colour of a net: analog nets by voltage, digital nets by logic level */
export function netColor(logic: number | undefined, volt: number | undefined): string {
  if (logic === undefined) return LOGIC_COLORS.none;
  if (volt !== undefined && !Number.isNaN(volt)) {
    if (volt >= 0) return mix(GREY, POS, volt / 5);
    return mix(GREY, NEG, -volt / 5);
  }
  if (logic === 1) return LOGIC_COLORS.high;
  if (logic === 0) return LOGIC_COLORS.low;
  if (logic === 2) return LOGIC_COLORS.x;
  return LOGIC_COLORS.z;
}

export const LED_COLORS: Record<string, string> = {
  red: '#ff3b3b',
  green: '#22ff66',
  blue: '#3b82ff',
  yellow: '#ffe14d',
  white: '#f8fafc',
  orange: '#ff9a1f',
};
