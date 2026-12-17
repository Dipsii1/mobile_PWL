import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CityPicker } from '@/components/tixo/city-picker';
import { EventFeedState } from '@/components/tixo/event-feed-state';
import { EventImageCard } from '@/components/tixo/event-image-card';
import { EventBannerCarousel, PromoBannerCarousel } from '@/components/tixo/home-event-carousels';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { TabFade } from '@/components/tixo/tab-fade';
import { rise, T, TAB_INSET } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { useEventFilters, useEventList } from '@/hooks/use-events';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { getEventCategory } from '@/lib/event';
import { BannerService } from '@/services/banner.service';
import { NotificationService } from '@/services/notification.service';
import type { PromoBanner } from '@/types/banner.types';
import type { BackendEvent } from '@/types/event.types';

const HOME_LIMIT = 50;
const BANNER_LIMIT = 15;
const NO_EVENTS: BackendEvent[] = [];
const NO_CITIES: string[] = [];

export default function HomeScreen() {
  const { user, withAuth } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.floor(Math.min(760, screenWidth - insets.left - insets.right));
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [promoBanners, setPromoBanners] = useState<PromoBanner[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const { data: filterOptions } = useEventFilters();
  const cities = filterOptions?.cities ?? NO_CITIES;
  const categories = filterOptions?.categories ?? [];
  const categoryOptions = categories.map((item) => ({ ...getEventCategory(item), slug: item.slug || item.name }));
  const activeCity = cities.includes(city) ? city : '';
  const activeCategory = categories.some((item) => (item.slug || item.name) === category) ? category : '';
  const { data, error, isLoading, reload } = useEventList(1, HOME_LIMIT, '', activeCategory, activeCity, true);
  const focusedOnce = useRef(false);

  const loadPromoBanners = useCallback(async () => {
    try {
      setPromoBanners(await BannerService.getActive());
    } catch {
      setPromoBanners([]);
    }
  }, []);

  const loadUnreadNotifications = useCallback(async () => {
    try {
      const notifications = await withAuth((token) => NotificationService.list(token));
      setUnreadNotifications(notifications.unread);
    } catch {
      setUnreadNotifications(0);
    }
  }, [withAuth]);

  useSocketEvent('event:published', reload);
  useSocketEvent('notification:new', loadUnreadNotifications);

  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current) reload();
      else focusedOnce.current = true;
      void loadUnreadNotifications();
      void loadPromoBanners();
    }, [loadPromoBanners, loadUnreadNotifications, reload]),
  );

  const upcoming = data?.data ?? NO_EVENTS;
  const withBanner = upcoming.filter((event) => event.banner).slice(0, BANNER_LIMIT);
  const eventBanners = withBanner.length ? withBanner : upcoming.slice(0, 1);
  const firstName = user?.full_name?.split(' ')[0];

  return (
    <TabFade>
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + TAB_INSET + 24,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
        refreshControl={<RefreshControl refreshing={!!data && isLoading} onRefresh={reload} tintColor={T.accent} colors={[T.accent]} />}>
        <View className="self-center" style={{ width }}>
          <Animated.View entering={rise()} className="px-5">
            <View className="flex-row items-center justify-between gap-3">
              <PressableScale
                scaleTo={0.97}
                onPress={() => setPickerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Lokasi: ${activeCity || 'Semua kota'}. Ganti kota`}
                className="min-h-12 flex-1 flex-row items-center gap-2">
                <View className="h-10 w-10 items-center justify-center rounded-full bg-accent-soft">
                  <Icon name="location_on" size={20} color={T.glow} filled />
                </View>
                <View className="flex-shrink">
                  <Text className="text-xs font-medium text-muted">Lokasi kamu</Text>
                  <View className="flex-row items-center">
                    <Text numberOfLines={1} className="flex-shrink text-base font-extrabold text-fg">
                      {activeCity || 'Semua kota'}
                    </Text>
                    <Icon name="expand_more" size={20} color={T.fg} />
                  </View>
                </View>
              </PressableScale>
              <PressableScale
                onPress={() => router.navigate('/notifications')}
                accessibilityLabel={unreadNotifications > 0 ? `Buka notifikasi, ${unreadNotifications} belum dibaca` : 'Buka notifikasi'}
                accessibilityRole="button"
                className="relative h-12 w-12 items-center justify-center rounded-full border border-line bg-card">
                <Icon name="notifications" size={22} />
                {unreadNotifications > 0 && <View pointerEvents="none" className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2" style={{ backgroundColor: '#EF4444', borderColor: T.card }} />}
              </PressableScale>
              <PressableScale
                onPress={() => router.navigate('/profile')}
                accessibilityLabel="Buka profil"
                accessibilityRole="button"
                className="h-12 w-12 items-center justify-center rounded-full border border-line bg-card">
                <Icon name="person" size={23} />
              </PressableScale>
            </View>

            <Text accessibilityRole="header" className="mt-5 text-2xl font-extrabold tracking-tight text-fg">
              {firstName ? `Halo, ${firstName}!` : 'Halo!'} Mau nonton apa?
            </Text>

            <PressableScale
              scaleTo={0.98}
              onPress={() => router.navigate('/explore')}
              accessibilityRole="button"
              accessibilityLabel="Cari acara di Jelajah"
              className="mt-4 min-h-12 flex-row items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3">
              <Icon name="search" size={21} color={T.muted} />
              <Text className="flex-1 text-sm text-muted">Cari konser, festival, atau acara</Text>
            </PressableScale>
          </Animated.View>

          {(promoBanners.length > 0 || eventBanners.length > 0) && (
            <Animated.View entering={rise(70)} className="mt-5">
              {promoBanners.length > 0 ? (
                <PromoBannerCarousel
                  key={`${width}:${promoBanners.map((banner) => banner.public_id).join(',')}`}
                  banners={promoBanners}
                  width={width - 42}
                />
              ) : (
                <EventBannerCarousel
                  key={`${width}:${eventBanners.map((event) => event.id).join(',')}`}
                  events={eventBanners}
                  width={width - 42}
                />
              )}
            </Animated.View>
          )}

          {categories.length > 1 && (
            <Animated.View entering={rise(140)}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 20, gap: 16 }}
                className="mt-6">
                {[{ slug: '', name: 'Semua', icon: 'apps' }, ...categoryOptions].map(({ slug, name, icon }) => {
                  const active = activeCategory === slug;
                  return (
                    <PressableScale
                      key={slug || 'all'}
                      onPress={() => setCategory(slug)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      className="w-16 items-center gap-1.5">
                      <View className={`h-14 w-14 items-center justify-center rounded-2xl ${active ? 'bg-accent' : 'border border-line bg-card'}`}>
                        <Icon name={icon} size={24} color={active ? T.onAccent : T.glow} />
                      </View>
                      <Text numberOfLines={1} className={`text-xs font-semibold ${active ? 'text-fg' : 'text-muted'}`}>
                        {name}
                      </Text>
                    </PressableScale>
                  );
                })}
              </ScrollView>
            </Animated.View>
          )}

          <Animated.View entering={rise(70)} className="mt-5 gap-3 px-5">
            {error && <EventFeedState message={error} onRetry={reload} />}
            {!error && upcoming.length === 0 && (
              <EventFeedState
                isLoading={isLoading}
                message={isLoading ? 'Memuat acara…' : 'Belum ada acara yang akan datang di sini.'}
              />
            )}
            {upcoming.map((event, index) => (
              <Animated.View key={event.id} entering={rise(Math.min(index, 5) * 55)}>
                <EventImageCard event={event} width={width - 40} />
              </Animated.View>
            ))}
          </Animated.View>
        </View>
      </ScrollView>

      <CityPicker
        visible={pickerOpen}
        cities={cities}
        selected={activeCity}
        onSelect={setCity}
        onClose={() => setPickerOpen(false)}
      />
    </TabFade>
  );
}
