import { Platform } from 'react-native';

export const C = {
  bg: '#0b090e',
  card: '#151219',
  card2: '#1d1823',
  line: '#2b2432',
  text: '#f1ebf4',
  muted: '#968c9f',
  faint: '#5f5767',
  accent: '#ff2d55',
  accentDim: '#3a1420',
  violet: '#a57bff',
  violetDim: '#261c38',
  body: '#241e2b',
  bodyLine: '#4b4056',
  good: '#5fd3a0',
};
export const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' });
