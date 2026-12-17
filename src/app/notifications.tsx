import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Platform, RefreshControl, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EventFeedState } from '@/components/tixo/event-feed-state';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { rise, T } from '@/constants/tixo';
import { useDialog } from '@/components/tixo/dialog';
import { useAuth } from '@/context/auth-context';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { ApiError } from '@/lib/api';
import { getItem, setItem, deleteItem } from '@/lib/token-storage';
import { hasPushPermission, PUSH_TOKEN_KEY, requestExpoPushToken } from '@/lib/push-notifications';
import { NotificationService } from '@/services/notification.service';
import type { AppNotification, NotificationList } from '@/types/notification.types';

function notificationTarget(notification: AppNotification) {
  const id = notification.reference_id == null ? '' : String(notification.reference_id);
  if (!/^\d+$/.test(id)) return null;
  if (notification.reference_type === 'event') return { pathname: '/event/[id]' as const, params: { id } };
  if (notification.reference_type === 'order') return { pathname: '/order/[id]' as const, params: { id } };
  if (notification.reference_type === 'ticket') return { pathname: '/ticket/[id]' as const, params: { id } };
  return null;
}

const dateFormat = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Jakarta',
});

const ICONS = {
  order: 'receipt_long',
  payment: 'payments',
  event: 'event',
  system: 'campaign',
} as const;

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { withAuth } = useAuth();
  const dialog = useDialog();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [readingId, setReadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  const loadPage = useCallback(async (targetPage: number, append = false) => {
    try {
      const result: NotificationList = await withAuth((token) => NotificationService.list(token, targetPage));
      setNotifications((current) => append ? [...current, ...result.data] : result.data);
      setUnread(result.unread);
      setPage(result.page);
      setTotalPages(result.totalPages);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Notifikasi gagal dimuat. Coba lagi.');
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  }, [withAuth]);

  const refreshPushStatus = useCallback(async () => {
    try {
      const [savedToken, permission] = await Promise.all([getItem(PUSH_TOKEN_KEY), hasPushPermission()]);
      setPushEnabled(!!savedToken && permission);
    } catch {
      setPushEnabled(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void loadPage(1);
      void refreshPushStatus();
    }, [loadPage, refreshPushStatus]),
  );

  useSocketEvent('notification:new', () => void loadPage(1));

  const refresh = useCallback(() => {
    setRefreshing(true);
    void loadPage(1);
  }, [loadPage]);

  async function openNotification(notification: AppNotification) {
    if (readingId) return;
    if (!notification.is_read) {
      setReadingId(notification.id);
      try {
        const updated = await withAuth((token) => NotificationService.markRead(token, notification.id));
        setNotifications((current) => current.map((item) => item.id === updated.id ? updated : item));
        setUnread((current) => Math.max(0, current - 1));
      } catch (err) {
        dialog.show({
          title: 'Gagal memperbarui notifikasi',
          message: err instanceof ApiError ? err.message : 'Coba lagi sebentar, ya.',
          tone: 'danger',
        });
        return;
      } finally {
        setReadingId(null);
      }
    }
    const target = notificationTarget(notification);
    if (target) router.push(target);
  }

  async function enablePush() {
    setPushBusy(true);
    try {
      const pushToken = await requestExpoPushToken();
      if (!pushToken) {
        dialog.show({
          title: 'Izin notifikasi belum aktif',
          message: 'Izinkan notifikasi di pengaturan perangkat agar kabar pesanan dan acara bisa dikirim.',
          icon: 'notifications_off',
        });
        return;
      }
      await withAuth((accessToken) => NotificationService.registerPushToken(accessToken, pushToken));
      await setItem(PUSH_TOKEN_KEY, pushToken);
      setPushEnabled(true);
      dialog.show({ title: 'Notifikasi diaktifkan', message: 'Kabar penting Tixo bisa muncul di perangkat ini.', tone: 'success' });
    } catch (err) {
      dialog.show({
        title: 'Notifikasi belum bisa diaktifkan',
        message: err instanceof Error ? err.message : 'Coba lagi setelah koneksi tersedia.',
        tone: 'danger',
      });
    } finally {
      setPushBusy(false);
    }
  }

  async function disablePush() {
    setPushBusy(true);
    try {
      const pushToken = await getItem(PUSH_TOKEN_KEY);
      if (pushToken) await withAuth((accessToken) => NotificationService.removePushToken(accessToken, pushToken));
      await deleteItem(PUSH_TOKEN_KEY);
      setPushEnabled(false);
    } catch (err) {
      dialog.show({
        title: 'Notifikasi belum bisa dimatikan',
        message: err instanceof Error ? err.message : 'Coba lagi sebentar.',
        tone: 'danger',
      });
    } finally {
      setPushBusy(false);
    }
  }
  function loadMore() {
    if (loadingMore || page >= totalPages) return;
    setLoadingMore(true);
    void loadPage(page + 1, true);
  }

  return (
    <View className="flex-1 bg-page">
      <StatusBar style="light" />
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20 }} className="flex-row items-center gap-3 pb-2">
        <PressableScale
          onPress={() => router.canGoBack() ? router.back() : router.replace('/home')}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
          className="h-12 w-12 items-center justify-center rounded-full border border-line bg-card">
          <Icon name="arrow_back" size={23} />
        </PressableScale>
        <View className="flex-1 flex-row items-center justify-between gap-2">
          <Text accessibilityRole="header" className="text-xl font-extrabold text-fg">Notifikasi</Text>
          {unread > 0 && <Text className="text-sm font-bold text-glow">{unread} belum dibaca</Text>}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: insets.bottom + 28, gap: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={T.accent} colors={[T.accent]} />}>
        <View className="flex-row items-center gap-3 rounded-3xl border border-line bg-card p-4">
          <View className="h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft">
            <Icon name={pushEnabled ? 'notifications_active' : 'notifications'} size={22} color={T.glow} />
          </View>
          <View className="flex-1">
            <Text className="font-extrabold text-fg">Notifikasi di perangkat</Text>
            <Text className="mt-1 text-xs leading-4 text-muted">
              {Platform.OS === 'web'
                ? 'Aktifkan notifikasi push dari aplikasi di perangkat.'
                : pushEnabled
                  ? 'Kabar pesanan dan acara bisa dikirim ke sini.'
                  : 'Dapatkan kabar pesanan dan acara di perangkat.'}
            </Text>
          </View>
          {Platform.OS !== 'web' && (
            <PressableScale
              onPress={() => pushEnabled ? void disablePush() : void enablePush()}
              disabled={pushBusy}
              accessibilityRole="button"
              accessibilityLabel={pushEnabled ? 'Matikan notifikasi push' : 'Aktifkan notifikasi push'}
              className={pushEnabled ? 'min-h-10 justify-center rounded-xl border border-line bg-page px-3' : 'min-h-10 justify-center rounded-xl bg-accent px-3'}>
              <Text className={pushEnabled ? 'text-xs font-extrabold text-fg' : 'text-xs font-extrabold text-on-accent'}>
                {pushBusy ? 'Tunggu…' : pushEnabled ? 'Matikan' : 'Aktifkan'}
              </Text>
            </PressableScale>
          )}
        </View>
        {loading && <EventFeedState isLoading message="Memuat notifikasi…" />}
        {!!error && notifications.length === 0 && <EventFeedState message={error} onRetry={() => { setLoading(true); void loadPage(1); }} />}
        {!loading && !error && notifications.length === 0 && (
          <EventFeedState message="Belum ada notifikasi. Info penting tentang pesanan dan acara akan muncul di sini." />
        )}

        {notifications.map((notification, index) => (
          <Animated.View key={notification.id} entering={rise(Math.min(index, 5) * 50)}>
            <PressableScale
              onPress={() => void openNotification(notification)}
              disabled={readingId === notification.id || (notification.is_read && !notificationTarget(notification))}
              accessibilityRole="button"
              accessibilityState={{ disabled: readingId === notification.id || (notification.is_read && !notificationTarget(notification)) }}
              className="flex-row items-start gap-3 rounded-2xl border border-line bg-card p-4">
              <View className="h-11 w-11 items-center justify-center rounded-full bg-accent-soft">
                <Icon name={ICONS[notification.type ?? 'system']} size={21} color={T.glow} />
              </View>
              <View className="flex-1 gap-1">
                <View className="flex-row items-start justify-between gap-2">
                  <Text className="flex-1 font-bold text-fg">{notification.title}</Text>
                  {!notification.is_read && <View className="mt-1.5 h-2 w-2 rounded-full bg-accent" />}
                </View>
                {!!notification.message && <Text className="text-sm leading-5 text-muted">{notification.message}</Text>}
                <Text className="mt-1 text-xs text-muted">{dateFormat.format(new Date(notification.created_at))} WIB</Text>
              </View>
            </PressableScale>
          </Animated.View>
        ))}

        {!!error && notifications.length > 0 && <EventFeedState message={error} onRetry={refresh} />}

        {page < totalPages && (
          <PressableScale
            onPress={loadMore}
            disabled={loadingMore}
            accessibilityRole="button"
            className="min-h-12 items-center justify-center rounded-full bg-card">
            <Text className="font-bold text-glow">{loadingMore ? 'Memuat…' : 'Muat lebih banyak'}</Text>
          </PressableScale>
        )}
      </ScrollView>
    </View>
  );
}
