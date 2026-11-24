import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip } from '@/components/tixo/chip';
import { EventRow } from '@/components/tixo/event-row';
import { Icon } from '@/components/tixo/icon';
import { PressableScale } from '@/components/tixo/pressable-scale';
import { EASE_OUT, T, TAB_INSET } from '@/constants/tixo';
import { useAuth } from '@/context/auth-context';
import { CATEGORIES, CATEGORY_ICON, type Category, type TixoEvent } from '@/data/events';
import { EventService, transformToTixoEvent } from '@/services/event.service';

const GAP = 12;

type CarouselProps = { index: number; width: number; scrollX: SharedValue<number> };

// Kartu mengecil & meredup saat bergeser dari tengah (dihitung di UI thread).
function FeaturedCard({ event, index, width, scrollX }: CarouselProps & { event: TixoEvent }) {
  const style = useAnimatedStyle(() => {
    const d = Math.abs(scrollX.get() / (width + GAP) - index);
    return {
      opacity: interpolate(d, [0, 1], [1, 0.6], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(d, [0, 1], [1, 0.92], Extrapolation.CLAMP) }],
    };
  });

  return (
    <Animated.View style={[style, { width }]}>
      <View style={{ backgroundColor: event.tint }} className="h-52 overflow-hidden rounded-[28px] p-5">
        <View className="absolute -bottom-6 -right-4 opacity-20">
          <Icon name={event.icon} size={150} color="#fff" filled />
        </View>
        <View className="flex-row items-center justify-between">
          <View className="rounded-full bg-white/20 px-3 py-1.5">
            <Text className="text-xs font-semibold text-white">{event.category}</Text>
          </View>
          <View className="h-9 w-9 items-center justify-center rounded-full bg-white/20">
            <Icon name="favorite" size={18} color="#fff" />
          </View>
        </View>
        <View className="mt-auto">
          <Text numberOfLines={2} className="text-[22px] font-extrabold leading-7 text-white">
            {event.title}
          </Text>
          <View className="mt-3 flex-row items-center justify-between">
            <Text className="text-[13px] font-medium text-white/85">{event.date}</Text>
            <View className="rounded-full px-3 py-1.5 bg-on-accent">
              <Text className="text-xs font-extrabold text-accent">{event.price}</Text>
            </View>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

function Dot({ index, width, scrollX }: CarouselProps) {
  const style = useAnimatedStyle(() => {
    const d = Math.abs(scrollX.get() / (width + GAP) - index);
    return {
      width: interpolate(d, [0, 1], [20, 6], Extrapolation.CLAMP),
      opacity: interpolate(d, [0, 1], [1, 0.35], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[style, { backgroundColor: T.accent }]} className="h-1.5 rounded-full" />;
}

export default function HomeScreen() {
  const { signOut } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const cardW = screenW - 48;
  const [category, setCategory] = useState<Category>('Semua');
  const [events, setEvents] = useState<TixoEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const scrollX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.set(e.contentOffset.x);
  });

  const loadEvents = useCallback(async () => {
    try {
      const res = await EventService.getAll();
      const list = (res?.data || []).map(transformToTixoEvent);
      setEvents(list);
    } catch {
      // Jika terjadi error jaringan, kosongkan agar tidak memunculkan data palsu
      setEvents([]);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    EventService.getAll()
      .then((res) => {
        if (!ignore) {
          const list = (res?.data || []).map(transformToTixoEvent);
          setEvents(list);
        }
      })
      .catch(() => {
        if (!ignore) {
          setEvents([]);
        }
      })
      .finally(() => {
        if (!ignore) {
          setIsLoading(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadEvents();
  }, [loadEvents]);

  const featured = events.slice(0, 4);
  const upcoming = events.filter((e) => category === 'Semua' || e.category === category);

  return (
    <View className="flex-1 bg-page">
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={T.accent}
            colors={[T.accent]}
          />
        }
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + TAB_INSET + 24,
        }}>
        <Animated.View entering={FadeInDown.duration(360).easing(EASE_OUT)}>
          <View className="flex-row items-center justify-between px-6">
            <View>
              <Text className="text-[13px] font-medium text-muted">Halo, selamat datang</Text>
              <Text className="mt-0.5 text-2xl font-extrabold tracking-tight text-fg">
                Mau ke mana hari ini?
              </Text>
            </View>
            <PressableScale
              accessibilityLabel="Notifikasi"
              accessibilityRole="button"
              className="h-12 w-12 items-center justify-center rounded-full bg-card">
              <Icon name="notifications" size={22} />
              <View className="absolute right-3 top-3 h-2 w-2 rounded-full bg-accent" />
            </PressableScale>
          </View>

          <View className="mt-5 px-6">
            <PressableScale
              scaleTo={0.98}
              onPress={() => router.navigate('/explore')}
              accessibilityRole="search"
              className="h-14 flex-row items-center gap-3 rounded-2xl bg-card px-4">
              <Icon name="search" size={22} color={T.muted} />
              <Text className="flex-1 text-[15px] text-muted">Cari konser, festival, acara…</Text>
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-accent-soft">
                <Icon name="tune" size={18} color={T.accent} />
              </View>
            </PressableScale>
          </View>
        </Animated.View>

        {isLoading ? (
          <View className="items-center justify-center py-20">
            <ActivityIndicator size="large" color={T.accent} />
            <Text className="mt-3 text-xs font-medium text-muted">Memuat daftar konser…</Text>
          </View>
        ) : events.length === 0 ? (
          <Animated.View entering={FadeIn.duration(300)} className="items-center px-6 py-20">
            <View className="h-20 w-20 items-center justify-center rounded-3xl bg-card border border-line">
              <Icon name="event_busy" size={38} color={T.muted} />
            </View>
            <Text className="mt-5 text-lg font-bold text-fg">Belum Ada Konser</Text>
            <Text className="mt-1.5 text-center text-xs leading-relaxed text-muted px-4">
              Belum ada konser yang dipublikasikan. Konser yang ditambahkan oleh admin akan langsung muncul di sini.
            </Text>
            <PressableScale
              onPress={onRefresh}
              className="mt-6 flex-row items-center gap-2 rounded-full bg-card border border-line px-5 py-2.5">
              <Icon name="refresh" size={16} color={T.accent} />
              <Text className="text-xs font-bold text-accent">Perbarui</Text>
            </PressableScale>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeInDown.delay(100).duration(400).easing(EASE_OUT)}>
            {featured.length > 0 && (
              <>
                <View className="mt-7 flex-row items-end justify-between px-6">
                  <Text className="text-lg font-extrabold text-fg">Unggulan</Text>
                  <Text
                    onPress={() => router.navigate('/explore')}
                    className="text-[13px] font-semibold text-accent">
                    Lihat semua
                  </Text>
                </View>

                <Animated.ScrollView
                  horizontal
                  onScroll={onScroll}
                  scrollEventThrottle={16}
                  showsHorizontalScrollIndicator={false}
                  decelerationRate="fast"
                  snapToInterval={cardW + GAP}
                  contentContainerStyle={{ paddingHorizontal: 24, gap: GAP }}
                  className="mt-3">
                  {featured.map((ev, i) => (
                    <FeaturedCard key={ev.id} event={ev} index={i} width={cardW} scrollX={scrollX} />
                  ))}
                </Animated.ScrollView>
                <View className="mt-3 flex-row justify-center gap-1.5">
                  {featured.map((ev, i) => (
                    <Dot key={ev.id} index={i} width={cardW} scrollX={scrollX} />
                  ))}
                </View>
              </>
            )}

            <Text className="mt-7 px-6 text-lg font-extrabold text-fg">Daftar Konser</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 24, gap: 8 }}
              className="mt-3">
              {CATEGORIES.map((c) => (
                <Chip
                  key={c}
                  label={c}
                  icon={CATEGORY_ICON[c]}
                  selected={category === c}
                  onPress={() => setCategory(c)}
                />
              ))}
            </ScrollView>

            <View className="mt-4 gap-3 px-6">
              {upcoming.length === 0 ? (
                <View className="items-center py-10">
                  <Text className="text-xs text-muted">Tidak ada konser dalam kategori {category}.</Text>
                </View>
              ) : (
                upcoming.map((ev, i) => <EventRow key={ev.id} event={ev} index={i} />)
              )}
            </View>
          </Animated.View>
        )}

        <View className="mt-8 items-center">
          <PressableScale
            onPress={signOut}
            accessibilityRole="button"
            className="flex-row items-center gap-1.5 rounded-full bg-card px-4 py-2.5">
            <Icon name="logout" size={16} color={T.muted} />
            <Text className="text-[13px] font-semibold text-muted">Keluar</Text>
          </PressableScale>
        </View>
      </ScrollView>
    </View>
  );
}
