import React, { useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import Body from './Body';
import Icon, { Drop } from './Icon';
import {
  Log, Pin, Side, FINE, MAIN_SYMPTOMS, MORE_SYMPTOMS, BLEEDING, COLORS, TEXTURES, HAPPENINGS, isBleeding, describePin, uid,
} from './model';
import { pinColor } from './silhouette';
import { C } from './theme';

type Step = 'feel' | 'bleed' | 'color' | 'body' | 'pain' | 'context' | 'review';
const toggle = (xs: string[], v: string) => (xs.includes(v) ? xs.filter(x => x !== v) : [...xs, v]);
export const painWord = (n: number) => n === 0 ? 'No pain' : n < 4 ? 'Mild' : n < 7 ? 'Moderate' : n < 9 ? 'Severe' : 'Worst it gets';
const painLine = (n: number) => n === 0 ? 'Feeling good' : n < 4 ? 'Noticeable but manageable' : n < 7 ? 'Hard to ignore'
  : n < 9 ? 'Hard to focus on anything else' : "Can't do normal things";

export function Badge({ level, size = 36 }: { level: number; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: pinColor(Math.max(1, level)), alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: '#1a0c10', fontWeight: '700', fontSize: size > 40 ? 20 : 15 }}>{level}</Text>
  </View>;
}
export function FineBadge({ size = 36 }: { size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.good, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name="check" size={size / 2} color={C.goodInk} width={3} />
  </View>;
}
export function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
    style={[s.pill, on && { backgroundColor: C.tint, borderColor: C.accent }]}>
    <Text style={[s.pillText, on && { color: C.text }]}>{label}</Text>
  </Pressable>;
}
function Tile({ children, label, on, onPress, h = 78 }: { children: React.ReactNode; label: string; on: boolean; onPress: () => void; h?: number }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label}
    style={[s.tile, { height: h }, on && { backgroundColor: C.tint, borderColor: C.accent }]}>
    {on && <View style={s.tick}><Icon name="check" size={13} color="#fff" width={3} /></View>}
    {children}
    <Text style={s.tileText}>{label}</Text>
  </Pressable>;
}

