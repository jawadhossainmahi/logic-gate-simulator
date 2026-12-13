const PREFIXES: [number, string][] = [
  [1e9, 'G'],
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
  [1e-6, 'µ'],
  [1e-9, 'n'],
  [1e-12, 'p'],
];

/** 4700 -> "4.7 kΩ" */
export function si(value: number | null | undefined, unit = '', digits = 3): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (!Number.isFinite(value)) return value > 0 ? 'OL' : '-OL';
  if (value === 0) return `0 ${unit}`.trim();
  const abs = Math.abs(value);
  for (const [f, p] of PREFIXES) {
    if (abs >= f * 0.9995) {
      const v = value / f;
      return `${parseFloat(v.toPrecision(digits))} ${p}${unit}`.trim();
    }
  }
  return `${value.toExponential(2)} ${unit}`.trim();
}

export const logicName = (l: number | undefined) => (l === 0 ? '0' : l === 1 ? '1' : l === 2 ? 'X' : l === 3 ? 'Z' : '—');
