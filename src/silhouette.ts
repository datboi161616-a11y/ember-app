// One body outline shared by the app (react-native-svg) and the PDF report (plain SVG).
// Coordinates live in a 200 x 440 box. The body has no zones: pins go anywhere.
export const VIEW_W = 200;
export const VIEW_H = 440;

export const TORSO =
  'M74,78 Q100,71 126,78 Q148,83 150,102 L145,150 Q135,174 133,192 Q141,216 145,240 ' +
  'Q147,262 131,272 L100,277 L69,272 Q53,262 55,240 Q59,216 67,192 Q65,174 55,150 L50,102 Q52,83 74,78 Z';
export const HEAD = { cx: 100, cy: 37, rx: 22, ry: 27 };
export const NECK = { x: 90, y: 58, w: 20, h: 22 };
// Limbs are thick round-capped lines: [x1, y1, x2, y2, width]
export const LIMBS: [number, number, number, number, number][] = [
  [57, 94, 42, 160, 19], [42, 160, 33, 250, 15], // her right arm on the front view
  [143, 94, 158, 160, 19], [158, 160, 167, 250, 15],
  [83, 262, 80, 345, 32], [80, 345, 82, 418, 22],
  [117, 262, 120, 345, 32], [120, 345, 118, 418, 22],
];
export const HANDS = [{ cx: 32, cy: 262, r: 9 }, { cx: 168, cy: 262, r: 9 }];
export const FEET = [{ cx: 82, cy: 427, rx: 13, ry: 7 }, { cx: 118, cy: 427, rx: 13, ry: 7 }];

// Pin colour by intensity: amber (1) to hot red (10).
export function pinColor(level: number) {
  const t = Math.max(0, Math.min(1, (level - 1) / 9));
  const stops = [[255, 207, 90], [255, 122, 61], [255, 45, 85]];
  const [a, b, u] = t < 0.5 ? [stops[0], stops[1], t * 2] : [stops[1], stops[2], (t - 0.5) * 2];
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * u));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function silhouetteSvg(fill: string, outline: string) {
  const outlinePass = [
    `<rect x="${NECK.x}" y="${NECK.y}" width="${NECK.w}" height="${NECK.h}" fill="none" stroke="${outline}" stroke-width="3"/>`,
    `<path d="${TORSO}" fill="none" stroke="${outline}" stroke-width="3"/>`,
    `<ellipse cx="${HEAD.cx}" cy="${HEAD.cy}" rx="${HEAD.rx}" ry="${HEAD.ry}" fill="none" stroke="${outline}" stroke-width="3"/>`,
    ...LIMBS.map(([x1, y1, x2, y2, w]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${outline}" stroke-width="${w + 3}" stroke-linecap="round"/>`),
    ...HANDS.map(h => `<circle cx="${h.cx}" cy="${h.cy}" r="${h.r + 1.5}" fill="${outline}"/>`),
    ...FEET.map(f => `<ellipse cx="${f.cx}" cy="${f.cy}" rx="${f.rx + 1.5}" ry="${f.ry + 1.5}" fill="${outline}"/>`),
  ];
  const fillPass = [
    `<rect x="${NECK.x}" y="${NECK.y}" width="${NECK.w}" height="${NECK.h}" fill="${fill}"/>`,
    `<path d="${TORSO}" fill="${fill}"/>`,
    `<ellipse cx="${HEAD.cx}" cy="${HEAD.cy}" rx="${HEAD.rx}" ry="${HEAD.ry}" fill="${fill}"/>`,
    ...LIMBS.map(([x1, y1, x2, y2, w]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>`),
    ...HANDS.map(h => `<circle cx="${h.cx}" cy="${h.cy}" r="${h.r}" fill="${fill}"/>`),
    ...FEET.map(f => `<ellipse cx="${f.cx}" cy="${f.cy}" rx="${f.rx}" ry="${f.ry}" fill="${fill}"/>`),
  ];
  return outlinePass.join('') + fillPass.join('');
}