function PainSlider({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const w = useRef(1);
  const set = (x: number) => onChange(Math.max(0, Math.min(10, Math.round((x / w.current) * 10))));
  return <View>
    <View onLayout={e => { w.current = e.nativeEvent.layout.width; }} style={{ height: 48, justifyContent: 'center' }}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
      onResponderGrant={e => set(e.nativeEvent.locationX)} onResponderMove={e => set(e.nativeEvent.locationX)}
      accessibilityRole="adjustable" accessibilityLabel="Overall pain" accessibilityValue={{ min: 0, max: 10, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => onChange(Math.max(0, Math.min(10, value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))))}>
      <View pointerEvents="none" style={{ height: 8 }}>
        <Svg width="100%" height={8}><Defs><LinearGradient id="pg" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#4fc3a1" /><Stop offset="0.35" stopColor="#ffcf5a" /><Stop offset="0.65" stopColor="#ff7a3d" /><Stop offset="1" stopColor="#ff2d55" />
        </LinearGradient></Defs><Rect x={0} y={0} width="100%" height={8} rx={4} fill="url(#pg)" /></Svg>
      </View>
      <View pointerEvents="none" style={[s.knob, { left: `${value * 10}%` }]} />
    </View>
    <View style={s.between}><Text style={s.small}>No pain</Text><Text style={s.small}>Worst possible</Text></View>
  </View>;
}

export default function LogFlow({ initial, onSave, onClose }: { initial: Log; onSave: (l: Log) => void; onClose: () => void }) {
  const [log, setLog] = useState<Log>(initial);
  const [i, setI] = useState(0);
  const [side, setSide] = useState<Side>('front');
  const [sel, setSel] = useState<string | undefined>();
  const [more, setMore] = useState(() => initial.feelings.some(f => MORE_SYMPTOMS.includes(f)) || !!initial.other);
  const patch = (p: Partial<Log>) => setLog(l => ({ ...l, ...p }));
  const fine = log.feelings.includes(FINE);

  const steps = useMemo<Step[]>(() => [
    'feel', 'bleed', ...(isBleeding(log.bleeding) ? ['color'] as Step[] : []),
    ...(fine ? [] : ['body', 'pain', 'context'] as Step[]), 'review',
  ], [log.bleeding, fine]);
  const step = steps[Math.min(i, steps.length - 1)];
  const go = (d: number) => {
    const n = Math.max(0, Math.min(steps.length - 1, i + d));
    if (steps[n] === 'pain' && log.pain === 0 && log.pins.length) patch({ pain: Math.max(...log.pins.map(p => p.level)) });
    setI(n);
  };
  const pickSymptom = (v: string) => patch({ feelings: toggle(log.feelings.filter(f => f !== FINE), v) });
  const pickFine = () => patch(fine ? { feelings: [] } : { feelings: [FINE], pins: [], pain: 0, other: '' });
  const selPin = log.pins.find(p => p.id === sel);
  const setPin = (id: string, p: Partial<Pin>) => patch({ pins: log.pins.map(x => (x.id === id ? { ...x, ...p } : x)) });
  const title = (t: string, sub?: string) => <View style={{ marginBottom: 20 }}>
    <Text style={s.q}>{t}</Text>{sub ? <Text style={s.sub}>{sub}</Text> : null}
  </View>;

  let body: React.ReactNode = null;
  if (step === 'feel') body = <>
    {title('How do you feel?', 'Select all that apply.')}
    <Pressable onPress={pickFine} accessibilityRole="button" accessibilityState={{ selected: fine }}
      style={[s.fine, fine && { borderColor: C.good, backgroundColor: '#15302a' }]}>
      <FineBadge size={32} /><Text style={s.fineText}>I feel fine</Text><Text style={s.small}>No symptoms</Text>
    </Pressable>
    <View style={s.grid}>{MAIN_SYMPTOMS.map(m => <View key={m.name} style={s.half}>
      <Tile label={m.name} on={log.feelings.includes(m.name)} onPress={() => pickSymptom(m.name)}>
        <Icon name={m.icon} size={24} color={log.feelings.includes(m.name) ? C.accent : C.t2} />
      </Tile></View>)}</View>
    {more ? <View style={{ marginTop: 18 }}>
      <Text style={s.section}>More symptoms</Text>
      <View style={s.wrap}>{MORE_SYMPTOMS.map(v => <Pill key={v} label={v} on={log.feelings.includes(v)} onPress={() => pickSymptom(v)} />)}</View>
      <TextInput value={log.other} onChangeText={other => patch({ other, ...(other ? { feelings: log.feelings.filter(f => f !== FINE) } : {}) })}
        placeholder="Something else" placeholderTextColor={C.t3} style={s.input} />
    </View> : <Pressable onPress={() => setMore(true)} style={s.link}><Text style={s.linkText}>More symptoms</Text></Pressable>}
  </>;
  if (step === 'bleed') body = <>
    {title('Any bleeding?', 'Pick None if you have cramps but no blood.')}
    <View style={s.grid}>{BLEEDING.map((v, k) => <View key={v} style={s.third}>
      <Tile label={v} h={104} on={log.bleeding === v} onPress={() => patch({ bleeding: v, ...(isBleeding(v) ? {} : { color: '', texture: [] }) })}>
        <Drop level={k} />
      </Tile></View>)}</View>
  </>;
  if (step === 'color') body = <>
    {title('What does it look like?')}
    <Text style={s.section}>Colour</Text>
    <View style={s.grid}>{COLORS.map(c => {
      const on = log.color === c.name;
      return <Pressable key={c.name} style={s.third} onPress={() => patch({ color: on ? '' : c.name })} accessibilityRole="button" accessibilityState={{ selected: on }}>
        <View style={s.swatchWrap}>
          <View style={[s.swatchRing, on && { borderColor: C.accent }]}>
            <View style={[s.swatch, c.hex ? { backgroundColor: c.hex } : { borderWidth: 2, borderColor: C.t3, borderStyle: 'dashed' }]} />
          </View>
          <Text style={[s.swatchText, on && { color: C.text, fontWeight: '600' }]}>{c.name}</Text>
        </View>
      </Pressable>;
    })}</View>
    <Text style={[s.section, { marginTop: 22 }]}>Texture</Text>
    <View style={s.seg}>{TEXTURES.map(v => <Pressable key={v} onPress={() => patch({ texture: log.texture[0] === v ? [] : [v] })}
      style={[s.segItem, log.texture[0] === v && { backgroundColor: C.s2 }]} accessibilityRole="button" accessibilityState={{ selected: log.texture[0] === v }}>
      <Text style={[s.segText, log.texture[0] === v && { color: C.text, fontWeight: '600' }]}>{v}</Text>
    </Pressable>)}</View>
  </>;
  if (step === 'body') body = <>
    {title('Where does it hurt?', 'Tap the body to add a spot.')}
    <View style={[s.seg, { alignSelf: 'center', width: 200, marginBottom: 10 }]}>{(['front', 'back'] as Side[]).map(v =>
      <Pressable key={v} onPress={() => { setSide(v); setSel(undefined); }} style={[s.segItem, side === v && { backgroundColor: C.s2 }]}>
        <Text style={[s.segText, side === v && { color: C.text, fontWeight: '600' }]}>{v === 'front' ? 'Front' : 'Back'}</Text>
      </Pressable>)}</View>
    <Body side={side} pins={log.pins} selectedId={sel} maxWidth={selPin ? 150 : 190} onSelect={setSel}
      onTap={(x, y) => { const p: Pin = { id: uid(), side, x, y, level: 5, feel: [] }; patch({ pins: [...log.pins, p] }); setSel(p.id); }} />
    {selPin ? <View style={s.card}>
      <View style={s.between}>
        <Text style={s.cardTitle}>{describePin(selPin)}</Text>
        <Pressable accessibilityLabel="Remove spot" hitSlop={10} onPress={() => { patch({ pins: log.pins.filter(p => p.id !== selPin.id) }); setSel(undefined); }}>
          <Icon name="trash" size={20} color={C.t2} />
        </Pressable>
      </View>
      <Text style={[s.small, { fontSize: 14, marginTop: 2, marginBottom: 12 }]}>How bad? <Text style={{ color: pinColor(selPin.level), fontWeight: '600' }}>{selPin.level} of 10</Text></Text>
      <View style={{ flexDirection: 'row', gap: 4 }}>{Array.from({ length: 10 }, (_, k) => k + 1).map(n => <Pressable key={n} onPress={() => setPin(selPin.id, { level: n })}
        accessibilityLabel={`${n} out of 10`} style={[s.lvl, n === selPin.level && { backgroundColor: pinColor(n) }]}>
        <Text style={{ color: n === selPin.level ? '#1a0c10' : C.t2, fontWeight: '600', fontSize: 15 }}>{n}</Text>
      </Pressable>)}</View>
    </View> : <Text style={[s.small, { textAlign: 'center', marginTop: 14, fontSize: 14 }]}>
      {log.pins.length ? 'Tap a spot to change it.' : 'Nothing hurts? Just continue.'}</Text>}
  </>;
  if (step === 'pain') body = <>
    {title('How bad is it overall?')}
    <View style={{ alignItems: 'center', marginTop: 24 }}>
      <Text style={[s.big, { color: log.pain ? pinColor(log.pain) : C.good }]}>{log.pain}</Text>
      <Text style={s.painWord}>{painWord(log.pain)}</Text>
      <Text style={[s.small, { fontSize: 15, marginTop: 4 }]}>{painLine(log.pain)}</Text>
    </View>
    <View style={{ marginTop: 40 }}><PainSlider value={log.pain} onChange={pain => patch({ pain })} /></View>
  </>;
  if (step === 'context') body = <>
    {title('Anything going on?', 'Things that might have helped or set it off.')}
    <View style={s.wrap}>{HAPPENINGS.map(v => <Pill key={v} label={v} on={log.happenings.includes(v)} onPress={() => patch({ happenings: toggle(log.happenings, v) })} />)}</View>
    {log.happenings.includes('Took medicine') && <View style={{ marginTop: 18 }}>
      <TextInput value={log.meds} onChangeText={meds => patch({ meds })} placeholder="What and how much?" placeholderTextColor={C.t3} style={s.input} />
      <Text style={[s.section, { marginTop: 18 }]}>Did it help?</Text>
      <View style={s.seg}>{['Yes', 'A bit', 'No'].map(v => <Pressable key={v} onPress={() => patch({ helped: log.helped === v ? '' : v })}
        style={[s.segItem, log.helped === v && { backgroundColor: C.s2 }]}>
        <Text style={[s.segText, log.helped === v && { color: C.text, fontWeight: '600' }]}>{v}</Text>
      </Pressable>)}</View>
    </View>}
  </>;
  if (step === 'review') {
    const rows: [string, string, string, string, Step][] = [
      ['cramps', '#7a4dd8', 'Symptoms', fine ? 'Feeling fine' : [...log.feelings, log.other].filter(Boolean).join(', ') || 'None', 'feel'],
      ['drop', '#c42a45', 'Bleeding', [log.bleeding || 'Not answered', log.color, ...log.texture].filter(Boolean).join(' · '), 'bleed'],
    ];
    if (!fine) {
      rows.push(['pin', '#e0622a', 'Pain spots', log.pins.map(p => `${describePin(p)} ${p.level}`).join(', ') || 'None', 'body']);
      rows.push(['pill', '#2f8f6e', 'Going on', [...log.happenings, log.meds && `${log.meds}${log.helped ? ` · helped: ${log.helped.toLowerCase()}` : ''}`].filter(Boolean).join(', ') || 'Nothing', 'context']);
    }
    body = <>
      {title('Review')}
      <View style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 0, marginBottom: 14 }]}>
        {fine ? <FineBadge size={52} /> : <Badge level={log.pain} size={52} />}
        <View><Text style={s.cardTitle}>{fine ? 'Feeling fine' : `Overall pain ${log.pain}`}</Text>
          <Text style={s.small}>{new Date(initial.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</Text></View>
      </View>
      <View style={s.group}>{rows.map(([icon, bg, k, v, jump], n) => <Pressable key={k} onPress={() => setI(steps.indexOf(jump))} style={s.row}>
        <View style={[s.sq, { backgroundColor: bg }]}><Icon name={icon} size={17} color="#fff" /></View>
        <View style={[s.rowBody, n === rows.length - 1 && { borderBottomWidth: 0 }]}>
          <Text style={s.rowTitle}>{k}</Text><Text style={s.rowSub} numberOfLines={2}>{v}</Text>
        </View>
        <Icon name="chev" size={18} color={C.t3} />
      </Pressable>)}
      </View>
      <Text style={[s.section, { marginTop: 20 }]}>Anything else?</Text>
      <TextInput value={log.note} onChangeText={note => patch({ note })} accessibilityLabel="Notes"
        placeholder="Something we didn't ask about? Describe it here." placeholderTextColor={C.t3}
        multiline style={s.notes} />
    </>;
  }

  const last = step === 'review';
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.top}>
      <Pressable onPress={() => (i ? go(-1) : onClose())} style={s.iconBtn} accessibilityLabel={i ? 'Back' : 'Close'}>
        <Icon name={i ? 'back' : 'x'} size={24} color={C.text} />
      </Pressable>
      <View style={s.bars}>{steps.map((_, k) => <View key={k} style={[s.bar, k <= i && { backgroundColor: C.accent }]} />)}</View>
      <Pressable onPress={onClose} style={s.iconBtn} accessibilityLabel="Close without saving"><Icon name="x" size={22} color={C.t2} /></Pressable>
    </View>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">{body}</ScrollView>
    <View style={s.bottom}>
      <Pressable onPress={() => (last ? onSave({ ...log, at: initial.at }) : go(1))} style={s.cta} accessibilityRole="button">
        <Text style={s.ctaText}>{last ? 'Save' : 'Continue'}</Text>
      </Pressable>
    </View>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingTop: 6 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  bars: { flex: 1, flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: C.sep },
  content: { padding: 22, paddingTop: 14, paddingBottom: 30, width: '100%', maxWidth: 560, alignSelf: 'center' },
  q: { color: C.text, fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.5 },
  sub: { color: C.t2, fontSize: 16, marginTop: 6 },
  small: { color: C.t2, fontSize: 13 },
  section: { color: C.t2, fontSize: 13, fontWeight: '600', marginBottom: 10, marginLeft: 2 },
  fine: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 60, paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.s1, borderWidth: 1.5, borderColor: 'transparent', marginBottom: 10 },
  fineText: { flex: 1, color: C.text, fontSize: 16, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  half: { width: '50%', padding: 5 },
  third: { width: '33.333%', padding: 5 },
  tile: { borderRadius: 18, backgroundColor: C.s1, borderWidth: 1.5, borderColor: 'transparent', padding: 14, justifyContent: 'space-between' },
  tileText: { color: C.text, fontSize: 15, fontWeight: '600' },
  tick: { position: 'absolute', top: 10, right: 10, width: 22, height: 22, borderRadius: 11, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: C.s1, borderWidth: 1.5, borderColor: 'transparent', justifyContent: 'center' },
  pillText: { color: C.t2, fontSize: 15, fontWeight: '500' },
  link: { alignItems: 'center', paddingVertical: 14 },
  linkText: { color: C.accent, fontSize: 16, fontWeight: '600' },
  notes: { backgroundColor: C.s1, borderRadius: 16, color: C.text, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, fontSize: 16, lineHeight: 22, minHeight: 110, textAlignVertical: 'top' },
  input: { backgroundColor: C.s1, borderRadius: 14, color: C.text, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, marginTop: 12 },
  swatchWrap: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  swatchRing: { width: 66, height: 66, borderRadius: 33, borderWidth: 2.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 54, height: 54, borderRadius: 27 },
  swatchText: { color: C.t2, fontSize: 14 },
  seg: { flexDirection: 'row', backgroundColor: C.s1, borderRadius: 13, padding: 4 },
  segItem: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segText: { color: C.t2, fontSize: 15, fontWeight: '500' },
  card: { backgroundColor: C.s1, borderRadius: 20, padding: 16, marginTop: 12 },
  cardTitle: { color: C.text, fontSize: 17, fontWeight: '600', flexShrink: 1 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lvl: { flex: 1, height: 42, borderRadius: 10, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  big: { fontSize: 112, lineHeight: 120, fontWeight: '700', letterSpacing: -4 },
  painWord: { color: C.text, fontSize: 20, fontWeight: '600', marginTop: 4 },
  knob: { position: 'absolute', top: 8, width: 32, height: 32, marginLeft: -16, borderRadius: 16, backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  group: { backgroundColor: C.s1, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60 },
  rowBody: { flex: 1, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.sep },
  rowTitle: { color: C.text, fontSize: 16, fontWeight: '500' },
  rowSub: { color: C.t2, fontSize: 14, marginTop: 2 },
  sq: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  bottom: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12 },
  cta: { height: 54, borderRadius: 16, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: '#fff', fontSize: 17, fontWeight: '600' },
});
