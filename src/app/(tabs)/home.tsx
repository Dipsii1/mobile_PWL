import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState } from 'react';
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CityPicker } from '@/components/tixo/city-picker';
import { EventFeedState } from '@/components/tixo/event-feed-state';
import { EventRow } from '@/components/tixo/event-row';
import { EventBannerCarousel, EventPosterCarousel, PromoBannerCarousel } from '@/components/tixo/home-event-carousels';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { TabFade } from '@/components/tixo/tab-fade';
import { rise, T, TAB_INSET } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { useEventList } from '@/hooks/use-events';
import { useSocketEvent } from '@/hooks/use-socket-event';
import { getEventCategory, getWeekendBounds } from '@/lib/event';
import { BannerService } from '@/services/banner.service';
import type { PromoBanner } from '@/types/banner.types';
import type { BackendEvent } from '@/types/event.types';

// shortcut: kota & filter dihitung dari 50 event pertama, ganti ke query `location` backend bila event makin banyak.
const HOME_LIMIT = 50;
const BANNER_LIMIT = 15;
const NO_EVENTS: BackendEvent[] = [];

export default function HomeScreen() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.floor(Math.min(760, screenWidth - insets.left - insets.right));
  const [now, setNow] = useState(() => Date.now());
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [promoBanners, setPromoBanners] = useState<PromoBanner[]>([]);
  const { data, error, isLoading, reload } = useEventList(1, HOME_LIMIT);
  const focusedOnce = useRef(false);

  const loadPromoBanners = useCallback(async () => {
    try {
      setPromoBanners(await BannerService.getActive());
    } catch {
      setPromoBanners([]);
    }
  }, []);

  // Perbarui daftar acara saat ada event baru disetujui admin lewat Socket.IO.
  useSocketEvent('event:published', reload);

  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
      if (focusedOnce.current) reload();
      else focusedOnce.current = true;
      void loadPromoBanners();
      const timer = setInterval(() => setNow(Date.now()), 60_000);
      return () => clearInterval(timer);
    }, [loadPromoBanners, reload]),
  );

  // Home hanya menampilkan acara yang belum selesai.
  const upcoming = (data?.data ?? NO_EVENTS).filter((event) => new Date(event.end_at).getTime() >= now);
  const cities = [...new Set(upcoming.map((event) => event.venue?.city?.name).filter((name): name is string => !!name))].sort();
  const activeCity = cities.includes(city) ? city : '';
  const inCity = activeCity ? upcoming.filter((event) => event.venue?.city?.name === activeCity) : upcoming;

  const withBanner = inCity.filter((event) => event.banner).slice(0, BANNER_LIMIT);
  const eventBanners = withBanner.length ? withBanner : inCity.slice(0, 1);
  const eventCategories = inCity.map((event) => getEventCategory(event.category));
  const categories = [...new Map(eventCategories.map((entry) => [entry.slug, entry])).values()];
  const activeCategory = categories.some(({ slug }) => slug === category) ? category : '';
  const shown = activeCategory ? inCity.filter((_, index) => eventCategories[index].slug === activeCategory) : inCity;
  const weekend = getWeekendBounds(now);
  const weekendEvents = shown
    .map((event) => ({ event, startsAt: Date.parse(event.start_at) }))
    .filter(({ startsAt }) => startsAt >= weekend.start && startsAt < weekend.end)
    .sort((a, b) => a.startsAt - b.startsAt);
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
                accessibilityLabel="Buka notifikasi"
                accessibilityRole="button"
                className="h-12 w-12 items-center justify-center rounded-full border border-line bg-card">
                <Icon name="notifications" size={22} />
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
                {[{ slug: '', name: 'Semua', icon: 'apps' }, ...categories].map(({ slug, name, icon }) => {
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

          <Animated.View entering={rise(210)} className="mt-6">
            <View className="flex-row items-center justify-between gap-3 px-5">
              <View className="flex-1">
                <Text accessibilityRole="header" className="text-xl font-extrabold text-fg">Akan datang</Text>
                <Text className="text-xs text-muted">
                  {activeCity ? `Acara di ${activeCity}` : 'Acara terdekat untukmu'}
                </Text>
              </View>
              <PressableScale
                onPress={() => router.navigate('/explore')}
                accessibilityLabel="Lihat semua acara"
                accessibilityRole="button"
                className="min-h-12 flex-row items-center gap-1 rounded-full bg-accent-soft px-3">
                <Text className="text-sm font-bold text-glow">Semua</Text>
                <Icon name="chevron_right" size={16} color={T.glow} />
              </PressableScale>
            </View>

            <View className="mt-4">
              {error && (
                <View className="mx-5 mb-3">
                  <EventFeedState message={error} onRetry={reload} />
                </View>
              )}
              {shown.length > 0 ? (
                <EventPosterCarousel
                  key={`${width}:${shown.map((event) => event.id).join(',')}`}
                  events={shown}
                  width={width}
                />
              ) : !error && (
                <View className="mx-5">
                  <EventFeedState
                    isLoading={isLoading}
                    message={isLoading ? 'Memuat acara…' : 'Belum ada acara yang akan datang di sini.'}
                  />
                </View>
              )}
            </View>
          </Animated.View>

          {((data && !error) || weekendEvents.length > 0) && (
            <Animated.View entering={rise(280)} className="mt-8 gap-3 px-5">
              <Text accessibilityRole="header" className="text-xl font-extrabold text-fg">
                Akhir Pekan Ini
              </Text>
              {weekendEvents.length > 0 ? (
                <View className="gap-2">
                  {weekendEvents.map(({ event }) => (
                    <EventRow key={event.id} event={event} showSchedule />
                  ))}
                </View>
              ) : (
                <EventFeedState message="Belum ada acara akhir pekan ini." />
              )}
            </Animated.View>
          )}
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
