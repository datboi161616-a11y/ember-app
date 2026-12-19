import React from 'react';
import Svg, { Path, Rect, Circle, Defs, ClipPath } from 'react-native-svg';

type Part = ['p', string] | ['r', number, number, number, number, number] | ['c', number, number, number];
const I: Record<string, Part[]> = {
  home: [['p', 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z']],
  calendar: [['r', 3, 5, 18, 16, 3], ['p', 'M3 10h18M8 3v4M16 3v4']],
  gear: [['c', 12, 12, 3], ['p', 'M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1']],
  chev: [['p', 'M9 6l6 6-6 6']], back: [['p', 'M15 6l-6 6 6 6']], x: [['p', 'M6 6l12 12M18 6L6 18']],
  check: [['p', 'M5 12l5 5 9-10']], plus: [['p', 'M12 5v14M5 12h14']],
  cramps: [['p', 'M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0']], bloat: [['c', 12, 13, 7], ['p', 'M12 3v3M8.5 13h7']],
  fatigue: [['r', 3, 8, 16, 9, 2], ['p', 'M21 11v3M6 11v3']], nausea: [['p', 'M4 9c3-3 6 3 9 0s5-3 7 0M4 15c3-3 6 3 9 0s5-3 7 0']],
  head: [['c', 12, 13, 7], ['p', 'M12 2v3M5.5 4.5l2 2M18.5 4.5l-2 2']], spine: [['p', 'M12 3v18M9 6h6M9 10h6M9 14h6M9 18h6']],
  bowel: [['p', 'M7 7c0-2 2-3 5-3s5 1 5 3-2 3-5 3-5 1-5 3 2 3 5 3 5 1 5 3-2 2-5 2']],
  pee: [['p', 'M12 4c2.5 3 4 5.2 4 7.5a4 4 0 0 1-8 0C8 9.2 9.5 7 12 4z'], ['p', 'M8 20h8']],
  bell: [['p', 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z'], ['p', 'M10 20a2 2 0 0 0 4 0']],
  file: [['p', 'M7 3h7l5 5v13H7z'], ['p', 'M14 3v5h5']], share: [['p', 'M12 3v12M7 8l5-5 5 5M5 14v6h14v-6']],
  pill: [['p', 'M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7z'], ['p', 'M7 10l7 7']],
  flask: [['p', 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3']],
  trash: [['p', 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3']],
  note: [['p', 'M5 4h14v16H5z'], ['p', 'M8 9h8M8 13h8M8 17h5']],
  pin: [['p', 'M12 21s-6-6.2-6-11a6 6 0 0 1 12 0c0 4.8-6 11-6 11z'], ['c', 12, 10, 2]],
  drop: [['p', 'M12 3c3.5 4.5 6 7.8 6 11a6 6 0 0 1-12 0c0-3.2 2.5-6.5 6-11z']],
  more: [['c', 6, 12, 1], ['c', 12, 12, 1], ['c', 18, 12, 1]],
};
export type IconName = keyof typeof I;

export default function Icon({ name, size = 22, color = '#fff', width = 2 }: { name: string; size?: number; color?: string; width?: number }) {
  const parts = I[name] ?? [];
  const common = { stroke: color, strokeWidth: width, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
    {parts.map((p, i) => p[0] === 'p' ? <Path key={i} d={p[1]} {...common} />
      : p[0] === 'r' ? <Rect key={i} x={p[1]} y={p[2]} width={p[3]} height={p[4]} rx={p[5]} {...common} />
      : <Circle key={i} cx={p[1]} cy={p[2]} r={p[3]} {...common} />)}
  </Svg>;
}

// Blood-drop icon that fills up with heaviness (0 = outline only, 5 = full).
export function Drop({ level, size = 30 }: { level: number; size?: number }) {
  const d = 'M12 3c3.5 4.5 6 7.8 6 11a6 6 0 0 1-12 0c0-3.2 2.5-6.5 6-11z';
  const h = [0, 4, 7, 10, 13, 18][level] ?? 0;
  const col = level ? '#e3243b' : '#8e8e99';
  const id = `drop${level}`;
  return <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
    <Defs><ClipPath id={id}><Path d={d} /></ClipPath></Defs>
    {level > 0 && <Rect x={0} y={21 - h} width={24} height={h + 3} fill={col} clipPath={`url(#${id})`} />}
    <Path d={d} fill="none" stroke={col} strokeWidth={2} strokeLinejoin="round" />
  </Svg>;
}
