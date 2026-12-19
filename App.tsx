import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, View, Text, Pressable, ScrollView, StyleSheet, Alert, Platform, ActivityIndicator, TextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import * as DocumentPicker from 'expo-document-picker';
import * as Notifications from 'expo-notifications';
import LogFlow, { Chip } from './src/LogFlow';
import Body from './src/Body';
import {
  Log, HormoneResult, Settings, defaultSettings, newLog, dayOf, localDate, addDays, worst, isBleeding, describePin,
  timeLabel, sortTimes, csv, parseBackup, merge, validLog, validHormone, HORMONES, uid,
} from './src/model';
import { reportHtml } from './src/report';
import { askPermission, planReminders } from './src/reminders';
import { pinColor } from './src/silhouette';
import { C, mono } from './src/theme';

const K = { logs: 'ember-logs', hormones: 'ember-hormones', settings: 'ember-settings' };
const BIRTH_CONTROL = ['None', 'Pill', 'Hormonal IUD', 'Copper IUD', 'Implant', 'Shot', 'Ring / patch', 'Other'];
type Tab = 'home' | 'history' | 'settings';
type Overlay = { kind: 'log'; log: Log } | { kind: 'detail'; id: string } | { kind: 'hormone' } | null;

const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const dayTitle = (d: string) => d === localDate() ? 'Today' : d === addDays(localDate(), -1) ? 'Yesterday'
  : new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

