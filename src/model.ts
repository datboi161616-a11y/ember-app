// Data model. Pure functions so they can be tested in Node.
export type Side = 'front' | 'back';
export type Pin = { id: string; side: Side; x: number; y: number; level: number; feel: string[] };
export type Log = {
  id: string;
  at: string; // ISO timestamp
  feelings: string[];
  other: string;
  bleeding: string;
  color: string;
  texture: string[];
  pins: Pin[];
  pain: number;
  happenings: string[];
  meds: string;
  helped: string;
  note: string;
};
export type HormoneResult = { id: string; date: string; source: string; values: Record<string, number> };
export type Settings = { reminders: boolean; times: string[]; birthControl: string };

export const FINE = 'Feeling fine';
export const MAIN_SYMPTOMS: { name: string; icon: string }[] = [
  { name: 'Cramps', icon: 'cramps' }, { name: 'Bloating', icon: 'bloat' }, { name: 'Fatigue', icon: 'fatigue' },
  { name: 'Nausea', icon: 'nausea' }, { name: 'Headache', icon: 'head' }, { name: 'Back pain', icon: 'spine' },
  { name: 'Pain pooping', icon: 'bowel' }, { name: 'Pain peeing', icon: 'pee' },
];
export const MORE_SYMPTOMS = ['Sharp / stabbing pain', 'Burning', 'Pressure', 'Leg pain', 'Pain during / after sex',
  'Diarrhea', 'Constipated', 'Dizzy', 'Hot / chills', 'Anxious', 'Low mood', 'Irritable', 'Brain fog'];
export const BLEEDING = ['None', 'Spotting', 'Light', 'Medium', 'Heavy', 'Flooding'];
export const COLORS: { name: string; hex: string }[] = [
  { name: 'Bright red', hex: '#e3243b' }, { name: 'Dark red', hex: '#8e1225' }, { name: 'Brown', hex: '#6b3a24' },
  { name: 'Pink', hex: '#f08aa4' }, { name: 'Very dark', hex: '#2a0b10' }, { name: 'Not sure', hex: '' },
];
export const TEXTURES = ['Thin', 'Normal', 'Thick', 'Clots'];
export const PIN_FEELS = ['Sharp', 'Stabbing', 'Cramping', 'Burning', 'Dull', 'Throbbing', 'Pulling'];
export const HAPPENINGS = ['Took medicine', 'Heat pad', 'Rested', 'Exercised', 'Had sex', 'Big meal', 'Alcohol', 'Caffeine', 'Stressed', 'Slept badly', 'Bowel movement'];
export const HORMONES: { key: string; label: string; unit: string }[] = [
  { key: 'e3g', label: 'E3G (estrogen)', unit: 'ng/mL' }, { key: 'lh', label: 'LH', unit: 'mIU/mL' },
  { key: 'pdg', label: 'PdG (progesterone)', unit: 'µg/mL' }, { key: 'fsh', label: 'FSH', unit: 'mIU/mL' },
  { key: 'estradiol', label: 'Estradiol (blood)', unit: 'pg/mL' }, { key: 'progesterone', label: 'Progesterone', unit: 'ng/mL' },
];
export const defaultSettings: Settings = { reminders: false, times: ['09:00', '14:00', '20:00'], birthControl: '' };

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayOf = (log: Log) => localDate(new Date(log.at));
export const addDays = (date: string, n: number) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return localDate(d);
};
export const newLog = (): Log => ({
  id: uid(), at: new Date().toISOString(), feelings: [], other: '', bleeding: '', color: '', texture: [], pins: [],
  pain: 0, happenings: [], meds: '', helped: '', note: '',
});
export const isFine = (l: Log) => l.feelings.includes(FINE);
export const isBleeding = (b: string) => b !== '' && b !== 'None';
export const worst = (log: Log) => Math.max(log.pain, ...log.pins.map(p => p.level));
export const timeLabel = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};
export const sortTimes = (ts: string[]) => [...new Set(ts)].sort();

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// Turns a free-placed pin into words for the doctor report ("Left lower abdomen").
// On the front view her right side is on the viewer's left; on the back view it's her left.
export function describePin(p: Pick<Pin, 'side' | 'x' | 'y'>) {
  const { x, y } = p;
  const front = p.side === 'front';
  const her = (x < 100) === front ? 'right' : 'left';
  const centre = Math.abs(x - 100) < 13;
  const sided = (part: string) => (centre ? cap(part) + ' (middle)' : `${cap(her)} ${part}`);
  if (y < 64) return 'Head';
  if (y < 82) return 'Neck';
  if ((x < 50 || x > 150) && y > 88) return `${cap(her)} arm`;
  if (y > 272 || (y > 258 && Math.abs(x - 100) > 16)) {
    const part = y < 345 ? (front ? 'thigh' : 'back of thigh') : y < 362 ? 'knee' : y < 418 ? (front ? 'shin' : 'calf') : 'foot';
    return `${cap(her)} ${part}`;
  }
  if (front) {
    if (y < 102) return Math.abs(x - 100) > 28 ? `${cap(her)} shoulder` : 'Upper chest';
    if (y < 150) return sided('chest');
    if (y < 196) return sided('upper abdomen');
    if (y < 240) return sided('lower abdomen');
    if (y < 258) return Math.abs(x - 100) < 20 ? 'Pelvis / pubic area' : `${cap(her)} hip / groin`;
    return 'Vulva / vaginal area';
  }
  if (y < 160) return sided('upper back');
  if (y < 200) return sided('mid back');
  if (y < 240) return sided('lower back');
  if (y < 256) return Math.abs(x - 100) < 14 ? 'Tailbone' : `${cap(her)} buttock`;
  return Math.abs(x - 100) < 12 ? 'Rectum / anal area' : `${cap(her)} buttock`;
}

