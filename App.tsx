import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, View, Text, Pressable, ScrollView, StyleSheet, Alert, Platform, ActivityIndicator, TextInput, Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import * as DocumentPicker from 'expo-document-picker';
import * as Notifications from 'expo-notifications';
import LogFlow, { Badge, FineBadge, Pill } from './src/LogFlow';
import Body from './src/Body';
import Icon from './src/Icon';
import {
  Log, HormoneResult, Settings, defaultSettings, newLog, dayOf, localDate, addDays, worst, isBleeding, isFine, describePin,
  timeLabel, sortTimes, csv, parseBackup, merge, validLog, validHormone, HORMONES, FINE, uid,
} from './src/model';
import { reportHtml } from './src/report';
import { askPermission, planReminders } from './src/reminders';
import { pinColor } from './src/silhouette';
import { C } from './src/theme';

const K = { logs: 'ember-logs', hormones: 'ember-hormones', settings: 'ember-settings' };
const BIRTH_CONTROL = ['None', 'Pill', 'Hormonal IUD', 'Copper IUD', 'Implant', 'Shot', 'Ring / patch', 'Other'];
type Tab = 'today' | 'history' | 'settings';
type SheetOption = { label: string; onPress: () => void; danger?: boolean; on?: boolean };
type Overlay = { kind: 'log'; log: Log } | { kind: 'detail'; id: string } | { kind: 'hormone' } | null;

const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const dayTitle = (d: string) => d === localDate() ? 'Today' : d === addDays(localDate(), -1) ? 'Yesterday'
  : new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
const summary = (l: Log) => isFine(l) ? 'Feeling fine'
  : [...l.feelings, ...l.pins.map(describePin)].slice(0, 3).join(', ').toLowerCase().replace(/^./, c => c.toUpperCase()) || 'No symptoms';

