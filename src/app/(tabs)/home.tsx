import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip } from '@/components/tixo/chip';
import { EventFeedState } from '@/components/tixo/event-feed-state';
import { EventBannerCarousel, EventPosterCarousel } from '@/components/tixo/home-event-carousels';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { rise, T, TAB_INSET } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { useEventList } from '@/hooks/use-events';
import { getEventCategory } from '@/lib/event';
import type { BackendEvent } from '@/types/event.types';

const HOME_LIMIT = 16;
const BANNER_LIMIT = 5;
const NO_EVENTS: BackendEvent[] = [];

export default function HomeScreen() {
  const { signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.floor(Math.min(760, screenWidth - insets.left - insets.right));
  const [category, setCategory] = useState('');
  const { data, error, isLoading, reload } = useEventList(1, HOME_LIMIT);

  const events = data?.data ?? NO_EVENTS;
  const bannersWithImage = events.filter((event) => event.banner).slice(0, BANNER_LIMIT);
  const banners = bannersWithImage.length ? bannersWithImage : events.slice(0, 1);
  const eventCategories = events.map((event) => getEventCategory(event.category));
  const categories = [...new Map(eventCategories.map((entry) => [entry.slug, entry])).values()];
  const activeCategory = categories.some(({ slug }) => slug === category) ? category : '';
  const shownEvents = activeCategory ? events.filter((_, index) => eventCategories[index].slug === activeCategory) : events;

  return (
    <View className="flex-1 bg-page">
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + TAB_INSET + 24,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        }}
        refreshControl={<RefreshControl refreshing={!!data && isLoading} onRefresh={reload} tintColor={T.accent} colors={[T.accent]} />}>
        <View className="self-center" style={{ width }}>
          <Animated.View entering={rise()}>
            <View className="px-5">
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <Text className="text-sm font-medium text-muted">Halo, selamat datang</Text>
                  <Text accessibilityRole="header" className="mt-0.5 text-2xl font-extrabold tracking-tight text-fg">
                    Mau ke mana hari ini?
                  </Text>
                </View>
                <PressableScale
                  onPress={() => router.navigate('/profile')}
                  accessibilityLabel="Buka profil"
                  accessibilityRole="button"
                  className="h-12 w-12 items-center justify-center rounded-full border border-line bg-card">
                  <Icon name="person" size={23} />
                </PressableScale>
              </View>
              <PressableScale
                scaleTo={0.98}
                onPress={() => router.navigate('/explore')}
                accessibilityRole="button"
                accessibilityLabel="Cari acara di Jelajah"
                className="mt-4 min-h-12 flex-row items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3">
                <Icon name="search" size={21} color={T.muted} />
                <Text className="flex-1 text-sm text-muted">Cari konser, festival, atau acara</Text>
                <Icon name="chevron_right" size={20} color={T.accent} />
              </PressableScale>
            </View>
          </Animated.View>

          {banners.length > 0 && (
            <Animated.View entering={rise(70)}>
              <View className="mt-5">
                <EventBannerCarousel
                  key={`${width}:${banners.map((event) => event.id).join(',')}`}
                  events={banners}
                  width={width - 42}
                />
              </View>
            </Animated.View>
          )}

          <Animated.View entering={rise(140)}>
            <View className="mt-5">
              <View className="flex-row items-center justify-between gap-3 px-5">
                <View className="flex-1 flex-row items-center gap-2">
                  <Icon name="confirmation_number" size={22} color={T.accent} />
                  <Text accessibilityRole="header" className="flex-1 text-xl font-extrabold text-fg">Pilihan acara</Text>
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

              {events.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
                  className="mt-3">
                  <Chip label="Semua acara" selected={!activeCategory} onPress={() => setCategory('')} />
                  {categories.map(({ slug, name, icon }) => (
                    <Chip key={slug} label={name} icon={icon} selected={activeCategory === slug} onPress={() => setCategory(slug)} />
                  ))}
                </ScrollView>
              )}

              <View className="mt-4">
                {error && (
                  <View className="mx-5 mb-3">
                    <EventFeedState message={error} onRetry={reload} />
                  </View>
                )}
                {shownEvents.length > 0 ? (
                  <EventPosterCarousel
                    key={`${width}:${shownEvents.map((event) => event.id).join(',')}`}
                    events={shownEvents}
                    width={width}
                  />
                ) : !error && (
                  <View className="mx-5">
                    <EventFeedState isLoading={isLoading} message={isLoading ? 'Memuat acara…' : 'Belum ada acara yang tersedia.'} />
                  </View>
                )}
              </View>
            </View>
          </Animated.View>

          <View className="mt-6 items-center">
            <PressableScale
              onPress={signOut}
              accessibilityRole="button"
              className="min-h-12 flex-row items-center gap-2 rounded-full bg-card px-4">
              <Icon name="logout" size={16} color={T.muted} />
              <Text className="text-sm font-semibold text-muted">Keluar</Text>
            </PressableScale>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