export default function App() {
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [logs, setLogs] = useState<Log[]>([]);
  const [hormones, setHormones] = useState<HormoneResult[]>([]);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [tab, setTab] = useState<Tab>('home');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [toast, setToast] = useState('');
  const lastResponse = Platform.OS === 'web' ? null : Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(K.logs), AsyncStorage.getItem(K.hormones), AsyncStorage.getItem(K.settings)])
      .then(([l, h, st]) => {
        if (l) { const v = JSON.parse(l); if (!Array.isArray(v) || !v.every(validLog)) throw new Error('bad'); setLogs(v); }
        if (h) { const v = JSON.parse(h); if (!Array.isArray(v) || !v.every(validHormone)) throw new Error('bad'); setHormones(v); }
        if (st) setSettings({ ...defaultSettings, ...JSON.parse(st) });
      })
      .catch(() => setBroken(true))
      .finally(() => setReady(true));
  }, []);
  // Tapping a reminder opens a fresh log.
  useEffect(() => {
    const id = lastResponse?.notification.request.identifier;
    if (ready && id && handled.current !== id) { handled.current = id; setOverlay({ kind: 'log', log: newLog() }); }
  }, [ready, lastResponse]);
  useEffect(() => { if (ready) planReminders(settings.reminders, settings.times).catch(() => {}); }, [ready, settings.reminders, settings.times]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);

  const sorted = useMemo(() => [...logs].sort((a, b) => b.at.localeCompare(a.at)), [logs]);
  async function saveLogs(next: Log[]) { await AsyncStorage.setItem(K.logs, JSON.stringify(next)); setLogs(next); }
  async function saveHormones(next: HormoneResult[]) { await AsyncStorage.setItem(K.hormones, JSON.stringify(next)); setHormones(next); }
  async function saveSettings(next: Settings) { setSettings(next); await AsyncStorage.setItem(K.settings, JSON.stringify(next)); }

  async function shareText(name: string, data: string, mimeType: string, UTI: string) {
    if (Platform.OS === 'web') {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mimeType })); a.download = name; a.click(); return;
    }
    const f = new File(Paths.cache, name); f.write(data);
    await Sharing.shareAsync(f.uri, { mimeType, UTI });
  }
  async function report(days: number) {
    if (!logs.length) { Alert.alert('Nothing logged yet', 'Log a few check-ins first.'); return; }
    const to = localDate(), html = reportHtml(logs, hormones, addDays(to, -(days - 1)), to, settings.birthControl);
    try {
      if (Platform.OS === 'web') { window.open('')?.document.write(html); return; }
      const { uri } = await Print.printToFileAsync({ html, margins: { top: 34, bottom: 34, left: 28, right: 28 } });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    } catch { Alert.alert('Report failed', 'Please try again.'); }
  }
  async function importBackup() {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
      if (r.canceled) return;
      const raw = Platform.OS === 'web' ? await (await fetch(r.assets[0].uri)).text() : await new File(r.assets[0].uri).text();
      const b = parseBackup(raw);
      await saveLogs(merge(logs, b.logs)); await saveHormones(merge(hormones, b.hormones));
      setToast(`Imported ${b.logs.length} logs`);
    } catch { Alert.alert('Import failed', 'Choose an Ember backup file.'); }
  }
  function confirm(title: string, body: string, yes: () => void) {
    if (Platform.OS === 'web') { if (window.confirm(title)) yes(); return; }
    Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: yes }]);
  }

  if (!ready) return <View style={[s.safe, { justifyContent: 'center' }]}><ActivityIndicator color={C.accent} /></View>;
  if (broken) return <SafeAreaView style={s.safe}><View style={s.content}><Text style={s.h1}>Couldn't open your logs</Text>
    <Text style={s.p}>Nothing was overwritten. Close the app fully and open it again.</Text></View></SafeAreaView>;

  if (overlay?.kind === 'log') return <SafeAreaView style={s.safe}><StatusBar style="light" />
    <LogFlow initial={overlay.log} onClose={() => setOverlay(null)} onSave={async l => {
      try { await saveLogs(merge(logs, [l])); setOverlay(null); setToast('Logged'); }
      catch { Alert.alert('Could not save', 'Please try again.'); }
    }} />
  </SafeAreaView>;

  if (overlay?.kind === 'detail') {
    const l = logs.find(x => x.id === overlay.id);
    if (!l) return <SafeAreaView style={s.safe}><View style={s.topRow}><Pressable onPress={() => setOverlay(null)}><Text style={s.link}>‹ Back</Text></Pressable></View></SafeAreaView>;
    const line = (k: string, v: string) => v ? <View key={k} style={s.kv}><Text style={s.label}>{k.toUpperCase()}</Text><Text style={s.val}>{v}</Text></View> : null;
    return <SafeAreaView style={s.safe}><StatusBar style="light" />
      <View style={s.topRow}><Pressable onPress={() => setOverlay(null)} hitSlop={12}><Text style={s.link}>‹ Back</Text></Pressable>
        <Pressable onPress={() => setOverlay({ kind: 'log', log: l })}><Text style={s.link}>Edit</Text></Pressable></View>
      <ScrollView contentContainerStyle={s.content}>
        <Text style={s.label}>{dayTitle(dayOf(l)).toUpperCase()} · {clock(l.at)}</Text>
        <Text style={[s.h1, { color: pinColor(Math.max(1, worst(l))) }]}>{worst(l)}<Text style={s.of}>/10</Text></Text>
        {!!l.pins.length && <View style={s.bodies}>
          <View style={{ flex: 1 }}><Body side="front" pins={l.pins} maxWidth={150} /><Text style={s.caption}>Front</Text></View>
          <View style={{ flex: 1 }}><Body side="back" pins={l.pins} maxWidth={150} /><Text style={s.caption}>Back</Text></View>
        </View>}
        {line('Pain spots', l.pins.map(p => `${describePin(p)} · ${p.level}/10${p.feel.length ? ` · ${p.feel.join(', ').toLowerCase()}` : ''}`).join('\n'))}
        {line('Feeling', [...l.feelings, l.other].filter(Boolean).join(', '))}
        {line('Bleeding', [l.bleeding, l.color, ...l.texture].filter(Boolean).join(' · '))}
        {line('Going on', l.happenings.join(', '))}
        {line('Medicine', l.meds ? `${l.meds}${l.helped ? ` (helped: ${l.helped})` : ''}` : '')}
        {line('Note', l.note)}
        <Pressable style={s.danger} onPress={() => confirm('Delete this log?', 'This cannot be undone.', async () => {
          await saveLogs(logs.filter(x => x.id !== l.id)); setOverlay(null); setToast('Deleted');
        })}><Text style={s.dangerText}>Delete this log</Text></Pressable>
      </ScrollView>
    </SafeAreaView>;
  }

  if (overlay?.kind === 'hormone') return <SafeAreaView style={s.safe}><StatusBar style="light" />
    <HormoneForm onClose={() => setOverlay(null)} existing={hormones} onSave={async h => {
      try { await saveHormones(merge(hormones, [h])); setOverlay(null); setToast('Hormone result saved'); }
      catch { Alert.alert('Could not save', 'Please try again.'); }
    }} onDelete={async id => saveHormones(hormones.filter(x => x.id !== id))} />
  </SafeAreaView>;

  // ---------- tabs ----------
  const today = sorted.filter(l => dayOf(l) === localDate());
  const nextReminder = (() => {
    if (!settings.reminders || !settings.times.length) return null;
    const now = new Date().toTimeString().slice(0, 5);
    return settings.times.find(t => t > now) ?? settings.times[0];
  })();
  const week = Array.from({ length: 7 }, (_, i) => addDays(localDate(), i - 6));
  const logRow = (l: Log) => <Pressable key={l.id} onPress={() => setOverlay({ kind: 'detail', id: l.id })} style={s.row}>
    <View style={[s.dot, { backgroundColor: worst(l) ? pinColor(worst(l)) : C.line }]}><Text style={s.dotText}>{worst(l)}</Text></View>
    <View style={{ flex: 1 }}>
      <Text style={s.rowTitle}>{clock(l.at)}{isBleeding(l.bleeding) ? `  ·  ${l.bleeding.toLowerCase()} bleeding` : ''}</Text>
      <Text style={s.rowSub} numberOfLines={2}>{[...l.pins.map(describePin), ...l.feelings].join(', ') || 'No symptoms'}</Text>
    </View>
    <Text style={s.chev}>›</Text>
  </Pressable>;

  const home = <>
    <Text style={s.label}>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</Text>
    <Text style={s.h1}>How's your body?</Text>
    <Pressable onPress={() => setOverlay({ kind: 'log', log: newLog() })} style={s.cta} accessibilityRole="button">
      <Text style={s.ctaText}>Log how I feel</Text><Text style={s.ctaSub}>About a minute · one question at a time</Text>
    </Pressable>
    <View style={s.weekRow}>{week.map(d => {
      const dl = logs.filter(l => dayOf(l) === d); const w = dl.length ? Math.max(...dl.map(worst)) : -1;
      return <View key={d} style={s.weekDay}>
        <View style={[s.weekDot, w >= 0 && { backgroundColor: w ? pinColor(w) : C.card2, borderColor: 'transparent' }]}>
          {dl.some(l => isBleeding(l.bleeding)) && <View style={s.drop} />}
        </View>
        <Text style={[s.weekLbl, d === localDate() && { color: C.text }]}>{new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' })}</Text>
      </View>;
    })}</View>
    <Text style={[s.label, { marginTop: 26 }]}>TODAY · {today.length} LOG{today.length === 1 ? '' : 'S'}</Text>
    {today.length ? today.map(logRow) : <Text style={s.p}>Nothing logged yet today.</Text>}
    <Text style={s.hint}>{nextReminder ? `Next reminder ${timeLabel(nextReminder)}` : 'Reminders are off. Turn them on in Settings.'}</Text>
    <Pressable onPress={() => setOverlay({ kind: 'hormone' })} style={s.ghost}><Text style={s.ghostText}>+ Add a hormone test result</Text></Pressable>
  </>;

  const days = [...new Set(sorted.map(dayOf))];
  const recentPins = logs.filter(l => dayOf(l) >= addDays(localDate(), -29)).flatMap(l => l.pins);
  const history = <>
    <Text style={s.label}>EVERYTHING SO FAR</Text>
    <Text style={s.h1}>History</Text>
    {!!recentPins.length && <View style={s.card}>
      <Text style={s.label}>WHERE IT'S HURT · LAST 30 DAYS</Text>
      <View style={s.bodies}>
        <View style={{ flex: 1 }}><Body side="front" pins={recentPins} maxWidth={150} faint /><Text style={s.caption}>Front</Text></View>
        <View style={{ flex: 1 }}><Body side="back" pins={recentPins} maxWidth={150} faint /><Text style={s.caption}>Back</Text></View>
      </View>
    </View>}
    {!days.length && <Text style={s.p}>Your logs will show up here.</Text>}
    {days.map(d => <View key={d} style={{ marginTop: 18 }}>
      <Text style={s.label}>{dayTitle(d).toUpperCase()}</Text>
      {sorted.filter(l => dayOf(l) === d).map(logRow)}
    </View>)}
  </>;

  const settingsTab = <>
    <Text style={s.label}>YOUR WAY</Text>
    <Text style={s.h1}>Settings</Text>
    <View style={s.card}>
      <View style={s.between}><Text style={s.cardTitle}>Reminders</Text>
        <Pressable onPress={async () => {
          if (!settings.reminders && !(await askPermission())) { Alert.alert('Notifications are off', 'Allow notifications for Ember in iPhone Settings, then try again.'); return; }
          saveSettings({ ...settings, reminders: !settings.reminders });
        }} style={[s.switch, settings.reminders && s.switchOn]}><View style={[s.knob, settings.reminders && { alignSelf: 'flex-end', backgroundColor: '#fff' }]} /></Pressable>
      </View>
      <Text style={s.p}>Pick as many times a day as you want.</Text>
      <TimeList times={settings.times} onChange={times => saveSettings({ ...settings, times: sortTimes(times) })} />
      {Platform.OS === 'web' && <Text style={s.hint}>Reminders only fire in the iPhone app.</Text>}
    </View>
    <View style={s.card}>
      <Text style={s.cardTitle}>Doctor report</Text>
      <Text style={s.p}>A PDF with a body map of every pin, a summary, hormone results and every check-in.</Text>
      <View style={s.wrap}>{[30, 90, 180].map(n => <Chip key={n} label={`Last ${n} days`} on={false} onPress={() => report(n)} />)}</View>
    </View>
    <View style={s.card}>
      <Text style={s.cardTitle}>Birth control</Text>
      <Text style={s.p}>Shows on the report, since hormonal birth control changes bleeding and hormone levels.</Text>
      <View style={s.wrap}>{BIRTH_CONTROL.map(v => <Chip key={v} label={v} on={settings.birthControl === v} onPress={() => saveSettings({ ...settings, birthControl: settings.birthControl === v ? '' : v })} />)}</View>
    </View>
    <View style={s.card}>
      <Text style={s.cardTitle}>Your data</Text>
      <Text style={s.p}>Everything stays on this phone. No account, no server.</Text>
      <View style={s.wrap}>
        <Chip label="Export spreadsheet (CSV)" on={false} onPress={() => shareText('ember.csv', csv(logs), 'text/csv', 'public.comma-separated-values-text').catch(() => {})} />
        <Chip label="Save backup" on={false} onPress={() => shareText('ember-backup.json', JSON.stringify({ app: 'ember', logs, hormones }), 'application/json', 'public.json').catch(() => {})} />
        <Chip label="Restore backup" on={false} onPress={importBackup} />
      </View>
      <Pressable style={s.danger} onPress={() => confirm('Delete everything?', 'Save a backup first if you might want it. This cannot be undone.', async () => {
        await saveLogs([]); await saveHormones([]); setToast('All data deleted');
      })}><Text style={s.dangerText}>Delete all data</Text></Pressable>
    </View>
    <Text style={s.hint}>Ember 1.0 · a personal log, not a diagnosis.</Text>
  </>;

  return <SafeAreaView style={s.safe}>
    <StatusBar style="light" />
    <View style={s.brandRow}><Text style={s.brand}>EMBER</Text><View style={s.brandDot} /></View>
    <ScrollView contentContainerStyle={s.content}>
      {tab === 'home' && home}{tab === 'history' && history}{tab === 'settings' && settingsTab}
    </ScrollView>
    {!!toast && <View style={s.toast} pointerEvents="none"><Text style={s.toastText}>{toast}</Text></View>}
    <View style={s.nav}>{([['home', 'Log'], ['history', 'History'], ['settings', 'Settings']] as [Tab, string][]).map(([t, name]) =>
      <Pressable key={t} onPress={() => setTab(t)} style={s.navItem} accessibilityRole="tab" accessibilityState={{ selected: tab === t }}>
        <View style={[s.navBar, tab === t && { backgroundColor: C.accent }]} />
        <Text style={[s.navText, tab === t && { color: C.text }]}>{name.toUpperCase()}</Text>
      </Pressable>)}</View>
  </SafeAreaView>;
}

