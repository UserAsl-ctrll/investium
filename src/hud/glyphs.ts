import type { FormationName, UnitType } from '../sim/types';

/** Vector symbols on a 24×24 grid, shared by the canvas overlay, the radar and the DOM panels. */
export const UNIT_GLYPH: Record<UnitType, string> = {
  patrol: 'M4 16 12 8 20 16',
  frigate: 'M4 14 12 6 20 14M12 6V20',
  submarine: 'M3 15A4 4 0 0 1 7 11H17A4 4 0 0 1 17 19H7A4 4 0 0 1 3 15ZM10 11V6H14V11',
  railgun: 'M4 12 12 4 20 12M4 18H20',
  destroyer: 'M5 5H19V19H5Z',
  carrier: 'M4 9 12 2 20 9M4 15 12 8 20 15M12 14 17 19 12 24 7 19Z',
  tender: 'M12 4 19 12 12 20 5 12Z',
  freighter: 'M4 7H20V17H4ZM9 7V17M15 7V17',
  base: 'M12 4A8 8 0 1 1 11.99 4Z',
};
export const FORMATION_GLYPH: Record<FormationName, string> = {
  wedge: 'M4 5H13L20 12 13 19H4L10 12Z', box: 'M5 5H19V19H5Z', diamond: 'M12 3 21 12 12 21 3 12Z', echelon: 'M8 5H22L16 19H2Z',
};
export const COMMAND_GLYPH = {
  move: 'M5 19 18 6M9 5H19V15', attack: 'M12 5A7 7 0 1 1 11.99 5ZM12 1V8M12 16V23M1 12H8M16 12H23',
  stop: 'M12 3A9 9 0 1 1 11.99 3ZM8 8 16 16M16 8 8 16', hold: 'M7 12V6M10.3 11V4M13.6 11V4.5M17 12V7M7 12C5 10 3.5 11 5 13.5L8 19C9 21 17 21.5 17 15V12',
  clear: 'M5 9V5H9M15 5H19V9M19 15V19H15M9 19H5V15',
  patrol: 'M12 3A9 9 0 1 1 11.99 3ZM9.5 17V7H13A3 3 0 0 1 13 13H9.5',
};
export const SUPPORT_GLYPH = {
  strike: 'M12 2V10M8 6 12 2 16 6M5 21 12 13 19 21M12 13V21', sweep: 'M12 21A9 9 0 1 1 21 12M12 12 19 5M12 16A4 4 0 1 1 16 12', repair: 'M9 3H15V9H21V15H15V21H9V15H3V9H9Z',
};
export const STAR = 'M12 3 14.8 9.2 21.5 9.9 16.5 14.4 17.9 21 12 17.6 6.1 21 7.5 14.4 2.5 9.9 9.2 9.2Z';
export const svg = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

const paths = new Map<string, Path2D>();
export function strokeGlyph(ctx: CanvasRenderingContext2D, d: string, x: number, y: number, size: number, color: string, width = 2): void {
  let p = paths.get(d);
  if (!p) paths.set(d, (p = new Path2D(d)));
  const k = size / 24;
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(k, k);
  ctx.lineWidth = width / k;
  ctx.strokeStyle = 'rgba(8,22,44,.55)'; ctx.lineWidth = (width + 2) / k; ctx.stroke(p);
  ctx.strokeStyle = color; ctx.lineWidth = width / k; ctx.stroke(p);
  ctx.restore();
}
