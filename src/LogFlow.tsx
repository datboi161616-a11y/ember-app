import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import Body from './Body';
import {
  Log, Pin, Side, FEELINGS, BLEEDING, COLORS, TEXTURES, PIN_FEELS, HAPPENINGS, isBleeding, describePin, uid,
} from './model';
import { pinColor } from './silhouette';
import { C, mono } from './theme';

type Step = 'feel' | 'bleed' | 'color' | 'texture' | 'body' | 'pain' | 'context' | 'note' | 'review';
const toggle = (xs: string[], v: string) => (xs.includes(v) ? xs.filter(x => x !== v) : [...xs, v]);

export function Chip({ label, on, onPress, wide = false, swatch }: { label: string; on: boolean; onPress: () => void; wide?: boolean; swatch?: string }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
    style={[s.chip, wide && s.chipWide, on && s.chipOn]}>
    {swatch !== undefined && <View style={[s.swatch, { backgroundColor: swatch || 'transparent', borderStyle: swatch ? 'solid' : 'dashed' }]} />}
    <Text style={[s.chipText, on && s.chipTextOn, wide && { fontSize: 17 }]}>{label}</Text>
  </Pressable>;
}

export default function LogFlow({ initial, onSave, onClose }: { initial: Log; onSave: (l: Log) => void; onClose: () => void }) {
  const [log, setLog] = useState<Log>(initial);
  const [i, setI] = useState(0);
  const [side, setSide] = useState<Side>('front');
  const [sel, setSel] = useState<string | undefined>();
  const patch = (p: Partial<Log>) => setLog(l => ({ ...l, ...p }));

  const steps = useMemo<Step[]>(() => ['feel', 'bleed', ...(isBleeding(log.bleeding) ? ['color', 'texture'] as Step[] : []),
    'body', 'pain', 'context', 'note', 'review'], [log.bleeding]);
  const step = steps[Math.min(i, steps.length - 1)];
  const go = (d: number) => {
    const n = Math.max(0, Math.min(steps.length - 1, i + d));
    if (steps[n] === 'pain' && log.pain === 0 && log.pins.length) patch({ pain: Math.max(...log.pins.map(p => p.level)) });
    setI(n);
  };
  const selPin = log.pins.find(p => p.id === sel);
  const setPin = (id: string, p: Partial<Pin>) => patch({ pins: log.pins.map(x => (x.id === id ? { ...x, ...p } : x)) });

  const title = (t: string, sub?: string) => <>
    <Text style={s.q}>{t}</Text>{sub ? <Text style={s.sub}>{sub}</Text> : null}
  </>;

  let body: React.ReactNode = null;
  if (step === 'feel') body = <>
    {title("What's going on right now?", 'Tap everything that fits.')}
    {FEELINGS.map(g => <View key={g.group} style={{ marginTop: 18 }}>
      <Text style={s.group}>{g.group.toUpperCase()}</Text>
      <View style={s.wrap}>{g.items.map(v => <Chip key={v} label={v} on={log.feelings.includes(v)} onPress={() => patch({ feelings: toggle(log.feelings, v) })} />)}</View>
    </View>)}
    <TextInput value={log.other} onChangeText={other => patch({ other })} placeholder="Something else…" placeholderTextColor={C.faint} style={s.input} />
  </>;
  if (step === 'bleed') body = <>
    {title('Any bleeding?', 'Cramping with no blood is worth logging too. Pick "None".')}
    <View style={{ marginTop: 18, gap: 10 }}>{BLEEDING.map(v => <Chip key={v} wide label={v} on={log.bleeding === v}
      onPress={() => { patch({ bleeding: v, ...(isBleeding(v) ? {} : { color: '', texture: [] }) }); }} />)}</View>
  </>;
  if (step === 'color') body = <>
    {title('What colour is it?')}
    <View style={[s.wrap, { marginTop: 18 }]}>{COLORS.map(c => <Chip key={c.name} label={c.name} swatch={c.hex} on={log.color === c.name}
      onPress={() => patch({ color: log.color === c.name ? '' : c.name })} />)}</View>
  </>;
  if (step === 'texture') body = <>
    {title('What does it look like?', 'Pick any that fit.')}
    <View style={{ marginTop: 18, gap: 10 }}>{TEXTURES.map(v => <Chip key={v} wide label={v} on={log.texture.includes(v)} onPress={() => patch({ texture: toggle(log.texture, v) })} />)}</View>
  </>;
  if (step === 'body') body = <>
    {title('Where do you feel it?', 'Tap anywhere on the body to drop a pin. Tap a pin to change it. Nothing hurts? Tap Next.')}
    <View style={s.seg}>{(['front', 'back'] as Side[]).map(v => <Pressable key={v} onPress={() => { setSide(v); setSel(undefined); }} style={[s.segItem, side === v && s.segOn]}>
      <Text style={[s.segText, side === v && { color: C.text }]}>{v === 'front' ? 'Front' : 'Back'}{log.pins.some(p => p.side === v) ? ` · ${log.pins.filter(p => p.side === v).length}` : ''}</Text>
    </Pressable>)}</View>
    <Body side={side} pins={log.pins} selectedId={sel} maxWidth={selPin ? 190 : 250} onSelect={setSel}
      onTap={(x, y) => { const p: Pin = { id: uid(), side, x, y, level: 5, feel: [] }; patch({ pins: [...log.pins, p] }); setSel(p.id); }} />
    {selPin && <View style={s.pinCard}>
      <View style={s.between}>
        <Text style={s.pinTitle}>{describePin(selPin)}</Text>
        <Pressable onPress={() => { patch({ pins: log.pins.filter(p => p.id !== selPin.id) }); setSel(undefined); }}><Text style={s.remove}>Remove</Text></Pressable>
      </View>
      <Text style={s.group}>HOW BAD · {selPin.level}/10</Text>
      <View style={s.levels}>{Array.from({ length: 10 }, (_, k) => k + 1).map(n => <Pressable key={n} onPress={() => setPin(selPin.id, { level: n })}
        style={[s.level, { borderColor: n === selPin.level ? pinColor(n) : C.line, backgroundColor: n === selPin.level ? pinColor(n) : C.card2 }]}>
        <Text style={{ color: n === selPin.level ? '#160b10' : C.muted, fontWeight: '700' }}>{n}</Text>
      </Pressable>)}</View>
      <Text style={[s.group, { marginTop: 12 }]}>FEELS LIKE (OPTIONAL)</Text>
      <View style={s.wrap}>{PIN_FEELS.map(v => <Chip key={v} label={v} on={selPin.feel.includes(v)} onPress={() => setPin(selPin.id, { feel: toggle(selPin.feel, v) })} />)}</View>
      <Pressable onPress={() => setSel(undefined)} style={s.done}><Text style={s.doneText}>Done with this spot</Text></Pressable>
    </View>}
  </>;
  if (step === 'pain') body = <>
    {title('Overall, how bad is it right now?')}
    <Text style={[s.big, { color: log.pain ? pinColor(log.pain) : C.muted }]}>{log.pain}<Text style={s.bigOf}>/10</Text></Text>
    <Text style={s.sub}>{log.pain === 0 ? 'No pain' : log.pain < 4 ? 'Mild' : log.pain < 7 ? 'Moderate' : log.pain < 9 ? 'Severe' : 'Worst it gets'}</Text>
    <View style={[s.levels, { marginTop: 18 }]}>{Array.from({ length: 11 }, (_, n) => <Pressable key={n} onPress={() => patch({ pain: n })}
      style={[s.levelBig, { backgroundColor: n === log.pain ? (n ? pinColor(n) : C.text) : C.card2, borderColor: n === log.pain ? 'transparent' : C.line }]}>
      <Text style={{ color: n === log.pain ? '#160b10' : C.muted, fontWeight: '800', fontSize: 18 }}>{n}</Text>
    </Pressable>)}</View>
  </>;
  if (step === 'context') body = <>
    {title('Anything going on?', 'Things that might have helped or set it off.')}
    <View style={[s.wrap, { marginTop: 18 }]}>{HAPPENINGS.map(v => <Chip key={v} label={v} on={log.happenings.includes(v)} onPress={() => patch({ happenings: toggle(log.happenings, v) })} />)}</View>
    {log.happenings.includes('Took medicine') && <>
      <TextInput value={log.meds} onChangeText={meds => patch({ meds })} placeholder="What and how much? e.g. Ibuprofen 400mg" placeholderTextColor={C.faint} style={s.input} />
      <Text style={[s.group, { marginTop: 14 }]}>DID IT HELP?</Text>
      <View style={s.wrap}>{['Yes', 'A bit', 'No', 'Too soon to tell'].map(v => <Chip key={v} label={v} on={log.helped === v} onPress={() => patch({ helped: log.helped === v ? '' : v })} />)}</View>
    </>}
  </>;
  if (step === 'note') body = <>
    {title('Anything else to remember?', 'Optional.')}
    <TextInput value={log.note} onChangeText={note => patch({ note })} multiline placeholder="Type here…" placeholderTextColor={C.faint} style={[s.input, { minHeight: 140, textAlignVertical: 'top' }]} />
  </>;
  if (step === 'review') {
    const row = (k: string, v: string, jump: Step) => <Pressable key={k} onPress={() => setI(steps.indexOf(jump))} style={s.reviewRow}>
      <Text style={s.group}>{k.toUpperCase()}</Text><Text style={s.reviewVal}>{v || '—'}</Text>
    </Pressable>;
    body = <>
      {title('Look right?', 'Tap anything to change it.')}
      <View style={{ marginTop: 14 }}>
        {row('Feeling', [...log.feelings, log.other].filter(Boolean).join(', '), 'feel')}
        {row('Bleeding', [log.bleeding, log.color, ...log.texture].filter(Boolean).join(' · '), 'bleed')}
        {row('Pain spots', log.pins.map(p => `${describePin(p)} ${p.level}/10`).join('\n'), 'body')}
        {row('Overall pain', `${log.pain}/10`, 'pain')}
        {row('Going on', [...log.happenings, log.meds && `${log.meds}${log.helped ? ` (helped: ${log.helped})` : ''}`].filter(Boolean).join(', '), 'context')}
        {row('Note', log.note, 'note')}
      </View>
    </>;
  }

  const last = step === 'review';
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.top}>
      <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close without saving"><Text style={s.close}>✕</Text></Pressable>
      <View style={s.track}><View style={[s.fill, { width: `${((i + 1) / steps.length) * 100}%` }]} /></View>
      <Text style={s.count}>{i + 1}/{steps.length}</Text>
    </View>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">{body}</ScrollView>
    <View style={s.bottom}>
      {i > 0 ? <Pressable onPress={() => go(-1)} style={s.back}><Text style={s.backText}>Back</Text></Pressable> : <View style={{ flex: 1 }} />}
      <Pressable onPress={() => (last ? onSave({ ...log, at: initial.at }) : go(1))} style={s.next}>
        <Text style={s.nextText}>{last ? 'Save log' : 'Next'}</Text>
      </Pressable>
    </View>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 },
  close: { color: C.muted, fontSize: 20 },
  track: { flex: 1, height: 4, backgroundColor: C.line, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: C.accent },
  count: { color: C.muted, fontFamily: mono, fontSize: 12 },
  content: { padding: 22, paddingBottom: 30, width: '100%', maxWidth: 640, alignSelf: 'center' },
  q: { color: C.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.8, marginTop: 8 },
  sub: { color: C.muted, fontSize: 15, marginTop: 8, lineHeight: 21 },
  group: { color: C.faint, fontFamily: mono, fontSize: 11, letterSpacing: 1.5, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 15, borderRadius: 23, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  chipWide: { minHeight: 58, borderRadius: 16, paddingHorizontal: 18 },
  chipOn: { backgroundColor: C.accentDim, borderColor: C.accent },
  chipText: { color: C.muted, fontSize: 15, fontWeight: '600' },
  chipTextOn: { color: C.text },
  swatch: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: C.faint },
  input: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 14, color: C.text, padding: 14, fontSize: 16, marginTop: 18 },
  seg: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 12, padding: 4, marginTop: 16, marginBottom: 10, alignSelf: 'center' },
  segItem: { paddingVertical: 9, paddingHorizontal: 26, borderRadius: 9 },
  segOn: { backgroundColor: C.card2 },
  segText: { color: C.muted, fontWeight: '700' },
  pinCard: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 18, padding: 16, marginTop: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  pinTitle: { color: C.text, fontSize: 18, fontWeight: '700', flex: 1 },
  remove: { color: C.accent, fontWeight: '600' },
  levels: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  level: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  levelBig: { width: 54, height: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  done: { marginTop: 14, alignSelf: 'flex-start' },
  doneText: { color: C.violet, fontWeight: '700' },
  big: { fontSize: 84, fontWeight: '900', marginTop: 16, letterSpacing: -3 },
  bigOf: { fontSize: 26, color: C.faint, fontWeight: '700' },
  reviewRow: { borderBottomWidth: 1, borderColor: C.line, paddingVertical: 12 },
  reviewVal: { color: C.text, fontSize: 16, lineHeight: 22 },
  bottom: { flexDirection: 'row', gap: 10, padding: 16, borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg },
  back: { flex: 1, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card },
  backText: { color: C.muted, fontSize: 17, fontWeight: '700' },
  next: { flex: 2, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent },
  nextText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