export default function App() {
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [logs, setLogs] = useState<Log[]>([]);
  const [hormones, setHormones] = useState<HormoneResult[]>([]);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [tab, setTab] = useState<Tab>('today');
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [sheet, setSheet] = useState<{ title: string; options: SheetOption[] } | null>(null);
  const [toast, setToast] = useState('');
  const [picked, setPicked] = useState(localDate());
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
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
  useEffect(() => { // tapping a reminder opens a fresh log
    const id = lastResponse?.notification.request.identifier;
    if (ready && id && handled.current !== id) { handled.current = id; setOverlay({ kind: 'log', log: newLog() }); }
  }, [ready, lastResponse]);
  useEffect(() => { if (ready) planReminders(settings.reminders, settings.times).catch(() => {}); }, [ready, settings.reminders, settings.times]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2400); return () => clearTimeout(t); }, [toast]);

  const sorted = useMemo(() => [...logs].sort((a, b) => b.at.localeCompare(a.at)), [logs]);
  const byDay = useMemo(() => { const m = new Map<string, Log[]>(); for (const l of sorted) m.set(dayOf(l), [...(m.get(dayOf(l)) ?? []), l]); return m; }, [sorted]);
  async function saveLogs(next: Log[]) { await AsyncStorage.setItem(K.logs, JSON.stringify(next)); setLogs(next); }
  async function saveHormones(next: HormoneResult[]) { await AsyncStorage.setItem(K.hormones, JSON.stringify(next)); setHormones(next); }
  async function saveSettings(next: Settings) { setSettings(next); await AsyncStorage.setItem(K.settings, JSON.stringify(next)); }

  async function logFine() {
    try { await saveLogs([...logs, { ...newLog(), feelings: [FINE], bleeding: 'None' }]); setToast('Logged: feeling fine'); }
    catch { Alert.alert('Could not save', 'Please try again.'); }
  }
  async function shareText(name: string, data: string, mimeType: string, UTI: string) {
    if (Platform.OS === 'web') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mimeType })); a.download = name; a.click(); return; }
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
      setToast(`Restored ${b.logs.length} logs`);
    } catch { Alert.alert('Restore failed', 'Choose an Ember backup file.'); }
  }
  function confirm(title: string, body: string, yes: () => void) {
    if (Platform.OS === 'web') { if (window.confirm(title)) yes(); return; }
    Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: yes }]);
  }

  if (!ready) return <View style={[s.safe, { justifyContent: 'center' }]}><ActivityIndicator color={C.accent} /></View>;
  if (broken) return <SafeAreaView style={s.safe}><View style={s.page}><Text style={s.h1}>Couldn't open your logs</Text>
    <Text style={s.p}>Nothing was overwritten. Close the app fully and open it again.</Text></View></SafeAreaView>;

  // ---------- full-screen flows ----------
  if (overlay?.kind === 'log') return <SafeAreaView style={s.safe}><StatusBar style="light" />
    <LogFlow initial={overlay.log} onClose={() => setOverlay(null)} onSave={async l => {
      try { await saveLogs(merge(logs, [l])); setOverlay(null); setToast('Saved'); }
      catch { Alert.alert('Could not save', 'Please try again.'); }
    }} />
  </SafeAreaView>;

  if (overlay?.kind === 'detail') {
    const l = logs.find(x => x.id === overlay.id);
    const rows: [string, string][] = l ? ([
      ['Symptoms', isFine(l) ? 'Feeling fine' : [...l.feelings, l.other].filter(Boolean).join(', ')],
      ['Bleeding', [l.bleeding, l.color, ...l.texture].filter(Boolean).join(' · ')],
      ['Pain spots', l.pins.map(p => `${describePin(p)} · ${p.level}/10`).join('\n')],
      ['Going on', [...l.happenings, l.meds && `${l.meds}${l.helped ? ` (helped: ${l.helped.toLowerCase()})` : ''}`].filter(Boolean).join(', ')],
      ['Note', l.note],
    ] as [string, string][]).filter(([, v]) => v) : [];
    return <SafeAreaView style={s.safe}><StatusBar style="light" />
      <View style={s.navRow}>
        <Pressable onPress={() => setOverlay(null)} style={s.navBtn}><Icon name="back" size={24} color={C.accent} /><Text style={s.navText}>Back</Text></Pressable>
        {l && <Pressable onPress={() => setOverlay({ kind: 'log', log: l })} style={s.navBtn}><Text style={s.navText}>Edit</Text></Pressable>}
      </View>
      {l && <ScrollView contentContainerStyle={s.page}>
        <View style={s.heroRow}>{isFine(l) ? <FineBadge size={56} /> : <Badge level={worst(l)} size={56} />}
          <View><Text style={s.h2}>{isFine(l) ? 'Feeling fine' : `Pain ${worst(l)} of 10`}</Text><Text style={s.p}>{dayTitle(dayOf(l))} at {clock(l.at)}</Text></View></View>
        {!!l.pins.length && <View style={[s.card, { flexDirection: 'row', marginTop: 16 }]}>
          <View style={{ flex: 1 }}><Body side="front" pins={l.pins} maxWidth={130} /><Text style={s.caption}>Front</Text></View>
          <View style={{ flex: 1 }}><Body side="back" pins={l.pins} maxWidth={130} /><Text style={s.caption}>Back</Text></View>
        </View>}
        {!!rows.length && <View style={[s.group, { marginTop: 16 }]}>{rows.map(([k, v], n) => <View key={k} style={[s.kv, n === rows.length - 1 && { borderBottomWidth: 0 }]}>
          <Text style={s.label}>{k}</Text><Text style={s.val}>{v}</Text></View>)}</View>}
        <Pressable style={[s.group, s.dangerRow]} onPress={() => confirm('Delete this log?', 'This cannot be undone.', async () => {
          await saveLogs(logs.filter(x => x.id !== l.id)); setOverlay(null); setToast('Deleted');
        })}><Text style={s.dangerText}>Delete log</Text></Pressable>
      </ScrollView>}
    </SafeAreaView>;
  }

  if (overlay?.kind === 'hormone') return <SafeAreaView style={s.safe}><StatusBar style="light" />
    <HormoneForm onClose={() => setOverlay(null)} existing={hormones} onSave={async h => {
      try { await saveHormones(merge(hormones, [h])); setToast('Result saved'); } catch { Alert.alert('Could not save', 'Please try again.'); }
    }} onDelete={id => { saveHormones(hormones.filter(x => x.id !== id)).catch(() => {}); }} />
  </SafeAreaView>;

  // ---------- tabs ----------
  const logRows = (list: Log[]) => <View style={s.group}>{list.map((l, n) => <Pressable key={l.id} onPress={() => setOverlay({ kind: 'detail', id: l.id })} style={s.row}>
    {isFine(l) ? <FineBadge /> : <Badge level={worst(l)} />}
    <View style={[s.rowBody, n === list.length - 1 && { borderBottomWidth: 0 }]}>
      <Text style={s.rowTitle}>{clock(l.at)}{isBleeding(l.bleeding) ? `  ·  ${l.bleeding.toLowerCase()} bleeding` : ''}</Text>
      <Text style={s.rowSub} numberOfLines={1}>{summary(l)}</Text>
    </View>
    <Icon name="chev" size={18} color={C.t3} />
  </Pressable>)}</View>;
  const dayWorst = (d: string) => { const l = byDay.get(d); return l ? Math.max(...l.map(worst)) : -1; };

  const today = (() => {
    const list = byDay.get(localDate()) ?? [];
    const week = Array.from({ length: 7 }, (_, k) => addDays(localDate(), k - 6));
    return <>
      <Text style={s.eyebrow}>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
      <Text style={s.h1}>Today</Text>
      <View style={s.week}>{week.map(d => {
        const w = dayWorst(d), isToday = d === localDate();
        return <Pressable key={d} style={s.weekDay} onPress={() => { setPicked(d); setTab('history'); }} accessibilityLabel={dayTitle(d)}>
          <Text style={s.weekLbl}>{new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' })}</Text>
          <View style={[s.weekNum, isToday ? { backgroundColor: C.accent, borderColor: C.accent } : { borderColor: w > 0 ? pinColor(w) : w === 0 ? C.good : C.sep }]}>
            <Text style={[s.weekNumText, isToday && { color: '#fff' }]}>{Number(d.slice(8))}</Text>
          </View>
        </Pressable>;
      })}</View>
      <View style={[s.card, { padding: 22, marginTop: 24 }]}>
        <Text style={s.h3}>How are you feeling?</Text>
        <Text style={[s.p, { marginBottom: 18 }]}>Log what's going on, or one tap if you feel fine.</Text>
        <Pressable style={s.cta} onPress={() => setOverlay({ kind: 'log', log: newLog() })} accessibilityRole="button">
          <Icon name="plus" size={20} color="#fff" width={2.5} /><Text style={s.ctaText}>Log symptoms</Text>
        </Pressable>
        <Pressable style={s.ghost} onPress={logFine} accessibilityRole="button">
          <Icon name="check" size={20} color={C.good} width={2.5} /><Text style={[s.ctaText, { color: C.text }]}>I feel fine</Text>
        </Pressable>
      </View>
      <Text style={s.section}>{list.length ? 'Logged today' : 'Nothing logged yet today'}</Text>
      {!!list.length && logRows(list)}
    </>;
  })();

  const history = (() => {
    const y = month.getFullYear(), m = month.getMonth();
    const cells: (string | null)[] = [...Array(new Date(y, m, 1).getDay()).fill(null),
      ...Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, k) => localDate(new Date(y, m, k + 1)))];
    const list = byDay.get(picked) ?? [];
    return <>
      <Text style={s.h1}>History</Text>
      <View style={[s.card, { paddingHorizontal: 10, marginTop: 16 }]}>
        <View style={[s.between, { paddingHorizontal: 6, marginBottom: 10 }]}>
          <Pressable style={s.iconBtn} onPress={() => setMonth(new Date(y, m - 1, 1))} accessibilityLabel="Previous month"><Icon name="back" size={20} color={C.t2} /></Pressable>
          <Text style={s.h3}>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
          <Pressable style={s.iconBtn} onPress={() => setMonth(new Date(y, m + 1, 1))} accessibilityLabel="Next month"><Icon name="chev" size={20} color={C.t2} /></Pressable>
        </View>
        <View style={s.cal}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, k) => <Text key={'h' + k} style={s.calHead}>{d}</Text>)}
          {cells.map((d, k) => {
            if (!d) return <View key={k} style={s.calCell} />;
            const w = dayWorst(d), bleed = (byDay.get(d) ?? []).some(l => isBleeding(l.bleeding)), future = d > localDate();
            const bg = w > 0 ? pinColor(w) : w === 0 ? C.good : 'transparent';
            return <Pressable key={k} style={s.calCell} disabled={future} onPress={() => setPicked(d)} accessibilityLabel={`${d}${w >= 0 ? `, worst pain ${w}` : ''}${bleed ? ', bleeding' : ''}`}>
              <View style={[s.calDay, { backgroundColor: bg }, d === picked && s.calPicked]}>
                <Text style={{ color: w >= 0 ? '#1a0c10' : future ? C.t3 : C.text, fontWeight: '600', fontSize: 15 }}>{Number(d.slice(8))}</Text>
              </View>
              {bleed && <View style={s.calDrop} />}
            </Pressable>;
          })}
        </View>
        <View style={s.legend}>
          <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: C.good }]} /><Text style={s.small}>Fine</Text></View>
          <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: pinColor(6) }]} /><Text style={s.small}>Pain</Text></View>
          <View style={s.legendItem}><View style={[s.legendDot, { backgroundColor: C.blood, width: 6, height: 6 }]} /><Text style={s.small}>Bleeding</Text></View>
        </View>
      </View>
      <Text style={s.section}>{dayTitle(picked)}</Text>
      {list.length ? logRows(list) : <Text style={[s.p, { marginLeft: 4 }]}>Nothing logged this day.</Text>}
    </>;
  })();

  const srow = (icon: string, bg: string, title: string, opts: { value?: string; onPress?: () => void; right?: React.ReactNode; last?: boolean; chev?: boolean } = {}) =>
    <Pressable key={title} style={s.row} onPress={opts.onPress} disabled={!opts.onPress} accessibilityRole="button">
      {icon ? <View style={[s.sq, { backgroundColor: bg }]}><Icon name={icon} size={17} color="#fff" /></View> : <View style={{ width: 32 }} />}
      <View style={[s.rowBody, s.between, { minHeight: 52 }, opts.last && { borderBottomWidth: 0 }]}>
        <Text style={s.rowTitle}>{title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {opts.value ? <Text style={s.rowSub}>{opts.value}</Text> : null}{opts.right}
          {opts.chev !== false && opts.onPress ? <Icon name="chev" size={18} color={C.t3} /> : null}
        </View>
      </View>
    </Pressable>;
  const settingsTab = <>
    <Text style={s.h1}>Settings</Text>
    <Text style={s.section}>Reminders</Text>
    <View style={s.group}>
      {srow('bell', '#d9467a', 'Reminders', {
        chev: false, onPress: async () => {
          if (!settings.reminders && !(await askPermission())) { Alert.alert('Notifications are off', 'Allow notifications for Ember in iPhone Settings, then try again.'); return; }
          saveSettings({ ...settings, reminders: !settings.reminders });
        }, right: <View style={[s.switch, settings.reminders && { backgroundColor: C.accent, alignItems: 'flex-end' }]}><View style={s.switchKnob} /></View>,
      })}
      {settings.times.map(t => srow('', '', timeLabel(t), {
        chev: false, value: 'Daily', onPress: () => setSheet({ title: timeLabel(t), options: [{ label: 'Remove this reminder', danger: true, onPress: () => { saveSettings({ ...settings, times: settings.times.filter(x => x !== t) }); } }] }),
      }))}
      <TimeAdder onAdd={t => { saveSettings({ ...settings, times: sortTimes([...settings.times, t]) }); }} />
    </View>
    <Text style={s.section}>Health</Text>
    <View style={s.group}>
      {srow('pill', '#2f8f6e', 'Birth control', {
        value: settings.birthControl || 'Not set', onPress: () => setSheet({
          title: 'Birth control', options: BIRTH_CONTROL.map(v => ({ label: v, on: settings.birthControl === v, onPress: () => { saveSettings({ ...settings, birthControl: v }); } })),
        }),
      })}
      {srow('flask', '#7a4dd8', 'Hormone results', { value: hormones.length ? String(hormones.length) : '', onPress: () => setOverlay({ kind: 'hormone' }), last: true })}
    </View>
    <Text style={s.section}>Your data</Text>
    <View style={s.group}>
      {srow('file', '#3b7be0', 'Doctor report (PDF)', { onPress: () => setSheet({ title: 'Doctor report', options: [30, 90, 180].map(n => ({ label: `Last ${n} days`, onPress: () => { report(n); } })) }) })}
      {srow('share', '#5a5a66', 'Export & backup', {
        last: true, onPress: () => setSheet({
          title: 'Export & backup', options: [
            { label: 'Export spreadsheet (CSV)', onPress: () => { shareText('ember.csv', csv(logs), 'text/csv', 'public.comma-separated-values-text').catch(() => {}); } },
            { label: 'Save a backup', onPress: () => { shareText('ember-backup.json', JSON.stringify({ app: 'ember', logs, hormones }), 'application/json', 'public.json').catch(() => {}); } },
            { label: 'Restore a backup', onPress: () => { importBackup(); } },
            { label: 'Delete all data', danger: true, onPress: () => confirm('Delete everything?', 'Save a backup first if you might want it. This cannot be undone.', async () => { await saveLogs([]); await saveHormones([]); setToast('All data deleted'); }) },
          ],
        }),
      })}
    </View>
    <Text style={[s.small, { textAlign: 'center', marginTop: 24 }]}>Everything stays on this phone. Ember is a personal log, not a diagnosis.</Text>
  </>;

  return <SafeAreaView style={s.safe}>
    <StatusBar style="light" />
    <ScrollView contentContainerStyle={s.page}>{tab === 'today' ? today : tab === 'history' ? history : settingsTab}</ScrollView>
    {!!toast && <View style={s.toast} pointerEvents="none"><Icon name="check" size={16} color={C.good} width={3} /><Text style={s.toastText}>{toast}</Text></View>}
    <View style={s.tabBar}>{([['today', 'home', 'Today'], ['history', 'calendar', 'History'], ['settings', 'gear', 'Settings']] as [Tab, string, string][]).map(([t, icon, name]) =>
      <Pressable key={t} onPress={() => setTab(t)} style={s.tabItem} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} accessibilityLabel={name}>
        <Icon name={icon} size={25} color={tab === t ? C.accent : C.t3} />
        <Text style={[s.tabText, tab === t && { color: C.accent, fontWeight: '600' }]}>{name}</Text>
      </Pressable>)}</View>
    <Modal visible={!!sheet} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
      <Pressable style={s.scrim} onPress={() => setSheet(null)}>
        <Pressable style={s.sheet} onPress={() => {}}>
          <Text style={[s.small, { textAlign: 'center', paddingVertical: 12 }]}>{sheet?.title}</Text>
          {sheet?.options.map(o => <Pressable key={o.label} style={s.sheetRow} onPress={() => { setSheet(null); o.onPress(); }}>
            <Text style={[s.sheetText, o.danger && { color: '#ff5a6e' }]}>{o.label}</Text>{o.on && <Icon name="check" size={20} color={C.accent} />}
          </Pressable>)}
          <Pressable style={[s.sheetRow, { justifyContent: 'center', borderBottomWidth: 0 }]} onPress={() => setSheet(null)}><Text style={[s.sheetText, { fontWeight: '600' }]}>Cancel</Text></Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  </SafeAreaView>;
}