function TimeList({ times, onChange }: { times: string[]; onChange: (t: string[]) => void }) {
  const [h, setH] = useState(12), [m, setM] = useState(0);
  const step = (v: number, d: number, max: number) => (v + d + max) % max;
  return <View style={{ marginTop: 12 }}>
    {times.map(t => <View key={t} style={s.timeRow}>
      <Text style={s.time}>{timeLabel(t)}</Text>
      <Pressable onPress={() => onChange(times.filter(x => x !== t))} hitSlop={10}><Text style={s.link}>Remove</Text></Pressable>
    </View>)}
    <View style={[s.timeRow, { borderBottomWidth: 0 }]}>
      <View style={s.stepper}>
        <Pressable onPress={() => setH(step(h, -1, 24))} style={s.stepBtn}><Text style={s.stepTxt}>−</Text></Pressable>
        <Text style={s.time}>{timeLabel(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)}</Text>
        <Pressable onPress={() => setH(step(h, 1, 24))} style={s.stepBtn}><Text style={s.stepTxt}>+</Text></Pressable>
        <Pressable onPress={() => setM(step(m, 15, 60))} style={s.stepBtn}><Text style={[s.stepTxt, { fontSize: 13 }]}>+15m</Text></Pressable>
      </View>
      <Pressable onPress={() => onChange([...times, `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`])}><Text style={s.link}>+ Add</Text></Pressable>
    </View>
  </View>;
}