const esc = (x: unknown) => '"' + String(x ?? '').replace(/"/g, '""') + '"';
export function csv(logs: Log[]) {
  const head = ['Date', 'Time', 'Overall pain', 'Feelings', 'Other', 'Bleeding', 'Colour', 'Texture', 'Pain spots', 'What happened', 'Medicine', 'Helped', 'Note'];
  const rows = [...logs].sort((a, b) => a.at.localeCompare(b.at)).map(l => {
    const d = new Date(l.at);
    return [localDate(d), d.toTimeString().slice(0, 5), l.pain, l.feelings.join('; '), l.other, l.bleeding, l.color,
      l.texture.join('; '), l.pins.map(p => `${describePin(p)} ${p.level}/10${p.feel.length ? ' ' + p.feel.join('/') : ''}`).join('; '),
      l.happenings.join('; '), l.meds, l.helped, l.note];
  });
  return [head, ...rows].map(r => r.map(esc).join(',')).join('\n');
}

const isStrArr = (x: unknown) => Array.isArray(x) && x.every(s => typeof s === 'string');
const num = (x: unknown, lo: number, hi: number) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
function validPin(p: any): p is Pin {
  return p && typeof p.id === 'string' && (p.side === 'front' || p.side === 'back') && num(p.x, 0, 200) &&
    num(p.y, 0, 440) && num(p.level, 1, 10) && isStrArr(p.feel);
}
export function validLog(l: any): l is Log {
  return !!l && typeof l.id === 'string' && typeof l.at === 'string' && !Number.isNaN(Date.parse(l.at)) &&
    isStrArr(l.feelings) && typeof l.other === 'string' && typeof l.bleeding === 'string' && typeof l.color === 'string' &&
    isStrArr(l.texture) && Array.isArray(l.pins) && l.pins.every(validPin) && num(l.pain, 0, 10) &&
    isStrArr(l.happenings) && typeof l.meds === 'string' && typeof l.helped === 'string' && typeof l.note === 'string';
}
export function validHormone(h: any): h is HormoneResult {
  return !!h && typeof h.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.date) && typeof h.source === 'string' &&
    h.values && typeof h.values === 'object' && Object.values(h.values).every(v => num(v, 0, 1e6));
}
export type Backup = { app: 'ember'; logs: Log[]; hormones: HormoneResult[] };
export function parseBackup(raw: string): Backup {
  const v = JSON.parse(raw);
  if (!v || v.app !== 'ember' || !Array.isArray(v.logs) || !v.logs.every(validLog) ||
    !Array.isArray(v.hormones) || !v.hormones.every(validHormone)) throw new Error('Not an Ember backup');
  return v;
}
// Merge by id; incoming wins.
export function merge<T extends { id: string }>(a: T[], b: T[]) {
  const m = new Map(a.map(x => [x.id, x]));
  for (const x of b) m.set(x.id, x);
  return [...m.values()];
}
