import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/** Local notifications. Every call is wrapped so a missing permission or an unsupported device never crashes the app. */
export async function initNotifications() {
  try {
    Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('alerts', { name: 'Scam alerts', importance: Notifications.AndroidImportance.HIGH });
    return true;
  } catch (e) { return false; }
}
export async function ensurePermission() {
  try { const cur = await Notifications.getPermissionsAsync(); if (cur.granted || cur.status === 'granted') return true; const r = await Notifications.requestPermissionsAsync(); return !!(r.granted || r.status === 'granted'); } catch (e) { return false; }
}
export async function notify(title, body, data) {
  try { if (!(await ensurePermission())) return false; await Notifications.scheduleNotificationAsync({ content: { title, body, data: data || {} }, trigger: null }); return true; } catch (e) { return false; }
}