function HormoneForm({ onSave, onClose, onDelete, existing }: {
  onSave: (h: HormoneResult) => void; onClose: () => void; onDelete: (id: string) => void; existing: HormoneResult[];
}) {
  const [date, setDate] = useState(localDate());
  const [source, setSource] = useState('Urine monitor');
  const [vals, setVals] = useState<Record<string, string>>({});
  const parsed = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, parseFloat(v.replace(',', '.'))]).filter(([, n]) => Number.isFinite(n as number) && (n as number) >= 0));
  return <View style={{ flex: 1 }}>
    <View style={s.topRow}><Pressable onPress={onClose} hitSlop={12}><Text style={s.link}>‹ Back</Text></Pressable></View>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.label}>OPTIONAL</Text>
      <Text style={s.h1}>Hormone result</Text>
      <Text style={s.p}>Type in numbers from a urine monitor (Inito, Mira), a saliva test or a blood test. Leave blank what wasn't tested.</Text>
      <View style={[s.between, { marginTop: 16 }]}>
        <Pressable onPress={() => setDate(addDays(date, -1))} style={s.stepBtn}><Text style={s.stepTxt}>‹</Text></Pressable>
        <Text style={s.time}>{dayTitle(date)}</Text>
        <Pressable onPress={() => date < localDate() && setDate(addDays(date, 1))} style={s.stepBtn}><Text style={s.stepTxt}>›</Text></Pressable>
      </View>
      <View style={[s.wrap, { marginTop: 12 }]}>{['Urine monitor', 'Saliva test', 'Blood test'].map(v => <Chip key={v} label={v} on={source === v} onPress={() => setSource(v)} />)}</View>
      {HORMONES.map(x => <View key={x.key} style={s.timeRow}>
        <Text style={s.val}>{x.label} <Text style={s.hint}>{x.unit}</Text></Text>
        <TextInput keyboardType="decimal-pad" value={vals[x.key] ?? ''} onChangeText={t => setVals(v => ({ ...v, [x.key]: t }))} placeholder="—" placeholderTextColor={C.faint} style={s.num} />
      </View>)}
      <Pressable style={[s.cta, { opacity: Object.keys(parsed).length ? 1 : 0.4 }]} disabled={!Object.keys(parsed).length}
        onPress={() => onSave({ id: uid(), date, source, values: parsed as Record<string, number> })}><Text style={s.ctaText}>Save result</Text></Pressable>
      {!!existing.length && <Text style={[s.label, { marginTop: 24 }]}>SAVED</Text>}
      {[...existing].sort((a, b) => b.date.localeCompare(a.date)).map(r => <View key={r.id} style={s.timeRow}>
        <Text style={[s.val, { flex: 1 }]}>{dayTitle(r.date)} · {r.source}{'\n'}<Text style={s.hint}>{HORMONES.filter(x => r.values[x.key] !== undefined).map(x => `${x.label.split(' ')[0]} ${r.values[x.key]}`).join('  ')}</Text></Text>
        <Pressable onPress={() => onDelete(r.id)} hitSlop={10}><Text style={s.link}>Delete</Text></Pressable>
      </View>)}
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  content: { padding: 22, paddingBottom: 40, width: '100%', maxWidth: 640, alignSelf: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22, paddingTop: 8, paddingBottom: 4 },
  brand: { color: C.text, fontFamily: mono, fontSize: 15, fontWeight: '700', letterSpacing: 6 },
  brandDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent, shadowColor: C.accent, shadowOpacity: 0.9, shadowRadius: 6 },
  label: { color: C.faint, fontFamily: mono, fontSize: 11, letterSpacing: 1.6, marginTop: 6, marginBottom: 6 },
  h1: { color: C.text, fontSize: 34, fontWeight: '900', letterSpacing: -1.2, marginBottom: 6 },
  of: { fontSize: 18, color: C.faint },
  p: { color: C.muted, fontSize: 15, lineHeight: 21, marginTop: 4 },
  hint: { color: C.faint, fontSize: 12, marginTop: 12 },
  link: { color: C.violet, fontWeight: '700', fontSize: 15 },
  cta: { backgroundColor: C.accent, borderRadius: 22, paddingVertical: 24, paddingHorizontal: 22, marginTop: 18, shadowColor: C.accent, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } },
  ctaText: { color: '#fff', fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  ctaSub: { color: '#ffd5de', fontSize: 13, marginTop: 4 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22, backgroundColor: C.card, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: C.line },
  weekDay: { alignItems: 'center', gap: 6 },
  weekDot: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: C.line, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'flex-end' },
  drop: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#8e1225', borderWidth: 1.5, borderColor: C.bg, marginBottom: -4 },
  weekLbl: { color: C.faint, fontFamily: mono, fontSize: 11 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, padding: 14, marginTop: 8, borderWidth: 1, borderColor: C.line },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: '#160b10', fontWeight: '900' },
  rowTitle: { color: C.text, fontWeight: '700', fontSize: 15 },
  rowSub: { color: C.muted, fontSize: 13, marginTop: 2 },
  chev: { color: C.faint, fontSize: 24 },
  ghost: { borderWidth: 1, borderColor: C.line, borderStyle: 'dashed', borderRadius: 16, padding: 16, marginTop: 22, alignItems: 'center' },
  ghostText: { color: C.muted, fontWeight: '600' },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 18, marginTop: 16, borderWidth: 1, borderColor: C.line },
  cardTitle: { color: C.text, fontSize: 18, fontWeight: '800' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  bodies: { flexDirection: 'row', gap: 10, marginTop: 10 },
  caption: { color: C.faint, fontFamily: mono, fontSize: 11, textAlign: 'center', marginTop: 4 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 12 },
  kv: { borderBottomWidth: 1, borderColor: C.line, paddingVertical: 12 },
  val: { color: C.text, fontSize: 16, lineHeight: 22 },
  danger: { marginTop: 22, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.accentDim, alignItems: 'center' },
  dangerText: { color: C.accent, fontWeight: '700' },
  switch: { width: 52, height: 30, borderRadius: 15, backgroundColor: C.card2, padding: 3, borderWidth: 1, borderColor: C.line },
  switchOn: { backgroundColor: C.accent, borderColor: C.accent },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: C.faint },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line, gap: 10 },
  time: { color: C.text, fontSize: 18, fontWeight: '700', fontFamily: mono, minWidth: 84, textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: { minWidth: 38, height: 38, borderRadius: 10, backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  stepTxt: { color: C.text, fontSize: 18, fontWeight: '700' },
  num: { backgroundColor: C.card2, color: C.text, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, width: 96, textAlign: 'right', fontSize: 16 },
  toast: { position: 'absolute', bottom: 96, alignSelf: 'center', backgroundColor: C.card2, borderColor: C.line, borderWidth: 1, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 10 },
  toastText: { color: C.text, fontWeight: '700' },
  nav: { flexDirection: 'row', borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg },
  navItem: { flex: 1, alignItems: 'center', paddingBottom: 14 },
  navBar: { height: 2, width: 28, backgroundColor: 'transparent', marginBottom: 12 },
  navText: { color: C.faint, fontFamily: mono, fontSize: 11, letterSpacing: 1.5 },
});