function TimeAdder({ onAdd }: { onAdd: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [h, setH] = useState(12), [m, setM] = useState(0);
  const t = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  if (!open) return <Pressable style={s.row} onPress={() => setOpen(true)} accessibilityRole="button"><View style={{ width: 32 }} />
    <View style={[s.rowBody, { borderBottomWidth: 0, minHeight: 52, justifyContent: 'center' }]}><Text style={[s.rowTitle, { color: C.accent, fontWeight: '600' }]}>Add a reminder</Text></View></Pressable>;
  const btn = (label: string, f: () => void, a11y: string) => <Pressable onPress={f} style={s.step} accessibilityLabel={a11y}><Text style={s.stepText}>{label}</Text></Pressable>;
  return <View style={[s.row, { paddingVertical: 10 }]}><View style={{ width: 32 }} />
    <View style={[s.between, { flex: 1 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {btn('−', () => setH((h + 23) % 24), 'Earlier hour')}
        <Text style={[s.rowTitle, { minWidth: 82, textAlign: 'center', fontWeight: '600' }]}>{timeLabel(t)}</Text>
        {btn('+', () => setH((h + 1) % 24), 'Later hour')}
        {btn('+15m', () => setM((m + 15) % 60), 'Add 15 minutes')}
      </View>
      <Pressable onPress={() => { onAdd(t); setOpen(false); }} hitSlop={8}><Text style={[s.rowTitle, { color: C.accent, fontWeight: '600' }]}>Add</Text></Pressable>
    </View>
  </View>;
}

function HormoneForm({ onSave, onClose, onDelete, existing }: {
  onSave: (h: HormoneResult) => void; onClose: () => void; onDelete: (id: string) => void; existing: HormoneResult[];
}) {
  const [date, setDate] = useState(localDate());
  const [source, setSource] = useState('Urine monitor');
  const [vals, setVals] = useState<Record<string, string>>({});
  const parsed = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, parseFloat(v.replace(',', '.'))]).filter(([, n]) => Number.isFinite(n as number) && (n as number) >= 0)) as Record<string, number>;
  const can = Object.keys(parsed).length > 0;
  return <View style={{ flex: 1 }}>
    <View style={s.navRow}><Pressable onPress={onClose} style={s.navBtn}><Icon name="back" size={24} color={C.accent} /><Text style={s.navText}>Settings</Text></Pressable></View>
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={s.h1}>Hormone results</Text>
      <Text style={s.p}>From a urine monitor, saliva test or blood test. Leave blank what wasn't tested.</Text>
      <View style={[s.card, s.between, { marginTop: 16, paddingVertical: 8 }]}>
        <Pressable style={s.iconBtn} onPress={() => setDate(addDays(date, -1))} accessibilityLabel="Previous day"><Icon name="back" size={20} color={C.t2} /></Pressable>
        <Text style={s.h3}>{dayTitle(date)}</Text>
        <Pressable style={s.iconBtn} onPress={() => { if (date < localDate()) setDate(addDays(date, 1)); }} accessibilityLabel="Next day"><Icon name="chev" size={20} color={C.t2} /></Pressable>
      </View>
      <View style={[s.wrapRow, { marginTop: 12 }]}>{['Urine monitor', 'Saliva test', 'Blood test'].map(v => <Pill key={v} label={v} on={source === v} onPress={() => setSource(v)} />)}</View>
      <View style={[s.group, { marginTop: 16 }]}>{HORMONES.map((x, n) => <View key={x.key} style={[s.row, { minHeight: 56 }]}>
        <View style={[s.rowBody, s.between, n === HORMONES.length - 1 && { borderBottomWidth: 0 }]}>
          <Text style={s.rowTitle}>{x.label} <Text style={s.small}>{x.unit}</Text></Text>
          <TextInput keyboardType="decimal-pad" value={vals[x.key] ?? ''} onChangeText={v => setVals(o => ({ ...o, [x.key]: v }))}
            placeholder="—" placeholderTextColor={C.t3} style={s.num} accessibilityLabel={x.label} />
        </View>
      </View>)}</View>
      <Pressable style={[s.cta, { marginTop: 18, opacity: can ? 1 : 0.4 }]} disabled={!can}
        onPress={() => { onSave({ id: uid(), date, source, values: parsed }); setVals({}); }}><Text style={s.ctaText}>Save result</Text></Pressable>
      {!!existing.length && <Text style={s.section}>Saved</Text>}
      {!!existing.length && <View style={s.group}>{[...existing].sort((a, b) => b.date.localeCompare(a.date)).map((r, n, all) => <View key={r.id} style={s.row}>
        <View style={[s.rowBody, s.between, n === all.length - 1 && { borderBottomWidth: 0 }]}>
          <View style={{ flex: 1 }}><Text style={s.rowTitle}>{dayTitle(r.date)} · {r.source}</Text>
            <Text style={s.rowSub}>{HORMONES.filter(x => r.values[x.key] !== undefined).map(x => `${x.label.split(' ')[0]} ${r.values[x.key]}`).join('   ')}</Text></View>
          <Pressable onPress={() => onDelete(r.id)} hitSlop={10} accessibilityLabel="Delete result"><Icon name="trash" size={20} color={C.t2} /></Pressable>
        </View>
      </View>)}</View>}
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  page: { padding: 20, paddingTop: 16, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' },
  eyebrow: { color: C.t2, fontSize: 15, fontWeight: '500' },
  h1: { color: C.text, fontSize: 34, fontWeight: '700', letterSpacing: -0.6 },
  h2: { color: C.text, fontSize: 22, fontWeight: '700' },
  h3: { color: C.text, fontSize: 18, fontWeight: '600' },
  p: { color: C.t2, fontSize: 15, lineHeight: 21, marginTop: 4 },
  small: { color: C.t2, fontSize: 13 },
  section: { color: C.t2, fontSize: 13, fontWeight: '600', marginTop: 24, marginBottom: 8, marginLeft: 4 },
  caption: { color: C.t3, fontSize: 12, textAlign: 'center', marginTop: 4 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { backgroundColor: C.s1, borderRadius: 22, padding: 16 },
  group: { backgroundColor: C.s1, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60 },
  rowBody: { flex: 1, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.sep },
  rowTitle: { color: C.text, fontSize: 16, fontWeight: '500' },
  rowSub: { color: C.t2, fontSize: 14, marginTop: 2 },
  sq: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 },
  weekDay: { alignItems: 'center', gap: 8 },
  weekLbl: { color: C.t3, fontSize: 12, fontWeight: '500' },
  weekNum: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  weekNumText: { color: C.text, fontSize: 15, fontWeight: '600' },
  cta: { height: 54, borderRadius: 16, backgroundColor: C.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  ghost: { height: 50, borderRadius: 16, borderWidth: 1, borderColor: C.sep, marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  cal: { flexDirection: 'row', flexWrap: 'wrap' },
  calHead: { width: '14.2857%', textAlign: 'center', color: C.t3, fontSize: 12, fontWeight: '500', marginBottom: 6 },
  calCell: { width: '14.2857%', height: 50, alignItems: 'center', justifyContent: 'center' },
  calDay: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  calPicked: { borderWidth: 2, borderColor: C.text },
  calDrop: { position: 'absolute', bottom: 2, width: 6, height: 6, borderRadius: 3, backgroundColor: C.blood },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  switch: { width: 51, height: 31, borderRadius: 16, backgroundColor: C.s2, padding: 2 },
  switchKnob: { width: 27, height: 27, borderRadius: 14, backgroundColor: '#fff' },
  step: { minWidth: 36, height: 36, paddingHorizontal: 6, borderRadius: 9, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: C.text, fontSize: 15, fontWeight: '600' },
  num: { backgroundColor: C.s2, color: C.text, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, width: 96, textAlign: 'right', fontSize: 16 },
  navRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8, paddingTop: 4 },
  navBtn: { flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 8 },
  navText: { color: C.accent, fontSize: 17 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  kv: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.sep },
  label: { color: C.t2, fontSize: 13, marginBottom: 2 },
  val: { color: C.text, fontSize: 16, lineHeight: 22 },
  dangerRow: { marginTop: 16, height: 52, alignItems: 'center', justifyContent: 'center' },
  dangerText: { color: '#ff5a6e', fontSize: 16, fontWeight: '600' },
  toast: { position: 'absolute', bottom: 100, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.s2, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 11 },
  toastText: { color: C.text, fontWeight: '600', fontSize: 15 },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderColor: C.sep, backgroundColor: C.tabBar },
  tabItem: { flex: 1, alignItems: 'center', gap: 3, paddingTop: 8, paddingBottom: 6 },
  tabText: { color: C.t3, fontSize: 11, fontWeight: '500' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end', padding: 10 },
  sheet: { backgroundColor: C.s1, borderRadius: 18, overflow: 'hidden', marginBottom: 20, width: '100%', maxWidth: 540, alignSelf: 'center' },
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, height: 56, borderBottomWidth: 1, borderColor: C.sep },
  sheetText: { color: C.text, fontSize: 17 },
});
