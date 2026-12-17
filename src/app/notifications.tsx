import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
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
import { NotificationService } from '@/services/notification.service';
import type { AppNotification, NotificationList } from '@/types/notification.types';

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

  useFocusEffect(
    useCallback(() => {
      void loadPage(1);
    }, [loadPage]),
  );

  useSocketEvent('notification:new', () => void loadPage(1));

  const refresh = useCallback(() => {
    setRefreshing(true);
    void loadPage(1);
  }, [loadPage]);

  async function markRead(notification: AppNotification) {
    if (notification.is_read || readingId) return;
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
    } finally {
      setReadingId(null);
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
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20 }} className="h-14 flex-row items-center gap-3">
        <View className="h-12 w-11" />
        <View className="flex-1 flex-row items-center justify-between">
          <Text accessibilityRole="header" className="text-xl font-extrabold text-fg">Notifikasi</Text>
          {unread > 0 && <Text className="text-sm font-bold text-glow">{unread} belum dibaca</Text>}
        </View>
      </View>
      <PressableScale
        onPress={() => router.canGoBack() ? router.back() : router.replace('/home')}
        accessibilityRole="button"
        accessibilityLabel="Kembali"
        style={{ position: 'absolute', top: insets.top + 16, left: insets.left + 20, zIndex: 10, elevation: 10 }}
        className="h-12 w-12 items-center justify-center rounded-full border border-line bg-card">
        <Icon name="arrow_back" size={23} />
      </PressableScale>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingTop: insets.top + 30, paddingBottom: insets.bottom + 28, gap: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={T.accent} colors={[T.accent]} />}>
        {loading && <EventFeedState isLoading message="Memuat notifikasi…" />}
        {!!error && notifications.length === 0 && <EventFeedState message={error} onRetry={() => { setLoading(true); void loadPage(1); }} />}
        {!loading && !error && notifications.length === 0 && (
          <EventFeedState message="Belum ada notifikasi. Info penting tentang pesanan dan acara akan muncul di sini." />
        )}

        {notifications.map((notification, index) => (
          <Animated.View key={notification.id} entering={rise(Math.min(index, 5) * 50)}>
            <PressableScale
              onPress={() => void markRead(notification)}
              disabled={notification.is_read || readingId === notification.id}
              accessibilityRole="button"
              accessibilityState={{ disabled: notification.is_read || readingId === notification.id }}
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
