import React, { useState } from 'react';
import { View, Pressable, GestureResponderEvent } from 'react-native';
import Svg, { Path, Ellipse, Line, Circle, Rect, G, Text as SvgText } from 'react-native-svg';
import { VIEW_W, VIEW_H, TORSO, HEAD, NECK, LIMBS, HANDS, FEET, pinColor } from './silhouette';
import type { Pin, Side } from './model';
import { C } from './theme';

function Silhouette() {
  const o = C.bodyLine, f = C.body;
  return <G>
    <Rect x={NECK.x} y={NECK.y} width={NECK.w} height={NECK.h} fill="none" stroke={o} strokeWidth={3} />
    <Path d={TORSO} fill="none" stroke={o} strokeWidth={3} />
    <Ellipse cx={HEAD.cx} cy={HEAD.cy} rx={HEAD.rx} ry={HEAD.ry} fill="none" stroke={o} strokeWidth={3} />
    {LIMBS.map(([x1, y1, x2, y2, w], i) => <Line key={'lo' + i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={o} strokeWidth={w + 3} strokeLinecap="round" />)}
    {HANDS.map((h, i) => <Circle key={'ho' + i} cx={h.cx} cy={h.cy} r={h.r + 1.5} fill={o} />)}
    {FEET.map((ft, i) => <Ellipse key={'fo' + i} cx={ft.cx} cy={ft.cy} rx={ft.rx + 1.5} ry={ft.ry + 1.5} fill={o} />)}
    <Rect x={NECK.x} y={NECK.y} width={NECK.w} height={NECK.h} fill={f} />
    <Path d={TORSO} fill={f} />
    <Ellipse cx={HEAD.cx} cy={HEAD.cy} rx={HEAD.rx} ry={HEAD.ry} fill={f} />
    {LIMBS.map(([x1, y1, x2, y2, w], i) => <Line key={'lf' + i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={f} strokeWidth={w} strokeLinecap="round" />)}
    {HANDS.map((h, i) => <Circle key={'hf' + i} cx={h.cx} cy={h.cy} r={h.r} fill={f} />)}
    {FEET.map((ft, i) => <Ellipse key={'ff' + i} cx={ft.cx} cy={ft.cy} rx={ft.rx} ry={ft.ry} fill={f} />)}
  </G>;
}

// Shows one side of the body with its pins. With onTap, any tap on the figure reports
// where it landed (in body coordinates); tapping near an existing pin selects it instead.
export default function Body({ side, pins, selectedId, onTap, onSelect, maxWidth = 260, faint = false }: {
  side: Side; pins: Pin[]; selectedId?: string; maxWidth?: number; faint?: boolean;
  onTap?: (x: number, y: number) => void; onSelect?: (id: string) => void;
}) {
  const [w, setW] = useState(0);
  const shown = pins.filter(p => p.side === side);
  const handle = (e: GestureResponderEvent) => {
    if (!w || !onTap) return;
    const scale = VIEW_W / w;
    const ne = e.nativeEvent as any; // iOS gives locationX/Y; the web build gives offsetX/Y
    const lx = Number.isFinite(ne.locationX) ? ne.locationX : ne.offsetX, ly = Number.isFinite(ne.locationY) ? ne.locationY : ne.offsetY;
    if (!Number.isFinite(lx) || !Number.isFinite(ly)) return;
    const x = lx * scale, y = ly * scale;
    const near = shown.find(p => Math.hypot(p.x - x, p.y - y) < 16);
    if (near) onSelect?.(near.id); else onTap(Math.max(0, Math.min(VIEW_W, x)), Math.max(0, Math.min(VIEW_H, y)));
  };
  const art = <Svg width="100%" height="100%" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} pointerEvents="none">
    <Silhouette />
    {shown.map(p => {
      const col = pinColor(p.level), sel = p.id === selectedId;
      return <G key={p.id}>
        <Circle cx={p.x} cy={p.y} r={faint ? 13 : 17} fill={col} opacity={faint ? 0.18 : 0.22} />
        <Circle cx={p.x} cy={p.y} r={faint ? 5 : 9} fill={col} opacity={faint ? 0.75 : 1} stroke={sel ? '#fff' : 'none'} strokeWidth={2} />
        {!faint && <SvgText x={p.x} y={p.y + 3.5} fontSize={10} fontWeight="bold" fill="#160b10" textAnchor="middle">{p.level}</SvgText>}
      </G>;
    })}
  </Svg>;
  return <View style={{ width: '100%', maxWidth, alignSelf: 'center' }} onLayout={e => setW(e.nativeEvent.layout.width)}>
    <View style={{ width: '100%', aspectRatio: VIEW_W / VIEW_H }}>
      {onTap ? <Pressable style={{ flex: 1 }} onPress={handle} accessibilityLabel={`${side} of body, tap to place a pain pin`}>{art}</Pressable> : art}
    </View>
  </View>;
}
