// Local reminders at the times she picks. No server or push token, so free signing works.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const supported = Platform.OS !== 'web';
const LINES = [
  ['Check in', "How's your body right now? Tap to log."],
  ['Quick log', 'A few taps. Anything hurting, bleeding, or off?'],
  ['Ember', 'Time for a check-in.'],
];

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

export async function askPermission() {
  if (!supported) return true;
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return req.granted;
}

export async function planReminders(enabled: boolean, times: string[]) {
  if (!supported) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!enabled) return;
  for (const [i, t] of times.entries()) {
    const [hour, minute] = t.split(':').map(Number);
    const [title, body] = LINES[i % LINES.length];
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { open: 'log' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
    });
  }
}
