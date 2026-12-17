import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

export const PUSH_TOKEN_KEY = 'tixo.expoPushToken';

export async function hasPushPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const permission = await Notifications.getPermissionsAsync();
  return permission.granted;
}

// Dipanggil setelah user menekan tombol, supaya prompt izin punya konteks yang jelas.
export async function requestExpoPushToken(): Promise<string | null> {
  if (Platform.OS === 'web') return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Notifikasi Tixo',
      importance: AndroidImportance.DEFAULT,
    });
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) throw new Error('Project EAS belum terhubung. Tambahkan projectId EAS lalu coba lagi.');
  if (Platform.OS === 'android' && !Constants.expoConfig?.android?.googleServicesFile) {
    throw new Error(
      'Notifikasi Android belum dikonfigurasi. Tambahkan google-services.json Firebase dan kredensial FCM V1 di EAS, lalu buat ulang aplikasi.',
    );
  }

  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return null;

  try {
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (Platform.OS === 'android' && /Firebase Messaging instance|FirebaseApp is not initialized|Default FirebaseApp/i.test(message)) {
      throw new Error(
        'Notifikasi Android belum dikonfigurasi. Tambahkan google-services.json Firebase dan kredensial FCM V1 di EAS, lalu buat ulang aplikasi.',
      );
    }
    throw new Error('Token notifikasi gagal dibuat. Periksa konfigurasi push dan coba lagi.');
  }
}
